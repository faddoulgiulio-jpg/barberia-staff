"""Notifications: web push (works with the app closed), in-app staff notices, email reminders."""

import json
import logging
import os
import uuid
from datetime import datetime, timedelta, timezone
from html import escape
from zoneinfo import ZoneInfo

from starlette.concurrency import run_in_threadpool

from lib.db import db

logger = logging.getLogger(__name__)
TZ = os.environ.get("APP_TZ", "Europe/Rome")


def _vapid() -> tuple[str, str]:
    return os.environ.get("VAPID_PUBLIC_KEY", ""), os.environ.get("VAPID_PRIVATE_KEY", "")


def _send_push_sync(sub: dict, payload: str) -> int:
    from pywebpush import WebPushException, webpush
    _, private = _vapid()
    try:
        webpush(subscription_info={"endpoint": sub["endpoint"], "keys": sub["keys"]}, data=payload,
                vapid_private_key=private, vapid_claims={"sub": "mailto:lofficinadelbarbiere@gmail.com"}, ttl=3600)
        return 201
    except WebPushException as e:
        return e.response.status_code if e.response is not None else 0


async def push_to_users(user_ids: list[str], title: str, body: str, url: str = "/") -> int:
    """Best effort; drops subscriptions the browser has revoked. Returns pushes delivered."""
    if not _vapid()[1] or not user_ids:
        return 0
    payload = json.dumps({"title": title, "body": body, "url": url})
    sent = 0
    async for sub in db.push_subs.find({"user_id": {"$in": user_ids}}, {"_id": 0}):
        try:
            code = await run_in_threadpool(_send_push_sync, sub, payload)
        except Exception:  # never let a push failure break a booking
            logger.exception("push failed")
            continue
        if code in (404, 410):
            await db.push_subs.delete_one({"endpoint": sub["endpoint"]})
        elif 200 <= code < 300:
            sent += 1
    return sent


async def staff_ids() -> list[str]:
    return [u["user_id"] async for u in db.users.find({"role": "staff"}, {"user_id": 1})]


def _when(a: dict) -> str:
    d = datetime.strptime(a["date"], "%Y-%m-%d")
    days = ["lun", "mar", "mer", "gio", "ven", "sab", "dom"]
    return f"{days[d.weekday()]} {d.day}/{d.month} alle {a['start']}"


async def staff_notice(kind: str, a: dict, extra: str = "") -> None:
    """In-app notice for the staff bell + push to every staff device."""
    verb = {"prenotazione": "ha prenotato", "disdetta": "ha disdetto"}[kind]
    text = f"{a['client_name']} {verb} {a['service_name']} con {a['barber_name']}, {_when(a)}{extra}"
    try:
        await db.notifications.insert_one({"id": str(uuid.uuid4()), "kind": kind, "text": text, "appointment_id": a["id"],
                                           "date": a["date"], "created_at": datetime.now(timezone.utc)})
        title = "Nuova prenotazione" if kind == "prenotazione" else "Appuntamento disdetto"
        await push_to_users(await staff_ids(), title, text, "/staff")
    except Exception:
        logger.exception("staff notice failed")


def _reminder_html(a: dict, lead: str, base_url: str) -> str:
    link = f'<p><a href="{escape(base_url)}/appuntamenti" style="color:#6e5e4d">Vedi o disdici l\'appuntamento</a></p>' \
        if base_url.startswith("https://") else ""
    return (
        '<table role="presentation" width="100%" style="background:#161616"><tr><td style="padding:28px;font-family:Arial,sans-serif;color:#f4f1ea">'
        f'<p style="font-size:13px;letter-spacing:3px;color:#c9b29a;margin:0">L\'OFFICINA DEL BARBIERE</p>'
        f'<h2 style="margin:12px 0">Ciao {escape(a["client_name"].split(" ")[0])}, ti aspettiamo {escape(lead)}!</h2>'
        f'<p style="font-size:16px"><strong>{escape(a["service_name"])}</strong> con {escape(a["barber_name"])}<br>'
        f'{escape(_when(a))}</p>{link}'
        '<p style="font-size:12px;color:#999">Puoi disdire dall\'app fino a 2 ore prima. '
        "Inviato da L'officina del barbiere. Non ti chiederemo mai password o dati di pagamento via email.</p>"
        '</td></tr></table>'
    )


async def run_reminders(base_url: str) -> dict:
    """Idempotent: each reminder flag is claimed atomically before sending."""
    from emailer import send_email
    now = datetime.now(ZoneInfo(TZ))
    dates = [(now + timedelta(days=i)).strftime("%Y-%m-%d") for i in (0, 1, 2)]
    done = {"day": 0, "soon": 0}
    async for a in db.appointments.find({"date": {"$in": dates}, "status": "confermato", "client_user_id": {"$ne": None}}, {"_id": 0}):
        start = datetime.strptime(f"{a['date']} {a['start']}", "%Y-%m-%d %H:%M").replace(tzinfo=ZoneInfo(TZ))
        mins = (start - now).total_seconds() / 60
        created = a.get("created_at")
        created = created.replace(tzinfo=timezone.utc) if isinstance(created, datetime) and created.tzinfo is None else created
        booked_ahead = (start - created).total_seconds() / 60 if isinstance(created, datetime) else 9999
        jobs = []
        if 60 < mins <= 24 * 60 and booked_ahead > 24 * 60:
            jobs.append(("reminder_day_sent", "domani" if start.date() != now.date() else "oggi", "day"))
        if 0 < mins <= 45 and booked_ahead > 60:
            jobs.append(("reminder_soon_sent", "tra poco", "soon"))
        for flag, lead, key in jobs:
            claimed = await db.appointments.update_one({"id": a["id"], flag: {"$ne": True}}, {"$set": {flag: True}})
            if claimed.modified_count != 1:
                continue
            done[key] += 1
            title = f"Promemoria: {a['service_name']} {lead}"
            await push_to_users([a["client_user_id"]], title, f"{_when(a)} con {a['barber_name']}", "/appuntamenti")
            if a.get("client_email"):
                try:
                    await send_email(to=[a["client_email"]], subject=f"{title} - L'officina del barbiere",
                                     html=_reminder_html(a, lead, base_url), idempotency_key=f"{flag}-{a['id']}")
                except Exception:
                    logger.exception("reminder email failed for %s", a["id"])
    return done
