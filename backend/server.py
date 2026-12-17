import asyncio
from contextlib import asynccontextmanager, suppress
from fastapi import FastAPI, APIRouter
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
import os
import logging
from pathlib import Path


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
from lib.db import client, db, ensure_indexes
from clerk_auth import clerk_router
from routers.shop import router as shop_router, ensure_defaults
from routers.clients import router as clients_router
from routers.media import router as media_router
from routers.notify import router as notify_router
from routers.waitlist import router as waitlist_router
from routers.closures import router as closures_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.index_task = asyncio.create_task(ensure_indexes())  # background: a big index build must not block boot
    await ensure_defaults()
    yield
    app.state.index_task.cancel()
    with suppress(asyncio.CancelledError):
        await app.state.index_task
    client.close()


app = FastAPI(lifespan=lifespan)

api_router = APIRouter(prefix="/api")


@api_router.get("/")
async def root():
    return {"message": "L'officina del barbiere API"}


api_router.include_router(shop_router)
api_router.include_router(clients_router)
api_router.include_router(media_router)
api_router.include_router(notify_router)
api_router.include_router(waitlist_router)
api_router.include_router(closures_router)

app.include_router(clerk_router)  # /api/clerk/config and /api/__clerk/*
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Include the router in the main app — keep this last
app.include_router(api_router)
