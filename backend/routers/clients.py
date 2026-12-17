"""Clients (staff view), block/delete, loyalty adjustments, in-app messages, self account deletion."""

import os
import uuid
from datetime import datetime, timezone

import requests
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Response
from starlette.concurrency import run_in_threadpool

from lib.authz import IN_ENV, current_member, require_staff
from lib.dates import today_iso
from lib.db import db
from lib.notify import notify
from models.shop import BlockIn, ClientRow, Message, MessageIn, StampAdjustIn
from routers.shop import TZ, now_hhmm, stamp_balances, utc

router = APIRouter()


def _delete_clerk_user(user_id: str) -> None:
    r = requests.delete(
        f"https://api.clerk.com/v1/users/{user_id}", timeout=10,
        headers={"Authorization": f"Bearer {os.environ['CLERK_SECRET_KEY']}", "User-Agent": "emergent-app"},
    )
    if r.status_code not in (200, 404):
        r.raise_for_status()


async def delete_account(user: dict) -> None:
    """Cancel future bookings, anonymise the history, remove the profile and the Clerk login."""
    uid = user["user_id"]
    today, now = today_iso(TZ), now_hhmm()
    await db.appointments.update_many(
        {"client_user_id": uid, "status": "confermato",
         "$or": [{"date": {"$gt": today}}, {"date": today, "start": {"$gt": now}}]},
        {"$set": {"status": "cancellato"}})
    await db.appointments.update_many(
        {"client_user_id": uid},
        {"$set": {"client_user_id": None, "client_name": "Cliente eliminato", "client_phone": "", "client_email": ""}})
    await db.messages.delete_many({"to_user_id": uid})
    await db.users.delete_one({"user_id": uid})
    try:
        await run_in_threadpool(_delete_clerk_user, uid)
    except requests.RequestException:
        raise HTTPException(status_code=502, detail="Account rimosso dall'app, ma l'accesso non è stato eliminato. Riprova.")


def client_row(u: dict, bal: dict) -> ClientRow:
    b = bal.get(u["user_id"], {"stamps": 0, "visits": 0})
    return ClientRow(user_id=u["user_id"], email=u.get("email", ""), first_name=u.get("first_name", ""),
                     last_name=u.get("last_name", ""), phone=u.get("phone", ""), blocked=bool(u.get("blocked")),
                     stamps=b["stamps"], visits=b["visits"])


async def load_client(user_id: str) -> dict:
    u = await db.users.find_one({"user_id": user_id, "role": "cliente", **IN_ENV}, {"_id": 0})
    if not u:
        raise HTTPException(status_code=404, detail="Cliente non trovato")
    return u


# ---------- self ----------
@router.delete("/me", status_code=204)
async def delete_me(member: dict = Depends(current_member)):
    if member["role"] == "staff" and await db.users.count_documents({"role": "staff", **IN_ENV}) <= 1:
        raise HTTPException(status_code=400, detail="Sei l'unico account staff: non puoi eliminarlo")
    await delete_account(member)
    return Response(status_code=204)


@router.get("/messages", response_model=list[Message])
async def my_messages(member: dict = Depends(current_member)):
    docs = await db.messages.find({"to_user_id": {"$in": [member["user_id"], None]}}, {"_id": 0}) \
        .sort("created_at", -1).to_list(100)
    return [Message(**{**d, "created_at": utc(d["created_at"])}) for d in docs]


@router.post("/messages/read", status_code=204)
async def mark_read(member: dict = Depends(current_member)):
    await db.users.update_one({"user_id": member["user_id"]}, {"$set": {"messages_seen_at": datetime.now(timezone.utc)}})
    return Response(status_code=204)


# ---------- staff ----------
@router.get("/staff/clients", response_model=list[ClientRow])
async def list_clients(member: dict = Depends(require_staff)):
    users = await db.users.find({"role": "cliente", **IN_ENV}, {"_id": 0}).sort([("last_name", 1), ("first_name", 1)]).to_list(5000)
    bal = await stamp_balances([u["user_id"] for u in users])
    return [client_row(u, bal) for u in users]


@router.patch("/staff/clients/{user_id}/block", response_model=ClientRow)
async def block_client(user_id: str, body: BlockIn, member: dict = Depends(require_staff)):
    u = await load_client(user_id)
    await db.users.update_one({"user_id": user_id}, {"$set": {"blocked": body.blocked}})
    email = (u.get("email") or "").lower()
    if email:
        if body.blocked:
            await db.blocked_emails.update_one({"email": email}, {"$set": {"email": email}}, upsert=True)
        else:
            await db.blocked_emails.delete_one({"email": email})
    return client_row({**u, "blocked": body.blocked}, await stamp_balances([user_id]))


@router.post("/staff/clients/{user_id}/stamps", response_model=ClientRow)
async def adjust_stamps(user_id: str, body: StampAdjustIn, member: dict = Depends(require_staff)):
    u = await load_client(user_id)
    current = (await stamp_balances([user_id])).get(user_id, {"stamps": 0})["stamps"]
    delta = max(body.delta, -current)  # never below zero
    await db.users.update_one({"user_id": user_id}, {"$inc": {"stamp_adjust": delta}})
    return client_row(u, await stamp_balances([user_id]))


@router.delete("/staff/clients/{user_id}", status_code=204)
async def remove_client(user_id: str, member: dict = Depends(require_staff)):
    await delete_account(await load_client(user_id))
    return Response(status_code=204)


@router.get("/staff/messages", response_model=list[Message])
async def sent_messages(member: dict = Depends(require_staff)):
    docs = await db.messages.find({}, {"_id": 0}).sort("created_at", -1).to_list(200)
    return [Message(**{**d, "created_at": utc(d["created_at"])}) for d in docs]


@router.post("/staff/messages", response_model=Message, status_code=201)
async def send_message(body: MessageIn, background: BackgroundTasks, member: dict = Depends(require_staff)):
    to_name = "Tutti i clienti"
    if body.to_user_id:
        u = await load_client(body.to_user_id)
        to_name = f"{u.get('first_name', '')} {u.get('last_name', '')}".strip() or u.get("email", "")
    doc = {"id": str(uuid.uuid4()), "to_user_id": body.to_user_id, "to_name": to_name,
           "title": body.title.strip(), "body": body.body.strip(),
           "sent_by": member["user_id"], "created_at": datetime.now(timezone.utc)}
    await db.messages.insert_one(dict(doc))
    background.add_task(_push_message, doc)
    return Message(**doc)


async def _push_message(doc: dict) -> None:
    """The client's bell (unread badge) updates from the messages list; this adds the phone/browser push."""
    if doc["to_user_id"]:
        ids = [doc["to_user_id"]]
    else:
        ids = [u["user_id"] async for u in db.users.find({"role": "cliente", "blocked": {"$ne": True}, **IN_ENV}, {"user_id": 1})]
    text = doc["body"] if len(doc["body"]) <= 160 else doc["body"][:157] + "..."
    await notify("message_client", ids, {"titolo": doc["title"], "testo": text}, "/messaggi", idem=f"msg-{doc['id']}")


@router.delete("/staff/messages/{message_id}", status_code=204)
async def delete_message(message_id: str, member: dict = Depends(require_staff)):
    if (await db.messages.delete_one({"id": message_id})).deleted_count == 0:
        raise HTTPException(status_code=404, detail="Messaggio non trovato")
    return Response(status_code=204)
