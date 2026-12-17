"""Roles for the barbershop: `staff` (agenda + settings) and `cliente` (books for themselves).
Role lives on the users doc; read from the DB every request, never from the token."""

import os
from datetime import datetime, timezone

import requests
from fastapi import Depends, HTTPException
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError
from starlette.concurrency import run_in_threadpool

from clerk_auth import require_user
from lib.db import db

# Highest first.
ROLES = ["staff", "cliente"]
DEFAULT_ROLE = "cliente"
RETIRED_ROLES: dict[str, str] = {}
RANK = {r: len(ROLES) - i for i, r in enumerate(ROLES)}

ENV = "live" if os.environ.get("CLERK_PUBLISHABLE_KEY", "").startswith("pk_live_") else "preview"
IN_ENV = {"env": {"$in": [ENV, None]}}


def effective_role(role) -> str:
    role = RETIRED_ROLES.get(role, role)
    return role if role in ROLES else DEFAULT_ROLE


def _clerk_identity(user_id: str) -> tuple[str, bool]:
    """(primary email, is a verified ADMIN_EMAIL) — one Clerk lookup on first sign-in."""
    admins = {e.strip().lower() for e in os.environ.get("ADMIN_EMAIL", "").split(",") if e.strip()}
    r = requests.get(
        f"https://api.clerk.com/v1/users/{user_id}", timeout=10,
        headers={"Authorization": f"Bearer {os.environ['CLERK_SECRET_KEY']}", "User-Agent": "emergent-app"},
    )
    r.raise_for_status()
    data = r.json()
    emails = data.get("email_addresses", [])
    primary_id = data.get("primary_email_address_id")
    primary = next((e["email_address"] for e in emails if e["id"] == primary_id), emails[0]["email_address"] if emails else "")
    is_admin = any(
        e["email_address"].lower() in admins and (e.get("verification") or {}).get("status") == "verified"
        for e in emails
    )
    return primary, is_admin


async def current_member(user: dict = Depends(require_user)) -> dict:
    uid = user["user_id"]
    member = await db.users.find_one({"user_id": uid}, {"_id": 0})
    if member is None or not member.get("role"):
        email, is_admin = await run_in_threadpool(_clerk_identity, uid)
        role = "staff" if is_admin else DEFAULT_ROLE
        await db.users.update_one({"user_id": uid, "role": {"$in": [None, ""]}}, {"$set": {"role": role, "email": email}})
        try:
            member = await db.users.find_one_and_update(
                {"user_id": uid},
                {"$setOnInsert": {"user_id": uid, "role": role, "email": email,
                                  "first_name": "", "last_name": "", "phone": "",
                                  "created_at": datetime.now(timezone.utc)}},
                upsert=True, projection={"_id": 0}, return_document=ReturnDocument.AFTER,
            )
        except DuplicateKeyError:
            member = await db.users.find_one({"user_id": uid}, {"_id": 0})
        # A blocked client who deleted the account and signed up again stays blocked.
        if email and await db.blocked_emails.find_one({"email": email.lower()}):
            await db.users.update_one({"user_id": uid}, {"$set": {"blocked": True}})
            member = {**member, "blocked": True}
    if member.get("env") != ENV:
        await db.users.update_one({"user_id": uid}, {"$set": {"env": ENV}})
    return {**member, "env": ENV, "role": effective_role(member["role"])}


def require_role(*roles: str):
    async def check(member: dict = Depends(current_member)) -> dict:
        if member["role"] not in roles:
            raise HTTPException(status_code=403, detail="Non autorizzato")
        return member
    return check


require_staff = require_role("staff")
