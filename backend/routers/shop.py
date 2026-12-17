import os
import uuid
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Response

from lib.authz import IN_ENV, RANK, ROLES, current_member, require_staff
from lib.dates import today_iso
from lib.db import db
from lib.notify import _when, appt_vars, notify, push_to_users, staff_notice
from models.shop import (
    RescheduleIn,
    Appointment, Availability, BookingResult, Barber, BarberUpdate, BookingIn, Contacts, Theme, Hours, MediaItem, Me,
    ProfileIn, PublicInfo, RoleIn, Service, ServiceIn, StaffBookingIn, StampConfirmIn, StatusIn, UserRow, UsersList,
)

router = APIRouter()

SHOP_NAME = "L'officina del barbiere"
SLOT_STEP = 15  # si lavora a fasce da 15 minuti
STAMPS_REQUIRED = 10
CANCEL_MIN_HOURS = 2  # clients can cancel up to 2 hours before
REWARD_PRICE = 10.0
TZ = os.environ.get("APP_TZ", "Europe/Rome")

DEFAULT_BARBERS = [
    {"id": "barbiere-1", "name": "Giulio", "title": "Titolare", "order": 0},
    {"id": "barbiere-2", "name": "Piergiorgio", "title": "Collaboratore", "order": 1},
]
# (nome, minuti, prezzo, vale per il premio fedeltà, colore in agenda)
DEFAULT_SERVICES = [
    ("Taglio", 45, 18, True, "#1d7fc4"),
    ("Taglio Bimbo", 45, 15, False, "#9ea82c"),
    ("Taglio e Barba", 60, 27, False, "#0e95a8"),
    ("Barba Modellata", 15, 8, False, "#c0392b"),
    ("Barba Tradizionale", 30, 10, False, "#7b5ea7"),
]
_WORK = [{"start": "09:00", "end": "13:00"}, {"start": "15:00", "end": "19:30"}]
DEFAULT_HOURS = {"days": [{"weekday": d, "ranges": _WORK if 1 <= d <= 5 else []} for d in range(7)]}


async def ensure_defaults() -> None:
    if await db.barbers.count_documents({}) == 0:
        await db.barbers.insert_many([dict(b) for b in DEFAULT_BARBERS])
    if await db.services.count_documents({}) == 0:
        await db.services.insert_many([
            {"id": str(uuid.uuid4()), "name": n, "duration_min": d, "price": float(p),
             "loyalty_eligible": le, "color": c, "order": i}
            for i, (n, d, p, le, c) in enumerate(DEFAULT_SERVICES)
        ])
    if await db.settings.find_one({"key": "hours"}) is None:
        await db.settings.insert_one({"key": "hours", **DEFAULT_HOURS})


# ---------- helpers ----------
def to_min(hhmm: str) -> int:
    h, m = hhmm.split(":")
    return int(h) * 60 + int(m)


def fmt(minutes: int) -> str:
    return f"{minutes // 60:02d}:{minutes % 60:02d}"


def now_hhmm() -> str:
    n = datetime.now(ZoneInfo(TZ))
    return fmt(n.hour * 60 + n.minute)


def parse_date(date: str) -> datetime:
    try:
        return datetime.strptime(date, "%Y-%m-%d")
    except ValueError:
        raise HTTPException(status_code=422, detail="Data non valida")


def utc(dt):
    return dt.replace(tzinfo=timezone.utc) if isinstance(dt, datetime) and dt.tzinfo is None else dt


async def get_barbers() -> list[Barber]:
    return [Barber(**b) for b in await db.barbers.find({}, {"_id": 0}).sort("order", 1).to_list(10)]


async def get_services() -> list[Service]:
    return [Service(**s) for s in await db.services.find({}, {"_id": 0}).sort("order", 1).to_list(200)]


async def get_hours() -> Hours:
    doc = await db.settings.find_one({"key": "hours"}, {"_id": 0, "key": 0})
    return Hours(**(doc or DEFAULT_HOURS))


async def get_contacts() -> Contacts:
    doc = await db.settings.find_one({"key": "contacts"}, {"_id": 0, "key": 0})
    return Contacts(**(doc or {}))


