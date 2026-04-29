from fastapi import FastAPI, APIRouter, HTTPException
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional
import uuid
from datetime import datetime, timezone

from emergentintegrations.llm.chat import LlmChat, UserMessage


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

EMERGENT_LLM_KEY = os.environ.get('EMERGENT_LLM_KEY')
FREE_LIMIT = int(os.environ.get('FREE_LIMIT', '5'))

app = FastAPI()
api_router = APIRouter(prefix="/api")


# ===== Models =====
class GenerateRequest(BaseModel):
    device_id: str
    ad_type: str
    style: str
    title: str
    details: str


class GeneratedDescription(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    device_id: str
    ad_type: str
    style: str
    title: str
    details: str
    text: str
    created_at: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


class UsageResponse(BaseModel):
    device_id: str
    count: int
    free_limit: int
    is_premium: bool
    remaining: int


class GenerateResponse(BaseModel):
    text: str
    item: GeneratedDescription
    usage: UsageResponse


class UnlockResponse(BaseModel):
    success: bool
    is_premium: bool


# ===== Helpers =====
async def get_or_create_user(device_id: str) -> dict:
    user = await db.opisai_users.find_one({"device_id": device_id}, {"_id": 0})
    if not user:
        user = {
            "device_id": device_id,
            "count": 0,
            "is_premium": False,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        await db.opisai_users.insert_one(dict(user))
    return user


def build_prompt(ad_type: str, style: str, title: str, details: str) -> str:
    user_input = f"Naziv: {title}\nDetalji: {details}".strip()
    return (
        "Napiši kvalitetan, uvjerljiv i profesionalan opis na hrvatskom jeziku.\n\n"
        f"Vrsta oglasa: {ad_type}\n"
        f"Stil: {style}\n"
        f"Podaci korisnika: {user_input}\n\n"
        "Ako je vrsta oglasa 'Apartman', 'Booking.com opis' ili 'Airbnb opis', naglasi lokaciju, "
        "udobnost, sadržaje, blizinu plaže/centra/prirode, pogodnosti za goste i razlog zašto bi gost rezervirao.\n\n"
        "Ako je vrsta oglasa 'Auto oglas', naglasi marku, model, godinu, kilometražu, stanje, opremu, "
        "servisnu povijest, potrošnju i razlog zašto je auto dobra kupnja.\n\n"
        "Ako je vrsta oglasa 'Proizvod za prodaju', naglasi stanje, prednosti, cijenu, kvalitetu i razlog "
        "zašto se isplati kupiti.\n\n"
        "Opis mora biti spreman za objavu na Facebook Marketplace, Njuškalo, Booking.com, Airbnb ili auto oglasniku.\n"
        "Dodaj naslov oglasa i glavni opis.\n"
        "Ne izmišljaj podatke koje korisnik nije naveo.\n"
        "Ako neki važan podatak nedostaje, napiši opis bez tog podatka."
    )


async def call_llm(prompt: str, session_id: str) -> str:
    if not EMERGENT_LLM_KEY:
        raise HTTPException(status_code=500, detail="LLM ključ nije konfiguriran.")
    chat = LlmChat(
        api_key=EMERGENT_LLM_KEY,
        session_id=session_id,
        system_message=(
            "Ti si stručni copywriter za hrvatska tržišta. Pišeš oglase isključivo na hrvatskom jeziku. "
            "Odgovaraš jasno strukturirano: prvo NASLOV oglasa, zatim novi red, pa OPIS. "
            "Ne izmišljaj činjenice koje nisu u podacima korisnika."
        ),
    ).with_model("openai", "gpt-4o")
    response = await chat.send_message(UserMessage(text=prompt))
    return response.strip() if isinstance(response, str) else str(response)


# ===== Routes =====
@api_router.get("/")
async def root():
    return {"message": "OpisAI API"}


@api_router.get("/usage/{device_id}", response_model=UsageResponse)
async def get_usage(device_id: str):
    user = await get_or_create_user(device_id)
    count = int(user.get("count", 0))
    is_premium = bool(user.get("is_premium", False))
    remaining = -1 if is_premium else max(0, FREE_LIMIT - count)
    return UsageResponse(
        device_id=device_id,
        count=count,
        free_limit=FREE_LIMIT,
        is_premium=is_premium,
        remaining=remaining,
    )


@api_router.post("/generate", response_model=GenerateResponse)
async def generate(req: GenerateRequest):
    if not req.device_id or not req.ad_type or not req.style:
        raise HTTPException(status_code=400, detail="Nedostaju obavezna polja.")
    if not (req.title.strip() or req.details.strip()):
        raise HTTPException(status_code=400, detail="Unesite naziv ili detalje.")

    user = await get_or_create_user(req.device_id)
    is_premium = bool(user.get("is_premium", False))
    count = int(user.get("count", 0))

    if not is_premium and count >= FREE_LIMIT:
        raise HTTPException(status_code=402, detail="Iskoristili ste 5 besplatnih generiranja. Otključajte premium.")

    prompt = build_prompt(req.ad_type, req.style, req.title, req.details)
    try:
        text = await call_llm(prompt, session_id=f"opisai-{req.device_id}-{uuid.uuid4()}")
    except HTTPException:
        raise
    except Exception as e:
        logger.exception("LLM error")
        raise HTTPException(status_code=502, detail=f"AI servis nije dostupan: {e}")

    item = GeneratedDescription(
        device_id=req.device_id,
        ad_type=req.ad_type,
        style=req.style,
        title=req.title,
        details=req.details,
        text=text,
    )
    await db.opisai_history.insert_one(item.dict())

    new_count = count + 1
    await db.opisai_users.update_one(
        {"device_id": req.device_id},
        {"$set": {"count": new_count}},
    )

    # Trim history to last 5 per device
    cursor = db.opisai_history.find({"device_id": req.device_id}, {"_id": 0}).sort("created_at", -1)
    all_items = await cursor.to_list(1000)
    if len(all_items) > 5:
        ids_to_keep = [it["id"] for it in all_items[:5]]
        await db.opisai_history.delete_many({
            "device_id": req.device_id,
            "id": {"$nin": ids_to_keep},
        })

    usage = UsageResponse(
        device_id=req.device_id,
        count=new_count,
        free_limit=FREE_LIMIT,
        is_premium=is_premium,
        remaining=-1 if is_premium else max(0, FREE_LIMIT - new_count),
    )
    return GenerateResponse(text=text, item=item, usage=usage)


@api_router.get("/history/{device_id}", response_model=List[GeneratedDescription])
async def get_history(device_id: str):
    cursor = db.opisai_history.find({"device_id": device_id}, {"_id": 0}).sort("created_at", -1).limit(5)
    items = await cursor.to_list(5)
    return [GeneratedDescription(**it) for it in items]


@api_router.post("/unlock-premium/{device_id}", response_model=UnlockResponse)
async def unlock_premium(device_id: str):
    # MOCKED: real Stripe/PayPal integration to be added later
    await get_or_create_user(device_id)
    await db.opisai_users.update_one(
        {"device_id": device_id},
        {"$set": {"is_premium": True}},
    )
    return UnlockResponse(success=True, is_premium=True)


app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
