"""Criterion: staff recurring booking. POST /api/staff/appointments with repeat_every_days=7
and repeat_count=4 creates 4 linked appointments (series_id), and "cancella tutta la serie"
(DELETE equivalent: cancel?series=true) cancels all of them, even by staff."""

import os
import uuid
from datetime import datetime, timedelta

import pytest
from zoneinfo import ZoneInfo

TZ = os.environ.get("APP_TZ", "Europe/Rome")


def _staff_token(_bapi=None):
    from tests.test_tscheck_cancel_2hour_rule import _staff_token as _st
    return _st()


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


def test_staff_recurring_booking_creates_series_and_cancels(client, staff_hdrs):
    shop = client.get("/shop").json()
    service_id = next(s["id"] for s in shop["services"] if s["name"] == "Barba Modellata")

    future = datetime.now(ZoneInfo(TZ)) + timedelta(days=22)
    future = future.replace(hour=11, minute=0, second=0, microsecond=0)
    barber_id, slot_dt = _find_free_slot(client, shop, service_id, future)

    body = {
        "client_name": "TEST_Staff Recurring",
        "client_phone": "+39 333 0000003",
        "barber_id": barber_id,
        "service_id": service_id,
        "date": slot_dt.strftime("%Y-%m-%d"),
        "start": slot_dt.strftime("%H:%M"),
        "notes": f"tscheck-recurring-staff-{uuid.uuid4().hex[:8]}",
        "repeat_every_days": 7,
        "repeat_count": 4,
    }
    r = client.post("/staff/appointments", json=body, headers=staff_hdrs)
    assert r.status_code == 201, r.text
    data = r.json()
    assert "appointments" in data and "skipped" in data
    appts = data["appointments"]
    assert len(appts) == 4, data
    series_ids = {a["series_id"] for a in appts}
    assert len(series_ids) == 1 and None not in series_ids

    r2 = client.post(f"/appointments/{appts[0]['id']}/cancel?series=true", headers=staff_hdrs)
    assert r2.status_code == 200, r2.text
    cancelled = r2.json()
    assert len(cancelled) == 4
    assert all(a["status"] == "cancellato" for a in cancelled)