async def get_theme() -> Theme:
    doc = await db.settings.find_one({"key": "theme"}, {"_id": 0, "key": 0})
    return Theme(**(doc or {}))


async def load_barber(barber_id: str) -> dict:
    b = await db.barbers.find_one({"id": barber_id}, {"_id": 0})
    if not b:
        raise HTTPException(status_code=404, detail="Barbiere non trovato")
    return b


async def load_service(service_id: str) -> dict:
    s = await db.services.find_one({"id": service_id}, {"_id": 0})
    if not s:
        raise HTTPException(status_code=404, detail="Servizio non trovato")
    return s


async def busy_ranges(barber_id: str, date: str, exclude_id: str | None = None) -> list[tuple[int, int]]:
    q: dict = {"barber_id": barber_id, "date": date, "status": {"$ne": "cancellato"}}
    if exclude_id:
        q["id"] = {"$ne": exclude_id}
    docs = await db.appointments.find(q, {"_id": 0, "start": 1, "end": 1}
    ).to_list(500)
    return [(to_min(d["start"]), to_min(d["end"])) for d in docs]


def overlaps(start: int, end: int, busy: list[tuple[int, int]]) -> bool:
    return any(start < b_end and end > b_start for b_start, b_end in busy)


async def closures_for(date: str, barber_id: str) -> list[dict]:
    """Ferie/chiusure/pause that apply to this barber on this date (shop-wide ones included)."""
    return await db.closures.find(
        {"is_deleted": False, "date_from": {"$lte": date}, "date_to": {"$gte": date}, "barber_id": {"$in": [None, barber_id]}},
        {"_id": 0}).to_list(50)


async def compute_slots(barber_id: str, service: dict, date: str, exclude_id: str | None = None) -> tuple[bool, list[str]]:
    day = parse_date(date)
    hours = await get_hours()
    ranges = next((d.ranges for d in hours.days if d.weekday == day.weekday()), [])
    if not ranges:
        return True, []
    blocks = await closures_for(date, barber_id)
    if any(c.get("start") is None for c in blocks):
        return True, []
    today = today_iso(TZ)
    if date < today:
        return False, []
    min_start = to_min(now_hhmm()) if date == today else -1
    busy = await busy_ranges(barber_id, date, exclude_id) + [(to_min(c["start"]), to_min(c["end"])) for c in blocks]
    dur = service["duration_min"]
    slots: list[str] = []
    for r in ranges:
        t, end = to_min(r.start), to_min(r.end)
        while t + dur <= end:
            if t > min_start and not overlaps(t, t + dur, busy):
                slots.append(fmt(t))
            t += SLOT_STEP
    return False, slots


# ---------- loyalty: derived from appointments, never a drifting counter ----------
def _done_filter() -> dict:
    # A stamp counts only once the barber confirms it on the appointment (agenda → "Conferma bollino").
    return {"status": "confermato", "stamp_confirmed": True}


async def stamp_balances(user_ids: list[str] | None = None) -> dict[str, dict]:
    """{user_id: {"stamps", "visits"}}: one stamp per visit confirmed by the barber (rewards excluded),
    minus 10 for every reward booked (an upcoming reward reserves its stamps), plus manual adjustments."""
    scope = {"client_user_id": {"$in": user_ids} if user_ids is not None else {"$ne": None}}
    out: dict[str, dict] = {}
    async for row in db.appointments.aggregate([
        {"$match": {**scope, **_done_filter()}},
        {"$group": {"_id": "$client_user_id",
                    "visits": {"$sum": 1},
                    "earned": {"$sum": {"$cond": [{"$eq": ["$reward", True]}, 0, 1]}}}},
    ]):
        out[row["_id"]] = {"visits": row["visits"], "earned": row["earned"], "used": 0}
    async for row in db.appointments.aggregate([
        {"$match": {**scope, "reward": True, "status": {"$ne": "cancellato"}}},
        {"$group": {"_id": "$client_user_id", "n": {"$sum": 1}}},
    ]):
        out.setdefault(row["_id"], {"visits": 0, "earned": 0, "used": 0})["used"] = row["n"]
    q = {"user_id": {"$in": user_ids}} if user_ids is not None else {"stamp_adjust": {"$ne": None}}
    adjusts = {u["user_id"]: u.get("stamp_adjust", 0) or 0 async for u in db.users.find(q, {"user_id": 1, "stamp_adjust": 1})}
    result: dict[str, dict] = {}
    for uid in set(out) | set(adjusts):
        r = out.get(uid, {"visits": 0, "earned": 0, "used": 0})
        result[uid] = {"stamps": max(0, r["earned"] + adjusts.get(uid, 0) - STAMPS_REQUIRED * r["used"]),
                       "visits": r["visits"]}
    return result


