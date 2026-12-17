"""Ferie, chiusure e pause. Blocked times disappear from client booking and from waitlist alerts;
existing appointments are NOT touched: they are returned as `conflicts` so staff decide what to do."""

import uuid
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Response

from lib.authz import require_staff
from lib.dates import today_iso
from lib.db import db
from models.shop import Closure, ClosureIn
from routers.shop import TZ, load_barber, to_appt, to_min


router = APIRouter()


async def _conflicts(c: dict) -> list:
    q: dict = {"status": "confermato", "date": {"$gte": max(c["date_from"], today_iso(TZ)), "$lte": c["date_to"]}}
    if c.get("barber_id"):
        q["barber_id"] = c["barber_id"]
    docs = await db.appointments.find(q, {"_id": 0}).sort([("date", 1), ("start", 1)]).to_list(300)
    if c.get("start"):
        s, e = to_min(c["start"]), to_min(c["end"])
        docs = [d for d in docs if to_min(d["start"]) < e and to_min(d["end"]) > s]
    return [to_appt(d) for d in docs]


async def _out(c: dict) -> Closure:
    return Closure(**c, conflicts=await _conflicts(c))


@router.get("/staff/closures", response_model=list[Closure])
async def list_closures(member: dict = Depends(require_staff)):
    docs = await db.closures.find({"is_deleted": False, "date_to": {"$gte": today_iso(TZ)}}, {"_id": 0}) \
        .sort([("date_from", 1), ("start", 1)]).to_list(200)
    return [await _out(d) for d in docs]


@router.post("/staff/closures", response_model=Closure, status_code=201)
async def add_closure(body: ClosureIn, member: dict = Depends(require_staff)):
    if body.date_to < today_iso(TZ):
        raise HTTPException(status_code=422, detail="Il periodo è già passato")
    name = (await load_barber(body.barber_id))["name"] if body.barber_id else None
    doc = {"id": str(uuid.uuid4()), **body.model_dump(), "reason": body.reason.strip(), "barber_name": name,
           "is_deleted": False, "created_by": member["user_id"], "created_at": datetime.now(timezone.utc)}
    await db.closures.insert_one(dict(doc))
    return await _out(doc)


@router.delete("/staff/closures/{closure_id}", status_code=204)
async def delete_closure(closure_id: str, member: dict = Depends(require_staff)):
    res = await db.closures.update_one({"id": closure_id, "is_deleted": False},
                                       {"$set": {"is_deleted": True, "deleted_at": datetime.now(timezone.utc)}})
    if res.matched_count != 1:
        raise HTTPException(status_code=404, detail="Blocco non trovato")
    return Response(status_code=204)
