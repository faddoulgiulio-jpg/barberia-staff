"""Lista d'attesa: 'Avvisami se si libera un posto'. Matching runs when a slot is freed (cancel or move)."""

import logging
import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Response

from lib.authz import current_member
from lib.dates import today_iso
from lib.db import db
from lib.notify import appt_vars, notify
from models.shop import WaitlistIn, WaitlistItem
from routers.shop import TZ, compute_slots, parse_date

logger = logging.getLogger(__name__)
router = APIRouter()


async def _names(body: WaitlistIn) -> dict:
    out: dict = {"service_name": None, "barber_name": None}
    if body.service_id:
        s = await db.services.find_one({"id": body.service_id}, {"_id": 0, "name": 1})
        if not s:
            raise HTTPException(status_code=404, detail="Servizio non trovato")
        out["service_name"] = s["name"]
    if body.barber_id:
        b = await db.barbers.find_one({"id": body.barber_id}, {"_id": 0, "name": 1})
        if not b:
            raise HTTPException(status_code=404, detail="Barbiere non trovato")
        out["barber_name"] = b["name"]
    return out


def _item(d: dict) -> WaitlistItem:
    created = d["created_at"]
    if created.tzinfo is None:
        created = created.replace(tzinfo=timezone.utc)
    return WaitlistItem(**{**d, "created_at": created, "notified_count": len(d.get("notified", []))})


@router.get("/waitlist/mine", response_model=list[WaitlistItem])
async def mine(member: dict = Depends(current_member)):
    docs = await db.waitlist.find({"user_id": member["user_id"], "is_deleted": False}, {"_id": 0}).sort("created_at", -1).to_list(50)
    return [_item(d) for d in docs]


@router.post("/waitlist", response_model=WaitlistItem, status_code=201)
async def create(body: WaitlistIn, member: dict = Depends(current_member)):
    if member.get("blocked"):
        raise HTTPException(status_code=403, detail="Il tuo account è bloccato. Contatta la barberia.")
    if await db.waitlist.count_documents({"user_id": member["user_id"], "is_deleted": False}) >= 10:
        raise HTTPException(status_code=400, detail="Puoi avere al massimo 10 richieste attive")
    doc = {"id": str(uuid.uuid4()), "user_id": member["user_id"], **body.model_dump(), **await _names(body),
           "dates": sorted(set(body.dates)), "weekdays": sorted(set(body.weekdays)),
           "notified": [], "is_deleted": False, "created_at": datetime.now(timezone.utc)}
    await db.waitlist.insert_one(dict(doc))
    return _item(doc)


@router.put("/waitlist/{item_id}", response_model=WaitlistItem)
async def update(item_id: str, body: WaitlistIn, member: dict = Depends(current_member)):
    fields = {**body.model_dump(), **await _names(body), "dates": sorted(set(body.dates)), "weekdays": sorted(set(body.weekdays))}
    doc = await db.waitlist.find_one_and_update(
        {"id": item_id, "user_id": member["user_id"], "is_deleted": False}, {"$set": fields},
        projection={"_id": 0}, return_document=True)
    if not doc:
        raise HTTPException(status_code=404, detail="Richiesta non trovata")
    return _item(doc)


@router.delete("/waitlist/{item_id}", status_code=204)
async def remove(item_id: str, member: dict = Depends(current_member)):
    res = await db.waitlist.update_one({"id": item_id, "user_id": member["user_id"], "is_deleted": False},
                                       {"$set": {"is_deleted": True, "deleted_at": datetime.now(timezone.utc)}})
    if res.matched_count != 1:
        raise HTTPException(status_code=404, detail="Richiesta non trovata")
    return Response(status_code=204)


async def match_freed(a: dict) -> int:
    """A slot (a.date, a.start, a.barber) just became free: push every compatible waitlist request at once."""
    try:
        date, start, barber_id = a["date"], a["start"], a["barber_id"]
        if date < today_iso(TZ):
            return 0
        weekday = parse_date(date).weekday()
        q = {"is_deleted": False, "$or": [{"dates": date}, {"weekdays": weekday}],
             "time_from": {"$lte": start}, "time_to": {"$gt": start},
             "barber_id": {"$in": [None, barber_id]}, "user_id": {"$ne": a.get("client_user_id")}}
        sent = 0
        services: dict[str, dict | None] = {}
        async for r in db.waitlist.find(q, {"_id": 0}):
            sid = r.get("service_id") or a["service_id"]
            if sid not in services:
                services[sid] = await db.services.find_one({"id": sid}, {"_id": 0})
            service = services[sid]
            if not service:
                continue
            _, slots = await compute_slots(barber_id, service, date)
            if start not in slots:
                continue
            tag = f"{date}|{start}|{barber_id}"
            claimed = await db.waitlist.update_one({"id": r["id"], "notified": {"$ne": tag}}, {"$push": {"notified": tag}})
            if claimed.modified_count != 1:
                continue
            u = await db.users.find_one({"user_id": r["user_id"], "blocked": {"$ne": True}}, {"_id": 0, "first_name": 1, "last_name": 1})
            if not u:
                continue
            values = appt_vars({**a, "service_name": service["name"],
                                "client_name": f"{u.get('first_name', '')} {u.get('last_name', '')}".strip()})
            url = f"/prenota/{sid}?data={date}&barbiere={barber_id}&ora={start}"
            await notify("waitlist_client", [r["user_id"]], values, url, idem=f"wl-{r['id']}-{tag}")
            sent += 1
        return sent
    except Exception:
        logger.exception("waitlist match failed")
        return 0
