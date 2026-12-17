import hmac
import os
from datetime import datetime, timezone

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, Response

from lib.authz import current_member, require_staff
from lib.db import db
from lib.notify import run_reminders
from models.shop import PushKey, PushSubIn, PushUnsubIn, StaffNotice, StaffNotices
from routers.shop import utc

router = APIRouter()


@router.get("/push/public-key", response_model=PushKey)
async def public_key():
    return PushKey(public_key=os.environ.get("VAPID_PUBLIC_KEY", ""))


@router.post("/push/subscribe", status_code=204)
async def subscribe(body: PushSubIn, member: dict = Depends(current_member)):
    await db.push_subs.update_one(
        {"endpoint": body.endpoint},
        {"$set": {"endpoint": body.endpoint, "keys": body.keys.model_dump(), "user_id": member["user_id"],
                  "updated_at": datetime.now(timezone.utc)}}, upsert=True)
    return Response(status_code=204)


@router.post("/push/unsubscribe", status_code=204)
async def unsubscribe(body: PushUnsubIn, member: dict = Depends(current_member)):
    await db.push_subs.delete_one({"endpoint": body.endpoint, "user_id": member["user_id"]})
    return Response(status_code=204)


@router.get("/staff/notifications", response_model=StaffNotices)
async def notifications(member: dict = Depends(require_staff)):
    docs = await db.notifications.find({}, {"_id": 0}).sort("created_at", -1).to_list(50)
    seen = utc(member.get("notifications_seen_at")) or datetime(2000, 1, 1, tzinfo=timezone.utc)
    items = [StaffNotice(**{**d, "created_at": utc(d["created_at"])}) for d in docs]
    return StaffNotices(unread=sum(1 for n in items if n.created_at > seen), items=items)


@router.post("/staff/notifications/read", status_code=204)
async def notifications_read(member: dict = Depends(require_staff)):
    await db.users.update_one({"user_id": member["user_id"]}, {"$set": {"notifications_seen_at": datetime.now(timezone.utc)}})
    return Response(status_code=204)


@router.post("/cron/reminders")
async def cron_reminders(request: Request, background: BackgroundTasks):
    # Cron endpoints must ack 2xx immediately; enqueue/background the actual work.
    secret = os.environ.get("WEBHOOK_CRON_SECRET", "")
    auth = request.headers.get("authorization", "")
    token = auth[7:] if auth.lower().startswith("bearer ") else ""
    if not secret or not token or not hmac.compare_digest(token, secret):
        raise HTTPException(status_code=401, detail="unauthorized")
    run_id = request.headers.get("x-webhook-id") or ""
    if run_id:
        res = await db.cron_runs.update_one({"run_id": run_id}, {"$setOnInsert": {"run_id": run_id, "at": datetime.now(timezone.utc)}}, upsert=True)
        if res.upserted_id is None:
            return {"status": "duplicate"}
    base = f"https://{(request.headers.get('x-forwarded-host') or request.url.hostname or '').split(',')[0].strip()}"
    background.add_task(run_reminders, base)
    return {"status": "accepted"}
