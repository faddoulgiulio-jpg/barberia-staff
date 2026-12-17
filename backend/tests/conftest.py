"""Pre-scaffolded pytest fixtures for the FastAPI backend.

Tests hit the live uvicorn process managed by supervisor (not an in-process ASGI app), so
the app under test is the same one the frontend and Playwright see. Do NOT re-create this
file — add app-specific fixtures below the marker at the bottom.
"""

import os

import httpx
import pytest
import pytest_asyncio

BACKEND_URL = os.environ.get("BACKEND_URL", "http://localhost:8001")
API_URL = f"{BACKEND_URL}/api"


def api_url(path: str = "") -> str:
    """Absolute URL for an /api route: api_url("/status") -> http://localhost:8001/api/status."""
    return f"{API_URL}{path}"


@pytest.fixture(scope="session")
def backend_url() -> str:
    return BACKEND_URL


@pytest.fixture
def client():
    """Sync httpx client rooted at /api — the default for endpoint tests.

    Example:
        def test_status(client):
            assert client.get("/status").status_code == 200
    """
    with httpx.Client(base_url=API_URL, timeout=30.0) as c:
        yield c


@pytest_asyncio.fixture
async def aclient():
    """Async variant, for tests that also await motor/backend helpers directly."""
    async with httpx.AsyncClient(base_url=API_URL, timeout=30.0) as c:
        yield c


# --- app-specific fixtures below this line ---

import json
import time
import urllib.parse
import urllib.request
import uuid


def _secret(name: str) -> str:
    if os.environ.get(name):
        return os.environ[name]
    for path in ("/app/backend/.env", "/app/.env"):
        if os.path.exists(path):
            for line in open(path):
                if line.startswith(name + "="):
                    return line.split("=", 1)[1].strip().strip('"')
    raise RuntimeError(f"{name} is not set")


def _bapi(path: str, body: dict, method: str = "POST") -> dict:
    sk = _secret("CLERK_SECRET_KEY")
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(
        "https://api.clerk.com/v1" + path, data=data, method=method,
        headers={"Authorization": "Bearer " + sk, "Content-Type": "application/json", "User-Agent": "emergent-test"},
    )
    return json.load(urllib.request.urlopen(req, timeout=30))


@pytest.fixture
def clerk_client_user():
    """Creates a tscheck- Clerk client test user + bearer token; deletes the Clerk user on teardown."""
    suffix = uuid.uuid4().hex[:10]
    email = f"tscheck-{suffix}+clerk_test@example.com"
    user = _bapi("/users", {"email_address": [email], "password": "Test-pass-12345!", "skip_password_checks": True})
    session = _bapi("/sessions", {"user_id": user["id"]})
    token = _bapi(f"/sessions/{session['id']}/tokens", {"expires_in_seconds": 600})["jwt"]
    yield {"user_id": user["id"], "email": email, "token": token}
    try:
        urllib.request.urlopen(
            urllib.request.Request("https://api.clerk.com/v1/users/" + user["id"], method="DELETE",
                headers={"Authorization": "Bearer " + _secret("CLERK_SECRET_KEY"), "User-Agent": "emergent-test"}),
            timeout=30)
    except Exception:
        pass


@pytest.fixture
def cron_secret():
    return _secret("WEBHOOK_CRON_SECRET")


@pytest.fixture
def mongo_db():
    """Direct Mongo handle for test-setup/assert only (never used to bypass the API under test)."""
    import pymongo
    mongo_url = os.environ.get("MONGO_URL", "mongodb://localhost:27017")
    db_name = os.environ.get("DB_NAME", "app")
    cli = pymongo.MongoClient(mongo_url)
    yield cli[db_name]
    cli.close()
