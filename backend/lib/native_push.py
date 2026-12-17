"""Native iOS/Android push through the Emergent relay (APNs + FCM).

Device tokens are also kept in Mongo (`push_devices`, with the user's role) so logout can
switch a device off: we only send to users that still have at least one registered device.
"""

import asyncio
import logging
import os

import httpx

from lib.db import db

logger = logging.getLogger(__name__)
PUSH_BASE_URL = "https://integrations.emergentagent.com"
_client: httpx.AsyncClient | None = None


def _relay() -> httpx.AsyncClient:
    global _client
    if _client is None:
        _client = httpx.AsyncClient(base_url=PUSH_BASE_URL, timeout=10.0)
    return _client


def _headers() -> dict:
    # Read at call time: the deploy replaces the placeholder with the real key.
    return {"X-Push-Key": os.environ.get("EMERGENT_PUSH_KEY", "placeholder")}


async def relay_register(user_id: str, platform: str, device_token: str) -> bool:
    try:
        resp = await _relay().post("/api/v1/push/users/register", headers=_headers(),
                                   json={"user_id": user_id, "platform": platform, "device_token": device_token})
        if resp.status_code == 401:
            logger.warning("Native push not set up yet (publish and deploy the app)")
            return False
        resp.raise_for_status()
        return True
    except Exception:
        logger.exception("relay register failed")
        return False


async def _trigger(recipients: list[str], data: dict, idempotency_key: str | None, attempt: int = 0) -> bool:
    payload: dict = {"recipients": recipients, "data": data}
    if idempotency_key:
        payload["$idempotency_key"] = idempotency_key
    resp = await _relay().post("/api/v1/push/trigger", json=payload, headers=_headers())
    if resp.status_code == 401:
        logger.warning("Native push not set up yet (publish and deploy the app)")
        return False
    is_json = resp.headers.get("content-type", "").startswith("application/json")
    code = resp.json().get("code", "") if is_json else ""
    if code == "idempotency_key_in_progress" and idempotency_key and attempt < 3:
        await asyncio.sleep(3)
        return await _trigger(recipients, data, idempotency_key, attempt + 1)
    if code in ("insufficient_credits", "integration_disabled", "daily_limit_reached"):
        logger.warning("Push paused: %s (%s): %s", code, resp.status_code, resp.json().get("message", ""))
        return False
    resp.raise_for_status()
    return True


async def native_push(user_ids: list[str], title: str, body: str, url: str = "/",
                      idempotency_key: str | None = None) -> int:
    """Best effort, never raises. Returns how many users the push was sent to."""
    if not user_ids:
        return 0
    ids = await db.push_devices.distinct("user_id", {"user_id": {"$in": user_ids}})
    sent = 0
    for i in range(0, len(ids), 100):
        chunk = ids[i:i + 100]
        try:
            key = f"{idempotency_key}-{i}" if idempotency_key else None
            if await _trigger(chunk, {"title": title, "message": body, "action_url": url}, key):
                sent += len(chunk)
        except Exception:
            logger.exception("native push failed")
    return sent
