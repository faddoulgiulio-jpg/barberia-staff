"""Shared Mongo handle — import `client`/`db` from here (server.py, routers, seed.py)."""

import logging
import os
from pathlib import Path

from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import ASCENDING, DESCENDING, IndexModel

load_dotenv(Path(__file__).parent.parent / ".env")

mongo_url = os.environ["MONGO_URL"]
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ["DB_NAME"]]

logger = logging.getLogger(__name__)

# One entry per collection: every field a route filters, sorts, or dedupes on. Applied by ensure_indexes() at startup.
INDEXES: dict[str, list[IndexModel]] = {
    "users": [
        IndexModel([("user_id", ASCENDING)], name="user_id", unique=True),
        IndexModel([("role", ASCENDING), ("env", ASCENDING)], name="role_env"),
    ],
    "barbers": [IndexModel([("id", ASCENDING)], name="id", unique=True)],
    "services": [IndexModel([("id", ASCENDING)], name="id", unique=True)],
    "settings": [IndexModel([("key", ASCENDING)], name="key", unique=True)],
    "appointments": [
        IndexModel([("id", ASCENDING)], name="id", unique=True),
        IndexModel([("barber_id", ASCENDING), ("date", ASCENDING), ("status", ASCENDING)], name="barber_date"),
        IndexModel([("date", ASCENDING), ("status", ASCENDING), ("start", ASCENDING)], name="date_start"),
        IndexModel([("client_user_id", ASCENDING), ("date", DESCENDING)], name="client_date"),
    ],
    "messages": [
        IndexModel([("id", ASCENDING)], name="id", unique=True),
        IndexModel([("to_user_id", ASCENDING), ("created_at", DESCENDING)], name="to_created"),
    ],
    "media": [
        IndexModel([("id", ASCENDING)], name="id", unique=True),
        IndexModel([("is_deleted", ASCENDING), ("created_at", ASCENDING)], name="live_created"),
    ],
    "push_subs": [IndexModel([("endpoint", ASCENDING)], name="endpoint", unique=True),
                  IndexModel([("user_id", ASCENDING)], name="user_id")],
    "push_devices": [IndexModel([("device_token", ASCENDING)], name="device_token", unique=True),
                     IndexModel([("user_id", ASCENDING)], name="user_id")],
    "waitlist": [IndexModel([("id", ASCENDING)], name="id", unique=True),
                 IndexModel([("is_deleted", ASCENDING), ("dates", ASCENDING)], name="live_dates"),
                 IndexModel([("is_deleted", ASCENDING), ("weekdays", ASCENDING)], name="live_weekdays"),
                 IndexModel([("user_id", ASCENDING)], name="user_id")],
    "closures": [IndexModel([("id", ASCENDING)], name="id", unique=True),
                 IndexModel([("is_deleted", ASCENDING), ("date_from", ASCENDING), ("date_to", ASCENDING)], name="live_range")],
    "notifications": [IndexModel([("created_at", DESCENDING)], name="created_desc")],
    "cron_runs": [IndexModel([("run_id", ASCENDING)], name="run_id", unique=True),
                  IndexModel([("at", ASCENDING)], name="at_ttl", expireAfterSeconds=7 * 86400)],
    "blocked_emails": [IndexModel([("email", ASCENDING)], name="email", unique=True)],
}


async def ensure_indexes() -> None:
    for collection, models in INDEXES.items():
        for model in models:  # one at a time so a bad spec skips only itself
            try:
                await db[collection].create_indexes([model])
            except Exception as exc:  # never block boot on an index; the log line names what to fix
                logger.error("ensure_indexes(%s.%s): %s", collection, model.document["name"], exc)
