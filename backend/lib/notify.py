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


def day_label(date: str) -> str:
    d = datetime.strptime(date, "%Y-%m-%d")
    days = ["lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato", "domenica"]
    months = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"]
    return f"{days[d.weekday()]} {d.day} {months[d.month - 1]}"


# ---------- editable notifications (Impostazioni → Notifiche) ----------
VARIABLES = ["{nome}", "{cliente}", "{servizio}", "{barbiere}", "{giorno}", "{ora}", "{prima}", "{azione}", "{titolo}", "{testo}"]
NOTIF_DEFS: dict[str, dict] = {
    "booking_staff": dict(label="Appuntamento preso dal cliente", audience="staff",
                          description="Arriva a voi dello staff quando un cliente prenota dall'app.",
                          title="Nuova prenotazione", body="{cliente} ha prenotato {servizio} con {barbiere}, {giorno} alle {ora}"),
    "cancel_staff": dict(label="Appuntamento annullato dal cliente", audience="staff",
                         description="Priorità alta: toccandola si apre l'agenda su quel giorno.",
                         title="Appuntamento annullato", body="{cliente} ha annullato {servizio} con {barbiere}, {giorno} alle {ora}"),
    "move_staff": dict(label="Appuntamento spostato dal cliente", audience="staff",
                       description="Arriva a voi quando un cliente cambia giorno o orario.",
                       title="Appuntamento spostato", body="{cliente} ha spostato {servizio}: ora {giorno} alle {ora} con {barbiere} (prima {prima})"),
    "reminder_day": dict(label="Promemoria al cliente (giorno prima)", audience="cliente",
                         description="Inviato al cliente prima dell'appuntamento, anche via email. Tempo in minuti.",
                         title="Promemoria appuntamento", body="Ciao {nome}, ti aspettiamo {giorno} alle {ora} per {servizio} con {barbiere}",
                         offset_min=1440, offset_range=[120, 4320]),
    "reminder_soon": dict(label="Promemoria al cliente (poco prima)", audience="cliente",
                          description="Inviato al cliente poco prima dell'appuntamento, anche via email. Tempo in minuti (controllo ogni 15 minuti: può arrivare fino a 15 minuti dopo l'orario impostato).",
                          title="Ci vediamo tra poco!", body="Ciao {nome}, il tuo {servizio} con {barbiere} è alle {ora}",
                          offset_min=30, offset_range=[15, 180]),
    "waitlist_client": dict(label="Posto libero / Lista d'attesa", audience="cliente",
                            description="Al cliente in lista d'attesa quando si libera un posto adatto a lui. Toccandola apre la prenotazione.",
                            title="Si è liberato un posto!", body="{giorno} alle {ora} con {barbiere}. Tocca per prenotarlo"),
    "client_change": dict(label="Modifica o annullamento dalla barberia", audience="cliente",
                          description="Al cliente quando lo staff sposta o annulla il suo appuntamento.",
                          title="Appuntamento {azione}", body="La barberia ha {azione} il tuo {servizio}: {giorno} alle {ora}"),
    "message_client": dict(label="Nuovo messaggio in chat (al cliente)", audience="cliente",
                           description="Al cliente quando gli scrivete dall'app (anche a tutti). Toccandola apre i Messaggi.",
                           title="Nuovo messaggio da L'officina del barbiere", body="{testo}"),
    "message_staff": dict(label="Nuovo messaggio in chat (dal cliente)", audience="staff",
                          description="A voi dello staff quando un cliente vi scrive. Toccandola apre i Messaggi dello staff.",
                          title="Nuovo messaggio da {cliente}", body="{testo}"),
    "client_confirm": dict(label="Conferma prenotazione al cliente", audience="cliente", enabled=False,
                           description="Conferma al cliente subito dopo che ha prenotato.",
                           title="Prenotazione confermata", body="{servizio} con {barbiere}, {giorno} alle {ora}. A presto!"),
}
SAMPLE_VARS = {"nome": "Mario", "cliente": "Mario Rossi", "servizio": "Taglio", "barbiere": "Giulio",
               "giorno": "sabato 20 dic", "ora": "10:30", "prima": "venerdì 19 dic alle 09:00", "azione": "spostato",
               "titolo": "Chiusi per ferie", "testo": "Dal 10 al 20 agosto siamo in ferie. Prenota prima!"}


async def get_notif(key: str) -> dict:
    d = NOTIF_DEFS[key]
    saved = await db.settings.find_one({"key": f"notif:{key}"}, {"_id": 0, "key": 0}) or {}
    return {"key": key, "label": d["label"], "audience": d["audience"], "description": d["description"],
            "enabled": saved.get("enabled", d.get("enabled", True)),
            "title": saved.get("title", d["title"]), "body": saved.get("body", d["body"]),
            "offset_min": saved.get("offset_min", d.get("offset_min")), "offset_range": d.get("offset_range"),
            "variables": VARIABLES}


