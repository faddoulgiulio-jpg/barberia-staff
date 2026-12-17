import os
import uuid
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query, Response

from lib.authz import IN_ENV, RANK, ROLES, current_member, require_staff
from lib.dates import today_iso
from lib.db import db
from models.shop import (
    Appointment, Availability, Barber, BarberUpdate, BookingIn, Hours, Me, ProfileIn,
    PublicInfo, RoleIn, Service, ServiceIn, StaffBookingIn, UserRow, UsersList,
)

router = APIRouter()

SHOP_NAME = "L'officina del barbiere"
SLOT_STEP = 15  # minuti tra un orario di inizio e il successivo
TZ = os.environ.get("APP_TZ", "Europe/Rome")

DEFAULT_BARBERS = [
    {"id": "barbiere-1", "name": "Titolare", "title": "Titolare", "order": 0},
    {"id": "barbiere-2", "name": "Collaboratore", "title": "Collaboratore", "order": 1},
]
DEFAULT_SERVICES = [
    ("Taglio", 30, 20), ("Taglio + Barba", 45, 30), ("Barba", 20, 12), ("Taglio bambino", 25, 15),
]
_WORK = [{"start": "09:00", "end": "13:00"}, {"start": "15:00", "end": "19:30"}]
DEFAULT_HOURS = {"days": [{"weekday": d, "ranges": _WORK if 1 <= d <= 5 else []} for d in range(7)]}


async def ensure_defaults() -> None:
    if await db.barbers.count_documents({}) == 0:
        await db.barbers.insert_many([dict(b) for b in DEFAULT_BARBERS])
    if await db.services.count_documents({}) == 0:
        await db.services.insert_many([
            {"id": str(uuid.uuid4()), "name": n, "duration_min": d, "price": float(p), "order": i}
            for i, (n, d, p) in enumerate(DEFAULT_SERVICES)
        ])
    if await db.settings.find_one({"key": "hours"}) is None:
        await db.settings.insert_one({"key": "hours", **DEFAULT_HOURS})


# ---------- helpers ----------
def to_min(hhmm: str) -> int:
    h, m = hhmm.split(":")
    return int(h) * 60 + int(m)


def fmt(minutes: int) -> str:
    return f"{minutes // 60:02d}:{minutes % 60:02d}"


def now_local() -> datetime:
    return datetime.now(ZoneInfo(TZ))


def parse_date(date: str) -> datetime:
    try:
        return datetime.strptime(date, "%Y-%m-%d")
    except ValueError:
        raise HTTPException(status_code=422, detail="Data non valida")


async def get_barbers() -> list[Barber]:
    return [Barber(**b) for b in await db.barbers.find({}, {"_id": 0}).sort("order", 1).to_list(10)]


async def get_services() -> list[Service]:
    return [Service(**s) for s in await db.services.find({}, {"_id": 0}).sort("order", 1).to_list(200)]


async def get_hours() -> Hours:
    doc = await db.settings.find_one({"key": "hours"}, {"_id": 0, "key": 0})
    return Hours(**(doc or DEFAULT_HOURS))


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


async def busy_ranges(barber_id: str, date: str) -> list[tuple[int, int]]:
    docs = await db.appointments.find(
        {"barber_id": barber_id, "date": date, "status": "confermato"}, {"_id": 0, "start": 1, "end": 1}
    ).to_list(500)
    return [(to_min(d["start"]), to_min(d["end"])) for d in docs]


def overlaps(start: int, end: int, busy: list[tuple[int, int]]) -> bool:
    return any(start < b_end and end > b_start for b_start, b_end in busy)


async def compute_slots(barber_id: str, service: dict, date: str) -> tuple[bool, list[str]]:
    day = parse_date(date)
    hours = await get_hours()
    ranges = next((d.ranges for d in hours.days if d.weekday == day.weekday()), [])
    if not ranges:
        return True, []
    today = today_iso(TZ)
    if date < today:
        return False, []
    now = now_local()
    min_start = now.hour * 60 + now.minute if date == today else -1
    busy = await busy_ranges(barber_id, date)
    dur = service["duration_min"]
    slots: list[str] = []
    for r in ranges:
        t, end = to_min(r.start), to_min(r.end)
        while t + dur <= end:
            if t > min_start and not overlaps(t, t + dur, busy):
                slots.append(fmt(t))
            t += SLOT_STEP
    return False, slots


def to_appt(doc: dict) -> Appointment:
    ca = doc.get("created_at")
    if isinstance(ca, datetime) and ca.tzinfo is None:
        doc["created_at"] = ca.replace(tzinfo=timezone.utc)
    return Appointment(**doc)


