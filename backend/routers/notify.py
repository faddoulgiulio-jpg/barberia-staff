import hmac
import os
from datetime import datetime, timezone

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, Response

from lib.authz import current_member, require_staff
from lib.db import db
from lib.native_push import relay_register
from lib.notify import NOTIF_DEFS, SAMPLE_VARS, get_notif, render, run_reminders, send_to
from models.shop import (NativePushIn, NativePushOut, NotifSetting, NotifSettingIn, NotifTestResult, PushKey, PushSubIn,
                         PushUnsubIn, StaffNotice, StaffNotices)
from routers.shop import utc

router = APIRouter()


@router.get("/push/public-key", response_model=PushKey)
async def public_key():
    return PushKey(public_key=os.environ.get("VAPID_PUBLIC_KEY", ""))


@router.post("/push/subscribe", status_code=204)
async def subscribe(body: PushSubIn, member: dict = Depends(current_member)):
    await db.push_subs.update_one(
        {"endpoint": body.endpoint},
        {"$set": {"endpoint": body.endpoint, "keys": body.keys.model_dump(), "user_id": member["user_id"],
                  "updated_at": datetime.now(timezone.utc)}}, upsert=True)
    return Response(status_code=204)


@router.post("/push/unsubscribe", status_code=204)
async def unsubscribe(body: PushUnsubIn, member: dict = Depends(current_member)):
    await db.push_subs.delete_one({"endpoint": body.endpoint, "user_id": member["user_id"]})
    return Response(status_code=204)


@router.post("/push/native", status_code=204)
async def native_register(body: NativePushIn, member: dict = Depends(current_member)):
    """Native app (iOS/Android) device token, saved with the user's role; called on every app open."""
    await db.push_devices.update_one(
        {"device_token": body.device_token},
        {"$set": {"device_token": body.device_token, "platform": body.platform, "user_id": member["user_id"],
                  "role": "staff" if member["role"] == "staff" else "cliente", "updated_at": datetime.now(timezone.utc)}},
        upsert=True)
    await relay_register(member["user_id"], body.platform, body.device_token)
    return Response(status_code=204)


@router.post("/push/native/unregister", status_code=204)
async def native_unregister(body: NativePushOut, member: dict = Depends(current_member)):
    """Called on logout (or when the user switches notifications off on this phone)."""
    await db.push_devices.delete_one({"device_token": body.device_token, "user_id": member["user_id"]})
    return Response(status_code=204)


@router.get("/staff/notification-settings", response_model=list[NotifSetting])
async def notif_settings(member: dict = Depends(require_staff)):
    return [NotifSetting(**await get_notif(k)) for k in NOTIF_DEFS]


@router.put("/staff/notification-settings/{key}", response_model=NotifSetting)
async def edit_notif(key: str, body: NotifSettingIn, member: dict = Depends(require_staff)):
    if key not in NOTIF_DEFS:
        raise HTTPException(status_code=404, detail="Notifica non trovata")
    rng = NOTIF_DEFS[key].get("offset_range")
    fields = body.model_dump()
    if rng:
        if body.offset_min is None or not rng[0] <= body.offset_min <= rng[1]:
            raise HTTPException(status_code=422, detail=f"Il tempo deve essere tra {rng[0]} e {rng[1]} minuti")
        other = "reminder_soon" if key == "reminder_day" else "reminder_day"
        o = (await get_notif(other))["offset_min"]
        if (key == "reminder_day" and body.offset_min <= o) or (key == "reminder_soon" and body.offset_min >= o):
            raise HTTPException(status_code=422, detail="Il promemoria del giorno prima deve partire prima di quello 'poco prima'")
    else:
        fields["offset_min"] = None
    await db.settings.update_one({"key": f"notif:{key}"}, {"$set": {"key": f"notif:{key}", **fields}}, upsert=True)
    return NotifSetting(**await get_notif(key))


@router.post("/staff/notification-settings/{key}/test", response_model=NotifTestResult)
async def test_notif(key: str, member: dict = Depends(require_staff)):
    """Sends this notification, filled with example data, to the staff member's own devices (even if switched off)."""
    if key not in NOTIF_DEFS:
        raise HTTPException(status_code=404, detail="Notifica non trovata")
    cfg = await get_notif(key)
    title, body = render(cfg["title"], SAMPLE_VARS), render(cfg["body"], SAMPLE_VARS)
    res = await send_to([member["user_id"]], f"[Test] {title}", body, "/staff/impostazioni")
    return NotifTestResult(web=res["web"], native=res["native"], title=title, body=body)


@router.get("/staff/notifications", response_model=StaffNotices)
async def notifications(member: dict = Depends(require_staff)):
    docs = await db.notifications.find({}, {"_id": 0}).sort("created_at", -1).to_list(50)
    seen = utc(member.get("notifications_seen_at")) or datetime(2000, 1, 1, tzinfo=timezone.utc)
    items = [StaffNotice(**{**d, "created_at": utc(d["created_at"])}) for d in docs]
    return StaffNotices(unread=sum(1 for n in items if n.created_at > seen), items=items)


@router.post("/staff/notifications/read", status_code=204)
async def notifications_read(member: dict = Depends(require_staff)):
    await db.users.update_one({"user_id": member["user_id"]}, {"$set": {"notifications_seen_at": datetime.now(timezone.utc)}})
    return Response(status_code=204)


@router.post("/cron/reminders")
async def cron_reminders(request: Request, background: BackgroundTasks):
    # Cron endpoints must ack 2xx immediately; enqueue/background the actual work.
    secret = os.environ.get("WEBHOOK_CRON_SECRET", "")
    auth = request.headers.get("authorization", "")
    token = auth[7:] if auth.lower().startswith("bearer ") else ""
    if not secret or not token or not hmac.compare_digest(token, secret):
        raise HTTPException(status_code=401, detail="unauthorized")
    run_id = request.headers.get("x-webhook-id") or ""
    if run_id:
        res = await db.cron_runs.update_one({"run_id": run_id}, {"$setOnInsert": {"run_id": run_id, "at": datetime.now(timezone.utc)}}, upsert=True)
        if res.upserted_id is None:
            return {"status": "duplicate"}
    base = f"https://{(request.headers.get('x-forwarded-host') or request.url.hostname or '').split(',')[0].strip()}"
    background.add_task(run_reminders, base)
    return {"status": "accepted"}