async def stamps_of(user_id: str) -> int:
    return (await stamp_balances([user_id])).get(user_id, {"stamps": 0})["stamps"]


def to_appt(doc: dict) -> Appointment:
    return Appointment(**{**doc, "created_at": utc(doc.get("created_at"))})


async def insert_appointment(body: BookingIn, client: dict, created_by: str, check_hours: bool,
                             series_id: str | None = None) -> Appointment:
    barber = await load_barber(body.barber_id)
    service = await load_service(body.service_id)
    start = to_min(body.start)
    end = start + service["duration_min"]
    if check_hours:
        _, slots = await compute_slots(body.barber_id, service, body.date)
        if body.start not in slots:
            raise HTTPException(status_code=409, detail="Orario non più disponibile")
    else:
        parse_date(body.date)
        if end > 24 * 60:
            raise HTTPException(status_code=422, detail="Orario non valido")
        if overlaps(start, end, await busy_ranges(body.barber_id, body.date)):
            raise HTTPException(status_code=409, detail="Il barbiere è già occupato in questo orario")
    price, reward = service["price"], False
    if client.get("user_id") and service.get("loyalty_eligible") and await stamps_of(client["user_id"]) >= STAMPS_REQUIRED:
        price, reward = REWARD_PRICE, True
    doc = {
        "id": str(uuid.uuid4()),
        "barber_id": barber["id"], "barber_name": barber["name"],
        "service_id": service["id"], "service_name": service["name"],
        "duration_min": service["duration_min"], "price": price, "reward": reward,
        "color": service.get("color", "#1d7fc4"),
        "date": body.date, "start": fmt(start), "end": fmt(end),
        "client_user_id": client.get("user_id"),
        "client_name": client["name"], "client_phone": client.get("phone", ""),
        "client_email": client.get("email", ""),
        "notes": body.notes, "status": "confermato",
        "series_id": series_id, "repeat_every_days": body.repeat_every_days if series_id else None,
        "created_by": created_by, "created_at": datetime.now(timezone.utc),
    }
    await db.appointments.insert_one(dict(doc))
    return to_appt(doc)


async def insert_series(body: BookingIn, client: dict, created_by: str, check_hours: bool) -> BookingResult:
    """First date must succeed; later dates of a repeating series are skipped when taken or closed."""
    count = body.repeat_count if body.repeat_every_days else 1
    series_id = str(uuid.uuid4()) if count > 1 else None
    first = await insert_appointment(body, client, created_by, check_hours, series_id)
    made, skipped = [first], []
    for i in range(1, count):
        d = (parse_date(body.date) + timedelta(days=i * body.repeat_every_days)).strftime("%Y-%m-%d")
        try:
            made.append(await insert_appointment(body.model_copy(update={"date": d}), client, created_by, check_hours, series_id))
        except HTTPException:
            skipped.append(d)
    return BookingResult(appointments=made, skipped=skipped)


def profile_complete(m: dict) -> bool:
    return bool(m.get("first_name") and m.get("last_name") and m.get("phone"))


