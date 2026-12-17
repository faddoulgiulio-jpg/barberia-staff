"""Criterion: client cancelling an appointment starting in <2h is rejected (400);
cancelling one starting well in the future succeeds (200)."""

import json
import os
import urllib.request
import uuid
from datetime import datetime, timedelta

import pytest
from zoneinfo import ZoneInfo

from tests.conftest import _secret

TZ = os.environ.get("APP_TZ", "Europe/Rome")


def _bapi(path: str, body, method: str = "POST"):
    sk = _secret("CLERK_SECRET_KEY")
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(
        "https://api.clerk.com/v1" + path, data=data, method=method,
        headers={"Authorization": "Bearer " + sk, "Content-Type": "application/json", "User-Agent": "emergent-test"},
    )
    return json.load(urllib.request.urlopen(req, timeout=30))


def _staff_token():
    users = _bapi(
        "/users?email_address=" + "staff%2Bclerk_test%40example.com", None, method="GET"
    )
    assert users, "seeded staff+clerk_test@example.com test account not found"
    uid = users[0]["id"]
    session = _bapi("/sessions", {"user_id": uid})
    return _bapi(f"/sessions/{session['id']}/tokens", {"expires_in_seconds": 600})["jwt"]


@pytest.fixture
def staff_hdrs():
    return {"Authorization": f"Bearer {_staff_token()}"}


def _find_free_slot_within(client, shop, service_id, around_dt, window_minutes=90):
    """Finds a free (barber_id, datetime) slot close to around_dt (same day only — this test
    relies on the slot staying within the <2h cancellation window) via the public availability
    endpoint, to avoid colliding with pre-existing appointments on the day."""
    for day_offset in [0]:
        day_dt = around_dt + timedelta(days=day_offset)
        date_str = day_dt.strftime("%Y-%m-%d")
        target = day_dt.strftime("%H:%M")
        for barber in shop["barbers"]:
            avail = client.get(
                "/availability",
                params={"service_id": service_id, "barber_id": barber["id"], "date": date_str},
            )
            assert avail.status_code == 200, avail.text
            data = avail.json()
            if data.get("closed"):
                continue
            slots = sorted(data.get("slots", []))
            # prefer the slot closest to the target time, but still "soon" (within window_minutes)
            candidates = [s for s in slots if abs(
                (datetime.strptime(s, "%H:%M") - datetime.strptime(target, "%H:%M")).total_seconds()
            ) <= window_minutes * 60]
            if candidates:
                chosen = sorted(candidates, key=lambda s: abs(
                    (datetime.strptime(s, "%H:%M") - datetime.strptime(target, "%H:%M")).total_seconds()
                ))[0]
                h, m = map(int, chosen.split(":"))
                return barber["id"], day_dt.replace(hour=h, minute=m, second=0, microsecond=0)
    pytest.skip("no free slot found near target time for this run (shop fully booked)")


def _book_as_staff(client, staff_hdrs, client_user_id, barber_id, service_id, dt):
    body = {
        "client_user_id": client_user_id,
        "barber_id": barber_id,
        "service_id": service_id,
        "date": dt.strftime("%Y-%m-%d"),
        "start": dt.strftime("%H:%M"),
        "notes": f"tscheck-cancel2h-{uuid.uuid4().hex[:8]}",
    }
    r = client.post("/staff/appointments", json=body, headers=staff_hdrs)
    assert r.status_code == 201, r.text
    return r.json()["appointments"][0]


def test_cancel_within_2_hours_rejected(client, clerk_client_user, staff_hdrs):
    token_hdrs = {"Authorization": f"Bearer {clerk_client_user['token']}"}
    prof = client.put(
        "/me/profile",
        json={"first_name": "TEST_Tsc", "last_name": "Tsc", "phone": "+39 333 0000000"},
        headers=token_hdrs,
    )
    assert prof.status_code == 200, prof.text

    shop = client.get("/shop").json()
    service_id = next(s["id"] for s in shop["services"] if s["name"] == "Barba Modellata")

    now = datetime.now(ZoneInfo(TZ))
    soon = now + timedelta(minutes=30)
    barber_id, slot_dt = _find_free_slot_within(client, shop, service_id, soon)
    appt = _book_as_staff(client, staff_hdrs, clerk_client_user["user_id"], barber_id, service_id, slot_dt)

    r = client.post(f"/appointments/{appt['id']}/cancel", headers=token_hdrs)
    assert r.status_code == 400, r.text
    assert "2 ore" in r.json()["detail"]

    # cleanup: staff can cancel regardless of the 2h rule
    cleanup = client.post(f"/appointments/{appt['id']}/cancel", headers=staff_hdrs)
    assert cleanup.status_code == 200, cleanup.text


def test_cancel_far_in_future_allowed(client, clerk_client_user, staff_hdrs):
    token_hdrs = {"Authorization": f"Bearer {clerk_client_user['token']}"}
    prof = client.put(
        "/me/profile",
        json={"first_name": "TEST_Tsc", "last_name": "Tsc", "phone": "+39 333 0000000"},
        headers=token_hdrs,
    )
    assert prof.status_code == 200, prof.text

    shop = client.get("/shop").json()
    barber_id = shop["barbers"][0]["id"]
    service_id = next(s["id"] for s in shop["services"] if s["name"] == "Barba Modellata")

    future = datetime.now(ZoneInfo(TZ)) + timedelta(days=20)
    future = future.replace(hour=10, minute=0, second=0, microsecond=0)
    appt = _book_as_staff(client, staff_hdrs, clerk_client_user["user_id"], barber_id, service_id, future)

    r = client.post(f"/appointments/{appt['id']}/cancel", headers=token_hdrs)
    assert r.status_code == 200, r.text
    assert r.json()[0]["status"] == "cancellato"