async def insert_appointment(body: BookingIn, client: dict, created_by: str, check_hours: bool) -> Appointment:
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
    doc = {
        "id": str(uuid.uuid4()),
        "barber_id": barber["id"], "barber_name": barber["name"],
        "service_id": service["id"], "service_name": service["name"],
        "duration_min": service["duration_min"], "price": service["price"],
        "date": body.date, "start": fmt(start), "end": fmt(end),
        "client_user_id": client.get("user_id"),
        "client_name": client["name"], "client_phone": client.get("phone", ""),
        "client_email": client.get("email", ""),
        "notes": body.notes, "status": "confermato",
        "created_by": created_by, "created_at": datetime.now(timezone.utc),
    }
    await db.appointments.insert_one(dict(doc))
    return to_appt(doc)


def to_me(m: dict) -> Me:
    first, last, phone = m.get("first_name", ""), m.get("last_name", ""), m.get("phone", "")
    return Me(
        user_id=m["user_id"], role=m["role"], email=m.get("email", ""),
        first_name=first, last_name=last, phone=phone,
        profile_complete=bool(first and last and phone),
    )


def require_profile(member: dict) -> None:
    if not to_me(member).profile_complete:
        raise HTTPException(status_code=400, detail="Completa il profilo prima di prenotare")


# ---------- public ----------
@router.get("/shop", response_model=PublicInfo)
async def shop_info():
    return PublicInfo(
        shop_name=SHOP_NAME, today=today_iso(TZ),
        barbers=await get_barbers(), services=await get_services(), hours=await get_hours(),
    )


# ---------- me ----------
@router.get("/me", response_model=Me)
async def me(member: dict = Depends(current_member)):
    return to_me(member)


@router.put("/me/profile", response_model=Me)
async def update_profile(body: ProfileIn, member: dict = Depends(current_member)):
    fields = {"first_name": body.first_name.strip(), "last_name": body.last_name.strip(), "phone": body.phone.strip()}
    await db.users.update_one({"user_id": member["user_id"]}, {"$set": fields})
    return to_me({**member, **fields})


# ---------- client booking ----------
@router.get("/availability", response_model=Availability)
async def availability(
    service_id: str, barber_id: str, date: str = Query(pattern=r"^\d{4}-\d{2}-\d{2}$"),
    member: dict = Depends(current_member),
):
    await load_barber(barber_id)
    service = await load_service(service_id)
    closed, slots = await compute_slots(barber_id, service, date)
    return Availability(date=date, barber_id=barber_id, service_id=service_id, closed=closed, slots=slots)


@router.post("/appointments", response_model=Appointment, status_code=201)
async def book(body: BookingIn, member: dict = Depends(current_member)):
    require_profile(member)
    client = {
        "user_id": member["user_id"], "name": f"{member['first_name']} {member['last_name']}",
        "phone": member["phone"], "email": member.get("email", ""),
    }
    return await insert_appointment(body, client, created_by=member["user_id"], check_hours=True)


@router.get("/appointments/mine", response_model=list[Appointment])
async def my_appointments(member: dict = Depends(current_member)):
    docs = await db.appointments.find({"client_user_id": member["user_id"]}, {"_id": 0}) \
        .sort([("date", -1), ("start", -1)]).to_list(300)
    return [to_appt(d) for d in docs]


@router.post("/appointments/{appt_id}/cancel", response_model=Appointment)
async def cancel(appt_id: str, member: dict = Depends(current_member)):
    scope = {} if member["role"] == "staff" else {"client_user_id": member["user_id"]}
    doc = await db.appointments.find_one({"id": appt_id, **scope}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Appuntamento non trovato")
    if member["role"] != "staff":
        now = now_local()
        if (doc["date"], doc["start"]) <= (today_iso(TZ), fmt(now.hour * 60 + now.minute)):
            raise HTTPException(status_code=400, detail="Non puoi annullare un appuntamento passato")
    await db.appointments.update_one({"id": appt_id}, {"$set": {"status": "cancellato"}})
    return to_appt({**doc, "status": "cancellato"})


# ---------- staff ----------
@router.get("/staff/agenda", response_model=list[Appointment])
async def agenda(date: str = Query(pattern=r"^\d{4}-\d{2}-\d{2}$"), member: dict = Depends(require_staff)):
    docs = await db.appointments.find({"date": date, "status": "confermato"}, {"_id": 0}).sort("start", 1).to_list(500)
    return [to_appt(d) for d in docs]


@router.post("/staff/appointments", response_model=Appointment, status_code=201)
async def staff_book(body: StaffBookingIn, member: dict = Depends(require_staff)):
    client = {"user_id": None, "name": body.client_name.strip(), "phone": body.client_phone.strip()}
    return await insert_appointment(body, client, created_by=member["user_id"], check_hours=False)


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