async def to_me(m: dict) -> Me:
    stamps = await stamps_of(m["user_id"])
    seen = utc(m.get("messages_seen_at")) or datetime(2000, 1, 1, tzinfo=timezone.utc)
    inbox = {"to_user_id": "__staff__"} if m["role"] == "staff" else {"to_user_id": {"$in": [m["user_id"], None]}}
    unread = await db.messages.count_documents({**inbox, "created_at": {"$gt": seen}})
    return Me(
        user_id=m["user_id"], role=m["role"], email=m.get("email", ""),
        first_name=m.get("first_name", ""), last_name=m.get("last_name", ""), phone=m.get("phone", ""),
        profile_complete=profile_complete(m), blocked=bool(m.get("blocked")),
        stamps=stamps, reward_ready=stamps >= STAMPS_REQUIRED, unread=unread,
    )


def media_item(d: dict) -> MediaItem:
    return MediaItem(id=d["id"], kind=d["kind"], url=f"/api/media/{d['id']}")


# ---------- public ----------
@router.get("/shop", response_model=PublicInfo)
async def shop_info():
    media = await db.media.find({"is_deleted": False}, {"_id": 0}).sort("created_at", 1).to_list(100)
    logos = [m for m in media if m["kind"] == "logo"]
    return PublicInfo(
        shop_name=SHOP_NAME, today=today_iso(TZ),
        barbers=await get_barbers(), services=await get_services(), hours=await get_hours(),
        contacts=await get_contacts(), theme=await get_theme(),
        photos=[media_item(m) for m in media if m["kind"] == "photo"],
        logo_url=media_item(logos[-1]).url if logos else None,
        stamps_required=STAMPS_REQUIRED, reward_price=REWARD_PRICE,
    )


@router.get("/availability", response_model=Availability)
async def availability(service_id: str, barber_id: str, date: str = Query(pattern=r"^\d{4}-\d{2}-\d{2}$"),
                       exclude: str | None = Query(default=None, max_length=64)):
    """Public: guests can browse free times; booking requires an account.
    `exclude` = appointment being moved, so its own time shows as free."""
    await load_barber(barber_id)
    service = await load_service(service_id)
    closed, slots = await compute_slots(barber_id, service, date, exclude)
    reason = None
    if closed:
        whole = [c for c in await closures_for(date, barber_id) if c.get("start") is None]
        reason = (whole[0].get("reason") or "Chiuso") if whole else None
    return Availability(date=date, barber_id=barber_id, service_id=service_id, closed=closed, slots=slots, closed_reason=reason)


# ---------- me ----------
@router.get("/me", response_model=Me)
async def me(member: dict = Depends(current_member)):
    return await to_me(member)


@router.put("/me/profile", response_model=Me)
async def update_profile(body: ProfileIn, member: dict = Depends(current_member)):
    fields = {"first_name": body.first_name.strip(), "last_name": body.last_name.strip(), "phone": body.phone.strip()}
    await db.users.update_one({"user_id": member["user_id"]}, {"$set": fields})
    return await to_me({**member, **fields})


# ---------- client booking ----------
@router.post("/appointments", response_model=BookingResult, status_code=201)
async def book(body: BookingIn, member: dict = Depends(current_member)):
    if member.get("blocked"):
        raise HTTPException(status_code=403, detail="Il tuo account è bloccato. Contatta la barberia.")
    if not profile_complete(member):
        raise HTTPException(status_code=400, detail="Completa il profilo prima di prenotare")
    client = {
        "user_id": member["user_id"], "name": f"{member['first_name']} {member['last_name']}",
        "phone": member["phone"], "email": member.get("email", ""),
    }
    result = await insert_series(body, client, created_by=member["user_id"], check_hours=True)
    n = len(result.appointments)
    first = result.appointments[0].model_dump()
    await staff_notice("prenotazione", first, f" (serie di {n})" if n > 1 else "")
    await notify("client_confirm", [member["user_id"]], appt_vars(first), "/appuntamenti")
    return result


@router.get("/appointments/mine", response_model=list[Appointment])
async def my_appointments(member: dict = Depends(current_member)):
    docs = await db.appointments.find({"client_user_id": member["user_id"]}, {"_id": 0}) \
        .sort([("date", -1), ("start", -1)]).to_list(300)
    return [to_appt(d) for d in docs]


