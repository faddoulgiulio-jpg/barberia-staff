"""Shop photos (rotating banner) and logo. Public read, staff-only upload/delete."""

import uuid
from datetime import datetime, timezone

import requests
from fastapi import APIRouter, Depends, File, HTTPException, Query, Response, UploadFile
from starlette.concurrency import run_in_threadpool

from lib.authz import require_staff
from lib.db import db
from models.shop import MediaItem
from routers.shop import media_item
from storage import APP_NAME, get_object, put_object

router = APIRouter()
MAX_BYTES = 8 * 1024 * 1024
MIME_TYPES = {"jpg": "image/jpeg", "jpeg": "image/jpeg", "png": "image/png", "webp": "image/webp"}
EXT_BY_TYPE = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}


def _storage_error(e: requests.HTTPError) -> HTTPException:
    code = e.response.status_code if e.response is not None else 0
    if code in (402, 439):
        return HTTPException(status_code=507, detail="Spazio foto esaurito o credito insufficiente")
    return HTTPException(status_code=502, detail="Archivio foto non disponibile, riprova tra poco")


@router.post("/staff/media", response_model=MediaItem, status_code=201)
async def upload_media(kind: str = Query(pattern="^(photo|logo)$"), file: UploadFile = File(...),
                       member: dict = Depends(require_staff)):
    content_type = (file.content_type or "").lower()
    if content_type not in EXT_BY_TYPE:
        raise HTTPException(status_code=415, detail="Carica un'immagine JPG, PNG o WEBP")
    data = await file.read()
    if len(data) > MAX_BYTES:
        raise HTTPException(status_code=413, detail="Immagine troppo grande (max 8 MB)")
    path = f"{APP_NAME}/media/{kind}/{uuid.uuid4()}.{EXT_BY_TYPE[content_type]}"
    try:
        result = await run_in_threadpool(put_object, path, data, content_type)
    except requests.HTTPError as e:
        raise _storage_error(e)
    except (requests.RequestException, RuntimeError):
        raise HTTPException(status_code=502, detail="Archivio foto non disponibile, riprova tra poco")
    if kind == "logo":
        await db.media.update_many({"kind": "logo", "is_deleted": False}, {"$set": {"is_deleted": True}})
    doc = {"id": str(uuid.uuid4()), "kind": kind, "storage_path": result["path"], "content_type": content_type,
           "size": result.get("size", len(data)), "original_filename": file.filename, "is_deleted": False,
           "uploaded_by": member["user_id"], "created_at": datetime.now(timezone.utc)}
    await db.media.insert_one(dict(doc))
    return media_item(doc)


@router.delete("/staff/media/{media_id}", status_code=204)
async def delete_media(media_id: str, member: dict = Depends(require_staff)):
    res = await db.media.update_one({"id": media_id, "is_deleted": False}, {"$set": {"is_deleted": True}})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Immagine non trovata")
    return Response(status_code=204)


@router.get("/media/{media_id}")
async def get_media(media_id: str):
    doc = await db.media.find_one({"id": media_id, "is_deleted": False}, {"_id": 0})
    if not doc:
        raise HTTPException(status_code=404, detail="Immagine non trovata")
    try:
        data, _ = await run_in_threadpool(get_object, doc["storage_path"])
    except requests.HTTPError as e:
        raise _storage_error(e)
    except (requests.RequestException, RuntimeError):
        raise HTTPException(status_code=502, detail="Archivio foto non disponibile")
    # ids are never reused, so the browser can keep the bytes forever (each read is metered)
    return Response(content=data, media_type=doc["content_type"],
                    headers={"Cache-Control": "public, max-age=31536000, immutable"})