class _Vars(dict):
    def __missing__(self, k: str) -> str:
        return "{" + k + "}"


def render(template: str, values: dict) -> str:
    try:
        return template.format_map(_Vars(values))
    except (ValueError, IndexError, AttributeError):
        return template


def appt_vars(a: dict, prima: str = "", azione: str = "") -> dict:
    name = a.get("client_name", "")
    return {"nome": name.split(" ")[0], "cliente": name, "servizio": a.get("service_name", ""),
            "barbiere": a.get("barber_name", ""), "giorno": day_label(a["date"]), "ora": a["start"],
            "prima": prima, "azione": azione}


async def send_to(user_ids: list[str], title: str, body: str, url: str, idem: str | None = None) -> dict:
    from lib.native_push import native_push
    web = await push_to_users(user_ids, title, body, url)
    native = await native_push(user_ids, title, body, url, idem)
    return {"web": web, "native": native}


async def notify(key: str, user_ids: list[str], values: dict, url: str, idem: str | None = None) -> dict | None:
    """Sends notification `key` if it's switched on. Never raises."""
    try:
        cfg = await get_notif(key)
        if not cfg["enabled"] or not user_ids:
            return None
        return await send_to(user_ids, render(cfg["title"], values), render(cfg["body"], values), url, idem)
    except Exception:
        logger.exception("notify %s failed", key)
        return None


async def staff_notice(kind: str, a: dict, extra: str = "", prima: str = "") -> None:
    """In-app notice for the staff bell (always) + push to staff devices (if switched on)."""
    verb = {"prenotazione": "ha prenotato", "disdetta": "ha disdetto", "spostamento": "ha spostato"}[kind]
    text = f"{a['client_name']} {verb} {a['service_name']} con {a['barber_name']}, {_when(a)}{extra}"
    if prima:
        text += f" (prima {prima})"
    try:
        await db.notifications.insert_one({"id": str(uuid.uuid4()), "kind": kind, "text": text, "appointment_id": a["id"],
                                           "date": a["date"], "created_at": datetime.now(timezone.utc)})
    except Exception:
        logger.exception("staff notice failed")
    key = {"prenotazione": "booking_staff", "disdetta": "cancel_staff", "spostamento": "move_staff"}[kind]
    await notify(key, await staff_ids(), appt_vars(a, prima=prima), f"/staff?data={a['date']}")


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
    """Idempotent: each reminder flag is claimed atomically before sending.
    Flags are cleared when an appointment is moved, so reminders are regenerated for the new time;
    cancelled appointments are never matched, so their reminders simply never go out."""
    from emailer import send_email
    day, soon = await get_notif("reminder_day"), await get_notif("reminder_soon")
    off_d, off_s = int(day["offset_min"] or 1440), int(soon["offset_min"] or 30)
    now = datetime.now(ZoneInfo(TZ))
    dates = [(now + timedelta(days=i)).strftime("%Y-%m-%d") for i in range(0, off_d // 1440 + 2)]
    done = {"day": 0, "soon": 0}
    async for a in db.appointments.find({"date": {"$in": dates}, "status": "confermato", "client_user_id": {"$ne": None}}, {"_id": 0}):
        start = datetime.strptime(f"{a['date']} {a['start']}", "%Y-%m-%d %H:%M").replace(tzinfo=ZoneInfo(TZ))
        mins = (start - now).total_seconds() / 60
        created = a.get("rescheduled_at") or a.get("created_at")
        created = created.replace(tzinfo=timezone.utc) if isinstance(created, datetime) and created.tzinfo is None else created
        booked_ahead = (start - created).total_seconds() / 60 if isinstance(created, datetime) else 99999
        jobs = []
        if day["enabled"] and off_s < mins <= off_d and booked_ahead > off_d:
            jobs.append(("reminder_day_sent", day, "domani" if start.date() != now.date() else "oggi", "day"))
        if soon["enabled"] and 0 < mins <= off_s and booked_ahead > off_s:
            jobs.append(("reminder_soon_sent", soon, "tra poco", "soon"))
        for flag, cfg, lead, key in jobs:
            claimed = await db.appointments.update_one({"id": a["id"], flag: {"$ne": True}}, {"$set": {flag: True}})
            if claimed.modified_count != 1:
                continue
            done[key] += 1
            values = appt_vars(a)
            title, body = render(cfg["title"], values), render(cfg["body"], values)
            stamp = (a.get("rescheduled_at") or a.get("created_at") or "")
            idem = f"{flag}-{a['id']}-{a['date']}-{a['start']}-{str(stamp)[:19]}"
            await send_to([a["client_user_id"]], title, body, "/appuntamenti", idem)
            if a.get("client_email"):
                try:
                    await send_email(to=[a["client_email"]], subject=f"{title} - L'officina del barbiere",
                                     html=_reminder_html(a, lead, base_url), idempotency_key=idem)
                except Exception:
                    logger.exception("reminder email failed for %s", a["id"])
    return done