def _too_late(doc: dict) -> bool:
    start = datetime.strptime(f"{doc['date']} {doc['start']}", "%Y-%m-%d %H:%M").replace(tzinfo=ZoneInfo(TZ))
    return start - datetime.now(ZoneInfo(TZ)) < timedelta(hours=CANCEL_MIN_HOURS)


@router.post("/appointments/{appt_id}/cancel", response_model=list[Appointment])
async def cancel(appt_id: str, background: BackgroundTasks, series: bool = False, member: dict = Depends(current_member)):
    """Cancel one appointment, or with ?series=true it and every later one of its series."""
    staff = member["role"] == "staff"
    scope = {} if staff else {"client_user_id": member["user_id"]}
    doc = await db.appointments.find_one({"id": appt_id, **scope}, {"_id": 0})
    if not doc or doc["status"] == "cancellato":
        raise HTTPException(status_code=404, detail="Appuntamento non trovato")
    if not staff and _too_late(doc):
        raise HTTPException(status_code=400, detail=f"Puoi disdire solo fino a {CANCEL_MIN_HOURS} ore prima. Chiama la barberia.")
    targets = [doc]
    if series and doc.get("series_id"):
        later = await db.appointments.find(
            {"series_id": doc["series_id"], "status": "confermato", "id": {"$ne": appt_id}, **scope,
             "$or": [{"date": {"$gt": doc["date"]}}, {"date": doc["date"], "start": {"$gt": doc["start"]}}]},
            {"_id": 0}).to_list(50)
        targets += [d for d in later if staff or not _too_late(d)]
    ids = [d["id"] for d in targets]
    await db.appointments.update_many({"id": {"$in": ids}}, {"$set": {"status": "cancellato"}})
    if staff and doc.get("client_user_id"):
        await notify("client_change", [doc["client_user_id"]], appt_vars(doc, azione="annullato"), "/appuntamenti")
    if not staff:
        await staff_notice("disdetta", doc, f" (+{len(ids) - 1} della serie)" if len(ids) > 1 else "")
    from routers.waitlist import match_freed
    for d in targets:
        background.add_task(match_freed, d)
    return [to_appt({**d, "status": "cancellato"}) for d in targets]


