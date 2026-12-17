"""Criterion: staff confirming the loyalty stamp on a confirmed, non-reward appointment
(PATCH /api/staff/appointments/{id}/stamp) increases the client's stamp balance (GET /api/me) by
one; toggling it off again removes it."""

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
    users = _bapi("/users?email_address=" + "staff%2Bclerk_test%40example.com", None, method="GET")
    assert users, "seeded staff+clerk_test@example.com test account not found"
    uid = users[0]["id"]
    session = _bapi("/sessions", {"user_id": uid})
    return _bapi(f"/sessions/{session['id']}/tokens", {"expires_in_seconds": 600})["jwt"]


@pytest.fixture
def staff_hdrs():
    return {"Authorization": f"Bearer {_staff_token()}"}


def _find_free_slot(client, shop, service_id, around_dt, window_minutes=180, day_tries=7):
    for day_offset in range(day_tries):
        day_dt = around_dt + timedelta(days=day_offset)
        date_str = day_dt.strftime("%Y-%m-%d")
        target = day_dt.strftime("%H:%M")
        for barber in shop["barbers"]:
            avail = client.get("/availability", params={"service_id": service_id, "barber_id": barber["id"], "date": date_str})
            assert avail.status_code == 200, avail.text
            data = avail.json()
            if data.get("closed"):
                continue
            slots = sorted(data.get("slots", []))
            candidates = [s for s in slots if abs(
                (datetime.strptime(s, "%H:%M") - datetime.strptime(target, "%H:%M")).total_seconds()
            ) <= window_minutes * 60]
            if candidates:
                chosen = candidates[0]
                h, m = map(int, chosen.split(":"))
                return barber["id"], day_dt.replace(hour=h, minute=m, second=0, microsecond=0)
    pytest.skip("no free slot found near target time for this run (shop fully booked for a week)")


def test_staff_confirm_and_remove_loyalty_stamp(client, clerk_client_user, staff_hdrs):
    token_hdrs = {"Authorization": f"Bearer {clerk_client_user['token']}"}
    prof = client.put(
        "/me/profile",
        json={"first_name": "TEST_Loy", "last_name": "Alty", "phone": "+39 333 0000001"},
        headers=token_hdrs,
    )
    assert prof.status_code == 200, prof.text

    me_before = client.get("/me", headers=token_hdrs)
    assert me_before.status_code == 200, me_before.text
    stamps_before = me_before.json()["stamps"]

    shop = client.get("/shop").json()
    # "Taglio" is the loyalty-eligible service per seed_facts; use a non-reward booking.
    service_id = next(s["id"] for s in shop["services"] if s["name"] == "Taglio")

    future = datetime.now(ZoneInfo(TZ)) + timedelta(days=15)
    future = future.replace(hour=10, minute=0, second=0, microsecond=0)
    barber_id, slot_dt = _find_free_slot(client, shop, service_id, future)

    body = {
        "client_user_id": clerk_client_user["user_id"],
        "barber_id": barber_id,
        "service_id": service_id,
        "date": slot_dt.strftime("%Y-%m-%d"),
        "start": slot_dt.strftime("%H:%M"),
        "notes": f"tscheck-loyalty-{uuid.uuid4().hex[:8]}",
    }
    booked = client.post("/staff/appointments", json=body, headers=staff_hdrs)
    assert booked.status_code == 201, booked.text
    appt = booked.json()["appointments"][0]
    assert appt["stamp_confirmed"] is False

    try:
        confirm = client.patch(f"/staff/appointments/{appt['id']}/stamp", json={"confirmed": True}, headers=staff_hdrs)
        assert confirm.status_code == 200, confirm.text
        assert confirm.json()["stamp_confirmed"] is True

        me_after = client.get("/me", headers=token_hdrs)
        assert me_after.status_code == 200, me_after.text
        assert me_after.json()["stamps"] == stamps_before + 1

        remove = client.patch(f"/staff/appointments/{appt['id']}/stamp", json={"confirmed": False}, headers=staff_hdrs)
        assert remove.status_code == 200, remove.text
        assert remove.json()["stamp_confirmed"] is False

        me_final = client.get("/me", headers=token_hdrs)
        assert me_final.status_code == 200, me_final.text
        assert me_final.json()["stamps"] == stamps_before
    finally:
        client.post(f"/appointments/{appt['id']}/cancel", headers=staff_hdrs)
