"""Criterion: /api/cron/reminders requires the webhook bearer secret, dedupes by X-Webhook-Id,
and sets reminder_soon_sent=true on a registered client's appointment starting in ~30 minutes
that was booked 2 days ago (so the "soon" reminder, not the "day-before" one, fires)."""

import os
import time
import uuid
from datetime import datetime, timedelta, timezone

import pytest
from zoneinfo import ZoneInfo

TZ = os.environ.get("APP_TZ", "Europe/Rome")


def _insert_fixture_appointment(mongo_db, client_user_id: str) -> str:
    now = datetime.now(ZoneInfo(TZ))
    start = now + timedelta(minutes=30)
    appt_id = str(uuid.uuid4())
    doc = {
        "id": appt_id,
        "barber_id": "barbiere-1", "barber_name": "Giulio",
        "service_id": "tscheck-svc", "service_name": "tscheck-reminder",
        "duration_min": 15, "price": 8.0, "reward": False, "color": "#000000",
        "date": start.strftime("%Y-%m-%d"), "start": start.strftime("%H:%M"),
        "end": (start + timedelta(minutes=15)).strftime("%H:%M"),
        "client_user_id": client_user_id,
        "client_name": "TEST_Tsc Reminder", "client_phone": "+39 333 0000000",
        "client_email": "delivered@resend.dev",
        "notes": "tscheck-reminders-cron", "status": "confermato",
        "series_id": None, "repeat_every_days": None,
        "created_by": client_user_id,
        # booked 2 days ago, well over the 60-minute "booked_ahead" guard for the "soon" reminder
        "created_at": datetime.now(timezone.utc) - timedelta(days=2),
    }
    mongo_db.appointments.insert_one(dict(doc))
    return appt_id


def test_cron_requires_bearer(client):
    r = client.post("/cron/reminders")
    assert r.status_code == 401, r.text


def test_cron_accepts_and_dedupes_and_sends_soon_reminder(client, cron_secret, mongo_db, clerk_client_user):
    appt_id = _insert_fixture_appointment(mongo_db, clerk_client_user["user_id"])
    try:
        run_id = f"tscheck-{uuid.uuid4().hex[:10]}"
        headers = {"Authorization": f"Bearer {cron_secret}", "X-Webhook-Id": run_id}

        r1 = client.post("/cron/reminders", headers=headers)
        assert r1.status_code == 200, r1.text
        assert r1.json() == {"status": "accepted"}

        r2 = client.post("/cron/reminders", headers=headers)
        assert r2.status_code == 200, r2.text
        assert r2.json() == {"status": "duplicate"}

        # the work is backgrounded after the ack; poll briefly for the flag
        deadline = time.time() + 15
        flagged = False
        while time.time() < deadline:
            doc = mongo_db.appointments.find_one({"id": appt_id})
            if doc and doc.get("reminder_soon_sent") is True:
                flagged = True
                break
            time.sleep(1)
        assert flagged, "reminder_soon_sent was not set to true on the fixture appointment"
    finally:
        mongo_db.appointments.delete_one({"id": appt_id})