@router.post("/appointments/{appt_id}/reschedule", response_model=Appointment)
async def reschedule(appt_id: str, body: RescheduleIn, background: BackgroundTasks, member: dict = Depends(current_member)):
    """Move an appointment to another day/time/barber. Clients: up to 2 hours before. Reminders are regenerated."""
    staff = member["role"] == "staff"
    scope = {} if staff else {"client_user_id": member["user_id"]}
    doc = await db.appointments.find_one({"id": appt_id, "status": "confermato", **scope}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Appuntamento non trovato")
    if not staff and _too_late(doc):
        raise HTTPException(status_code=400, detail=f"Puoi spostare solo fino a {CANCEL_MIN_HOURS} ore prima. Chiama la barberia.")
    if (body.barber_id, body.date, body.start) == (doc["barber_id"], doc["date"], doc["start"]):
        raise HTTPException(status_code=400, detail="Scegli un giorno o un orario diverso")
    barber = await load_barber(body.barber_id)
    service = await load_service(doc["service_id"])
    _, slots = await compute_slots(body.barber_id, service, body.date, exclude_id=appt_id)
    if body.start not in slots:
        raise HTTPException(status_code=409, detail="Orario non disponibile: è occupato, bloccato o fuori dagli orari di apertura")
    start = to_min(body.start)
    update = {"barber_id": barber["id"], "barber_name": barber["name"], "date": body.date, "start": fmt(start),
              "end": fmt(start + doc["duration_min"]), "rescheduled_at": datetime.now(timezone.utc),
              "moved_from": {"date": doc["date"], "start": doc["start"], "barber_id": doc["barber_id"]}}
    res = await db.appointments.update_one({"id": appt_id, "status": "confermato"},
                                           {"$set": update, "$unset": {"reminder_day_sent": "", "reminder_soon_sent": ""}})
    if res.modified_count != 1:
        raise HTTPException(status_code=409, detail="Appuntamento modificato nel frattempo, riprova")
    new = {**doc, **update}
    prima = _when(doc)
    if staff:
        if doc.get("client_user_id"):
            await notify("client_change", [doc["client_user_id"]], appt_vars(new, prima=prima, azione="spostato"), "/appuntamenti")
    else:
        await staff_notice("spostamento", new, prima=prima)
    from routers.waitlist import match_freed
    background.add_task(match_freed, doc)
    return to_appt({k: v for k, v in new.items() if k not in ("reminder_day_sent", "reminder_soon_sent")})


# ---------- staff ----------
@router.get("/staff/agenda", response_model=list[Appointment])
async def agenda(date: str = Query(pattern=r"^\d{4}-\d{2}-\d{2}$"), member: dict = Depends(require_staff)):
    docs = await db.appointments.find({"date": date, "status": {"$ne": "cancellato"}}, {"_id": 0}).sort("start", 1).to_list(500)
    return [to_appt(d) for d in docs]


@router.post("/staff/appointments", response_model=BookingResult, status_code=201)
async def staff_book(body: StaffBookingIn, member: dict = Depends(require_staff)):
    if body.client_user_id:
        u = await db.users.find_one({"user_id": body.client_user_id}, {"_id": 0})
        if not u:
            raise HTTPException(status_code=404, detail="Cliente non trovato")
        client = {"user_id": u["user_id"], "name": f"{u.get('first_name', '')} {u.get('last_name', '')}".strip() or u.get("email", ""),
                  "phone": u.get("phone", ""), "email": u.get("email", "")}
    else:
        if not body.client_name.strip():
            raise HTTPException(status_code=422, detail="Inserisci il nome del cliente")
        client = {"user_id": None, "name": body.client_name.strip(), "phone": body.client_phone.strip()}
    return await insert_series(body, client, created_by=member["user_id"], check_hours=False)


@router.patch("/staff/appointments/{appt_id}/status", response_model=Appointment)
async def set_status(appt_id: str, body: StatusIn, member: dict = Depends(require_staff)):
    doc = await db.appointments.find_one_and_update(
        {"id": appt_id, "status": {"$ne": "cancellato"}}, {"$set": {"status": body.status}},
        projection={"_id": 0}, return_document=True)
    if not doc:
        raise HTTPException(status_code=404, detail="Appuntamento non trovato")
    return to_appt(doc)


@router.patch("/staff/appointments/{appt_id}/stamp", response_model=Appointment)
async def confirm_stamp(appt_id: str, body: StampConfirmIn, member: dict = Depends(require_staff)):
    doc = await db.appointments.find_one({"id": appt_id, "status": "confermato"}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Appuntamento non trovato")
    if not doc.get("client_user_id"):
        raise HTTPException(status_code=400, detail="Solo i clienti registrati nell'app hanno la tessera")
    if doc.get("reward"):
        raise HTTPException(status_code=400, detail="Il taglio premio non dà bollino")
    await db.appointments.update_one({"id": appt_id}, {"$set": {"stamp_confirmed": body.confirmed}})
    if body.confirmed:
        n = min(await stamps_of(doc["client_user_id"]), STAMPS_REQUIRED)
        msg = "Tessera completa! Il prossimo taglio costa 10 €" if n >= STAMPS_REQUIRED else f"Hai {n} bollini su {STAMPS_REQUIRED}"
        await push_to_users([doc["client_user_id"]], "Bollino aggiunto alla tessera", msg, "/tessera")
    return to_appt({**doc, "stamp_confirmed": body.confirmed})


@router.post("/staff/services", response_model=Service, status_code=201)
async def add_service(body: ServiceIn, member: dict = Depends(require_staff)):
    last = await db.services.find_one({}, sort=[("order", -1)])
    doc = {"id": str(uuid.uuid4()), **body.model_dump(), "order": (last["order"] + 1) if last else 0}
    await db.services.insert_one(dict(doc))
    return Service(**doc)


@router.put("/staff/services/{service_id}", response_model=Service)
async def edit_service(service_id: str, body: ServiceIn, member: dict = Depends(require_staff)):
    res = await db.services.find_one_and_update(
        {"id": service_id}, {"$set": body.model_dump()}, projection={"_id": 0}, return_document=True)
    if not res:
        raise HTTPException(status_code=404, detail="Servizio non trovato")
    return Service(**res)


@router.delete("/staff/services/{service_id}", status_code=204)
async def delete_service(service_id: str, member: dict = Depends(require_staff)):
    # Past appointments keep their own copy of name/price/duration, so removing the menu entry is safe.
    if (await db.services.delete_one({"id": service_id})).deleted_count == 0:
        raise HTTPException(status_code=404, detail="Servizio non trovato")
    return Response(status_code=204)


@router.put("/staff/barbers/{barber_id}", response_model=Barber)
async def edit_barber(barber_id: str, body: BarberUpdate, member: dict = Depends(require_staff)):
    res = await db.barbers.find_one_and_update(
        {"id": barber_id}, {"$set": {"name": body.name.strip(), "title": body.title.strip()}},
        projection={"_id": 0}, return_document=True)
    if not res:
        raise HTTPException(status_code=404, detail="Barbiere non trovato")
    await db.appointments.update_many({"barber_id": barber_id}, {"$set": {"barber_name": res["name"]}})
    return Barber(**res)


@router.put("/staff/hours", response_model=Hours)
async def edit_hours(body: Hours, member: dict = Depends(require_staff)):
    days = {d.weekday: d for d in body.days}
    for d in days.values():
        for r in d.ranges:
            if to_min(r.start) >= to_min(r.end):
                raise HTTPException(status_code=422, detail="Ogni fascia deve finire dopo l'inizio")
    clean = Hours(days=[days.get(i) or {"weekday": i, "ranges": []} for i in range(7)])
    await db.settings.update_one({"key": "hours"}, {"$set": clean.model_dump()}, upsert=True)
    return clean


@router.put("/staff/contacts", response_model=Contacts)
async def edit_contacts(body: Contacts, member: dict = Depends(require_staff)):
    await db.settings.update_one({"key": "contacts"}, {"$set": body.model_dump()}, upsert=True)
    return body


@router.put("/staff/theme", response_model=Theme)
async def edit_theme(body: Theme, member: dict = Depends(require_staff)):
    await db.settings.update_one({"key": "theme"}, {"$set": body.model_dump()}, upsert=True)
    return body


@router.get("/staff/users", response_model=UsersList)
async def list_users(member: dict = Depends(require_staff)):
    docs = await db.users.find(IN_ENV, {"_id": 0}).sort("created_at", -1).to_list(2000)
    users = [UserRow(user_id=d["user_id"], email=d.get("email", ""), first_name=d.get("first_name", ""),
                     last_name=d.get("last_name", ""), phone=d.get("phone", ""), role=d.get("role") or "cliente")
             for d in docs]
    return UsersList(roles=ROLES, users=users)


@router.patch("/staff/users/{user_id}/role", response_model=UserRow)
async def set_role(user_id: str, body: RoleIn, member: dict = Depends(require_staff)):
    if body.role not in ROLES or RANK[body.role] > RANK[member["role"]]:
        raise HTTPException(status_code=403, detail="Ruolo non consentito")
    target = await db.users.find_one({"user_id": user_id, **IN_ENV}, {"_id": 0})
    if not target:
        raise HTTPException(status_code=404, detail="Utente non trovato")
    if target.get("role") == "staff" and body.role != "staff":
        if await db.users.count_documents({"role": "staff", **IN_ENV}) <= 1:
            raise HTTPException(status_code=400, detail="Serve almeno un account staff")
    await db.users.update_one({"user_id": user_id}, {"$set": {"role": body.role}})
    t = {**target, "role": body.role}
    return UserRow(user_id=t["user_id"], email=t.get("email", ""), first_name=t.get("first_name", ""),
                   last_name=t.get("last_name", ""), phone=t.get("phone", ""), role=t["role"])
