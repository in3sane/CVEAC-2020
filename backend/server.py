from fastapi import FastAPI, APIRouter, HTTPException, Request, Response, Depends
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional
import uuid
from datetime import datetime, timezone, timedelta
import httpx

from emergentintegrations.llm.chat import LlmChat, UserMessage
from emergentintegrations.payments.stripe.checkout import (
    StripeCheckout,
    CheckoutSessionRequest,
    CheckoutSessionResponse,
    CheckoutStatusResponse,
)


ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

EMERGENT_LLM_KEY = os.environ.get('EMERGENT_LLM_KEY')
FREE_LIMIT = int(os.environ.get('FREE_LIMIT', '5'))
STRIPE_API_KEY = os.environ.get('STRIPE_API_KEY')
PAYPAL_CLIENT_ID = os.environ.get('PAYPAL_CLIENT_ID')
PAYPAL_CLIENT_SECRET = os.environ.get('PAYPAL_CLIENT_SECRET')
PAYPAL_API_BASE = os.environ.get('PAYPAL_API_BASE', 'https://api-m.sandbox.paypal.com')

# Fixed packages — never accept amounts from frontend
PREMIUM_PACKAGE = {"id": "premium_unlock", "amount": float(os.environ.get('PREMIUM_PRICE', '4.99')), "currency": "eur", "label": "StayBoost AI Premium"}

app = FastAPI()
api_router = APIRouter(prefix="/api")


# ===== Models =====
class GenerateRequest(BaseModel):
    device_id: str
    ad_type: str
    style: str
    title: str
    details: str
    structured: Optional[dict] = None
    language: Optional[str] = "Hrvatski"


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


class User(BaseModel):
    user_id: str
    email: str
    name: str
    picture: Optional[str] = None


class AuthSessionRequest(BaseModel):
    session_id: str
    device_id: Optional[str] = None


class LinkDeviceRequest(BaseModel):
    device_id: str


# ===== Auth Helpers =====
async def get_current_user(request: Request) -> Optional[dict]:
    """Resolve user from session_token cookie or Authorization header."""
    token = request.cookies.get("session_token")
    if not token:
        auth_header = request.headers.get("Authorization", "")
        if auth_header.startswith("Bearer "):
            token = auth_header[7:]
    if not token:
        return None
    sess = await db.user_sessions.find_one({"session_token": token}, {"_id": 0})
    if not sess:
        return None
    expires_at = sess.get("expires_at")
    if isinstance(expires_at, str):
        try:
            expires_at = datetime.fromisoformat(expires_at)
        except ValueError:
            return None
    if expires_at and expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if expires_at and expires_at < datetime.now(timezone.utc):
        return None
    user = await db.users.find_one({"user_id": sess["user_id"]}, {"_id": 0})
    return user


async def require_user(request: Request) -> dict:
    user = await get_current_user(request)
    if not user:
        raise HTTPException(status_code=401, detail="Niste prijavljeni.")
    return user


async def resolve_identity(request: Request, fallback_device_id: Optional[str]) -> str:
    """Returns user_id if authenticated, else fallback_device_id."""
    user = await get_current_user(request)
    if user:
        return user["user_id"]
    if not fallback_device_id:
        raise HTTPException(status_code=400, detail="Nedostaje identifikator.")
    return fallback_device_id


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


def build_prompt(ad_type: str, style: str, title: str, details: str, structured: Optional[dict] = None, language: str = "Hrvatski") -> str:
    parts = []
    if title.strip():
        parts.append(f"Naziv: {title.strip()}")
    if details.strip():
        parts.append(f"Detalji: {details.strip()}")
    if structured:
        s_lines = []
        if structured.get("rooms"):
            s_lines.append(f"Broj soba: {structured['rooms']}")
        if structured.get("bathrooms"):
            s_lines.append(f"Broj kupaonica: {structured['bathrooms']}")
        if structured.get("guests"):
            s_lines.append(f"Kapacitet gostiju: {structured['guests']}")
        if structured.get("area"):
            s_lines.append(f"Površina: {structured['area']} m²")
        if structured.get("amenities"):
            s_lines.append(f"Sadržaji: {', '.join(structured['amenities'])}")
        if structured.get("brand"):
            s_lines.append(f"Marka: {structured['brand']}")
        if structured.get("model"):
            s_lines.append(f"Model: {structured['model']}")
        if structured.get("year"):
            s_lines.append(f"Godina: {structured['year']}")
        if structured.get("km"):
            s_lines.append(f"Kilometraža: {structured['km']} km")
        if structured.get("fuel"):
            s_lines.append(f"Gorivo: {structured['fuel']}")
        if structured.get("price"):
            s_lines.append(f"Cijena: {structured['price']}")
        if s_lines:
            parts.append("Strukturirani podaci:\n" + "\n".join(s_lines))
    user_input = "\n".join(parts) if parts else "(nema unosa)"

    lang_instruction = {
        "Hrvatski": "Piši isključivo na HRVATSKOM jeziku, s ispravnim kvakama (č, ć, š, đ, ž). Bez miješanja engleskog.",
        "Engleski": "Write EXCLUSIVELY in ENGLISH. Perfect grammar, professional tone.",
        "Njemački": "Schreibe AUSSCHLIESSLICH auf DEUTSCH. Perfekte Grammatik, professioneller Ton.",
        "Talijanski": "Scrivi ESCLUSIVAMENTE in ITALIANO. Grammatica perfetta, tono professionale.",
        "Slovenski": "Piši IZKLJUČNO v SLOVENSKEM jeziku. Pravilna slovnica, profesionalen ton.",
        "Francuski": "Écris EXCLUSIVEMENT en FRANÇAIS. Grammaire parfaite, ton professionnel.",
        "Španjolski": "Escribe EXCLUSIVAMENTE en ESPAÑOL. Gramática perfecta, tono profesional.",
    }.get(language, "Piši isključivo na HRVATSKOM jeziku.")

    return (
        f"Napiši kvalitetan, uvjerljiv i profesionalan opis oglasa.\n\n"
        f"Vrsta oglasa: {ad_type}\n"
        f"Stil: {style}\n"
        f"Jezik: {language}\n"
        f"Podaci korisnika:\n{user_input}\n\n"
        "Ako je vrsta oglasa 'Apartman', 'Booking.com opis', 'Airbnb opis', 'Nekretnina - kuća' ili 'Nekretnina - stan', naglasi lokaciju, "
        "udobnost, sadržaje, blizinu plaže/centra/prirode, pogodnosti za goste i razlog zašto bi gost rezervirao.\n\n"
        "Ako je vrsta oglasa 'Auto oglas', 'Motocikl' ili 'Kombi', naglasi marku, model, godinu, kilometražu, stanje, opremu, "
        "servisnu povijest, potrošnju i razlog zašto je dobra kupnja.\n\n"
        "Ako je vrsta oglasa 'Proizvod za prodaju', 'Njuškalo oglas', 'Facebook Marketplace' ili 'eBay oglas', naglasi stanje, prednosti, cijenu, kvalitetu i razlog "
        "zašto se isplati kupiti.\n\n"
        "Ako je vrsta oglasa 'Usluga', 'Posao / zapošljavanje' ili 'Tečaj / edukacija', naglasi koristi za klijenta/kandidata, iskustvo, reference i jasan poziv na akciju.\n\n"
        "VIZUALNI STIL (OBAVEZNO):\n"
        "- Struktura: prvi red je JAKI naslov oglasa u velikim slovima, zatim prazan red, pa opis u 2-4 sekcije s bullet-ima.\n"
        "- Koristi emoji simbole kao bullete, na primjer: 🏡 🛏️ 🛁 👨‍👩‍👧 📍 🌊 🌳 🅿️ ❄️ 📶 🏊 🍳 🌅 ✨ 🚗 ⛽ 📅 🛣️ 💶 ✅ 🎁 🔑 🔥 (kamin).\n"
        "- 1 emoji po bulletu, smisleno postavljen — bez pretjerivanja.\n"
        "- Završi s kratkim CTA redom.\n\n"
        "PRAVILA PISANJA:\n"
        "- Ne izmišljaj podatke koje korisnik nije naveo. Ako neki važan podatak nedostaje, preskoči ga.\n"
        "- PAŽNJA NA SLJEDEĆE TERMINE (ne miješaj):\n"
        "  • 'kamin' = fireplace (grijalica na drva u dnevnoj sobi), emoji 🔥 ili 🪵\n"
        "  • 'kamen' = stone (građevni materijal), NIKAD ne zamijeni s 'kamin'\n"
        "  • 'kamenica' = oyster ili kamena zdjela, NIKAD ne zamijeni s 'kamin'\n"
        "- Piši ispravno: česta greška — NE piši 'kamen' kad misliš 'kamin' (fireplace).\n"
        "- Opis mora biti spreman za objavu na Facebook Marketplace, Njuškalo, Booking.com, Airbnb, Index oglasi ili auto oglasniku.\n"
        f"- {lang_instruction}"
    )


async def call_llm(prompt: str, session_id: str) -> str:
    if not EMERGENT_LLM_KEY:
        raise HTTPException(status_code=500, detail="LLM ključ nije konfiguriran.")
    chat = LlmChat(
        api_key=EMERGENT_LLM_KEY,
        session_id=session_id,
        system_message=(
            "Ti si stručni copywriter za oglase. Pišeš na jeziku koji korisnik odabere. "
            "Odgovaraš jasno strukturirano: prvo NASLOV oglasa, zatim novi red, pa OPIS. "
            "Ne izmišljaj činjenice koje nisu u podacima korisnika. "
            "NIKAD ne miješaj slične riječi: 'kamin' (fireplace 🔥) nikad ne piši kao 'kamen' (stone) ili 'kamenica' (oyster)."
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

    prompt = build_prompt(req.ad_type, req.style, req.title, req.details, req.structured, req.language or "Hrvatski")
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
async def unlock_premium(device_id: str, request: Request):
    """Auth-gated. Real payments use /api/payments/stripe or /api/payments/paypal."""
    user = await require_user(request)
    if user["user_id"] != device_id:
        raise HTTPException(status_code=403, detail="Možete aktivirati samo vlastiti račun.")
    await get_or_create_user(device_id)
    await db.opisai_users.update_one(
        {"device_id": device_id},
        {"$set": {"is_premium": True}},
    )
    return UnlockResponse(success=True, is_premium=True)


@api_router.post("/auth/session")
async def auth_session(req: AuthSessionRequest, response: Response):
    """Exchange Emergent session_id for our session_token + user record."""
    if not req.session_id:
        raise HTTPException(status_code=400, detail="Nedostaje session_id.")
    try:
        async with httpx.AsyncClient(timeout=15.0) as cli:
            r = await cli.get(
                "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data",
                headers={"X-Session-ID": req.session_id},
            )
        if r.status_code != 200:
            raise HTTPException(status_code=401, detail="Neispravan session_id.")
        data = r.json()
    except HTTPException:
        raise
    except Exception as e:
        logger.exception("auth/session emergent call failed")
        raise HTTPException(status_code=502, detail=f"Auth servis nije dostupan: {e}")

    email = data.get("email")
    name = data.get("name") or email or "Korisnik"
    picture = data.get("picture")
    session_token = data.get("session_token")
    if not email or not session_token:
        raise HTTPException(status_code=502, detail="Auth podaci nepotpuni.")

    existing = await db.users.find_one({"email": email}, {"_id": 0})
    if existing:
        user_id = existing["user_id"]
        await db.users.update_one(
            {"user_id": user_id},
            {"$set": {"name": name, "picture": picture}},
        )
    else:
        user_id = f"user_{uuid.uuid4().hex[:12]}"
        await db.users.insert_one({
            "user_id": user_id,
            "email": email,
            "name": name,
            "picture": picture,
            "created_at": datetime.now(timezone.utc).isoformat(),
        })

    expires_at = datetime.now(timezone.utc) + timedelta(days=7)
    await db.user_sessions.insert_one({
        "user_id": user_id,
        "session_token": session_token,
        "expires_at": expires_at,
        "created_at": datetime.now(timezone.utc),
    })

    # Migrate device data if provided
    migrated = False
    if req.device_id:
        await migrate_device_to_user(req.device_id, user_id)
        migrated = True

    response.set_cookie(
        key="session_token",
        value=session_token,
        max_age=7 * 24 * 60 * 60,
        httponly=True,
        secure=True,
        samesite="none",
        path="/",
    )
    return {
        "user": {"user_id": user_id, "email": email, "name": name, "picture": picture},
        "session_token": session_token,
        "migrated": migrated,
    }


async def migrate_device_to_user(device_id: str, user_id: str):
    """Move device_id-based usage and history to user_id (merge if user already has data)."""
    device_user = await db.opisai_users.find_one({"device_id": device_id}, {"_id": 0})
    target = await db.opisai_users.find_one({"device_id": user_id}, {"_id": 0})
    if device_user:
        new_count = int(device_user.get("count", 0)) + (int(target.get("count", 0)) if target else 0)
        is_premium = bool(device_user.get("is_premium", False)) or (bool(target.get("is_premium", False)) if target else False)
        if target:
            await db.opisai_users.update_one(
                {"device_id": user_id},
                {"$set": {"count": new_count, "is_premium": is_premium}},
            )
            await db.opisai_users.delete_one({"device_id": device_id})
        else:
            await db.opisai_users.update_one(
                {"device_id": device_id},
                {"$set": {"device_id": user_id, "count": new_count, "is_premium": is_premium}},
            )
    # move history
    await db.opisai_history.update_many(
        {"device_id": device_id},
        {"$set": {"device_id": user_id}},
    )
    # trim to 5
    cursor = db.opisai_history.find({"device_id": user_id}, {"_id": 0}).sort("created_at", -1)
    items = await cursor.to_list(1000)
    if len(items) > 5:
        keep = [it["id"] for it in items[:5]]
        await db.opisai_history.delete_many({"device_id": user_id, "id": {"$nin": keep}})


@api_router.get("/auth/me")
async def auth_me(request: Request):
    user = await require_user(request)
    return {"user_id": user["user_id"], "email": user["email"], "name": user["name"], "picture": user.get("picture")}


@api_router.post("/auth/logout")
async def auth_logout(request: Request, response: Response):
    token = request.cookies.get("session_token") or (
        request.headers.get("Authorization", "")[7:]
        if request.headers.get("Authorization", "").startswith("Bearer ")
        else None
    )
    if token:
        await db.user_sessions.delete_one({"session_token": token})
    response.delete_cookie("session_token", path="/", samesite="none", secure=True)
    return {"success": True}


@api_router.post("/auth/link-device")
async def link_device(req: LinkDeviceRequest, request: Request):
    user = await require_user(request)
    await migrate_device_to_user(req.device_id, user["user_id"])
    return {"success": True}


@api_router.post("/payments/stripe/checkout")
async def stripe_checkout(payload: dict, request: Request):
    """Create Stripe Checkout session for €2.99 premium unlock. Requires auth."""
    user = await require_user(request)
    origin_url = (payload or {}).get("origin_url")
    if not origin_url:
        raise HTTPException(status_code=400, detail="Nedostaje origin_url.")
    if not STRIPE_API_KEY:
        raise HTTPException(status_code=500, detail="Stripe nije konfiguriran.")

    host_url = str(request.base_url).rstrip("/")
    webhook_url = f"{host_url}/api/webhook/stripe"
    sc = StripeCheckout(api_key=STRIPE_API_KEY, webhook_url=webhook_url)

    success_url = f"{origin_url}/?stripe_session_id={{CHECKOUT_SESSION_ID}}"
    cancel_url = f"{origin_url}/"
    metadata = {
        "user_id": user["user_id"],
        "email": user["email"],
        "package_id": PREMIUM_PACKAGE["id"],
    }
    req = CheckoutSessionRequest(
        amount=float(PREMIUM_PACKAGE["amount"]),
        currency=PREMIUM_PACKAGE["currency"],
        success_url=success_url,
        cancel_url=cancel_url,
        metadata=metadata,
    )
    try:
        session: CheckoutSessionResponse = await sc.create_checkout_session(req)
    except Exception as e:
        logger.exception("stripe checkout create failed")
        raise HTTPException(status_code=502, detail=f"Stripe greška: {e}")

    await db.payment_transactions.insert_one({
        "id": str(uuid.uuid4()),
        "provider": "stripe",
        "session_id": session.session_id,
        "user_id": user["user_id"],
        "email": user["email"],
        "amount": PREMIUM_PACKAGE["amount"],
        "currency": PREMIUM_PACKAGE["currency"],
        "package_id": PREMIUM_PACKAGE["id"],
        "metadata": metadata,
        "status": "initiated",
        "payment_status": "pending",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "processed": False,
    })
    return {"url": session.url, "session_id": session.session_id}


@api_router.get("/payments/stripe/status/{session_id}")
async def stripe_status(session_id: str, request: Request):
    user = await require_user(request)
    if not STRIPE_API_KEY:
        raise HTTPException(status_code=500, detail="Stripe nije konfiguriran.")

    # Ownership check FIRST — works even when Stripe upstream is degraded
    tx = await db.payment_transactions.find_one({"session_id": session_id}, {"_id": 0})
    if tx and tx.get("user_id") != user["user_id"]:
        raise HTTPException(status_code=403, detail="Nije Vaša transakcija.")

    sc = StripeCheckout(api_key=STRIPE_API_KEY, webhook_url="")
    payment_status = None
    status_str = None
    try:
        st: CheckoutStatusResponse = await sc.get_checkout_status(session_id)
        payment_status = st.payment_status
        status_str = st.status
    except Exception as e1:
        # Tolerate upstream propagation latency or pydantic metadata coercion errors.
        # Frontend polls multiple times; return pending so the loop keeps retrying.
        logger.warning(f"stripe status fallback for {session_id}: {e1}")
        if tx:
            return {
                "status": tx.get("status", "pending"),
                "payment_status": tx.get("payment_status", "pending"),
                "is_premium": tx.get("payment_status") == "paid",
            }
        return {"status": "pending", "payment_status": "pending", "is_premium": False}

    update = {"status": status_str, "payment_status": payment_status}
    if payment_status == "paid" and tx and not tx.get("processed"):
        update["processed"] = True
        await db.opisai_users.update_one(
            {"device_id": user["user_id"]},
            {"$set": {"is_premium": True, "device_id": user["user_id"]}},
            upsert=True,
        )
    await db.payment_transactions.update_one({"session_id": session_id}, {"$set": update})
    return {
        "status": status_str,
        "payment_status": payment_status,
        "is_premium": payment_status == "paid",
    }


@api_router.post("/webhook/stripe")
async def stripe_webhook(request: Request):
    if not STRIPE_API_KEY:
        return {"received": True}
    body = await request.body()
    sig = request.headers.get("Stripe-Signature", "")
    sc = StripeCheckout(api_key=STRIPE_API_KEY, webhook_url="")
    try:
        evt = await sc.handle_webhook(body, sig)
    except Exception as e:
        logger.warning(f"stripe webhook error: {e}")
        return {"received": True}
    if evt.payment_status == "paid" and evt.session_id:
        tx = await db.payment_transactions.find_one({"session_id": evt.session_id}, {"_id": 0})
        if tx and not tx.get("processed"):
            await db.payment_transactions.update_one(
                {"session_id": evt.session_id},
                {"$set": {"processed": True, "payment_status": "paid", "status": "complete"}},
            )
            user_id = tx.get("user_id")
            if user_id:
                await db.opisai_users.update_one(
                    {"device_id": user_id},
                    {"$set": {"is_premium": True, "device_id": user_id}},
                    upsert=True,
                )
    return {"received": True}


# ===== PayPal =====
async def paypal_access_token() -> str:
    if not PAYPAL_CLIENT_ID or not PAYPAL_CLIENT_SECRET:
        raise HTTPException(status_code=500, detail="PayPal nije konfiguriran.")
    async with httpx.AsyncClient(timeout=15.0) as cli:
        r = await cli.post(
            f"{PAYPAL_API_BASE}/v1/oauth2/token",
            auth=(PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET),
            data={"grant_type": "client_credentials"},
            headers={"Accept": "application/json"},
        )
    if r.status_code != 200:
        raise HTTPException(status_code=502, detail=f"PayPal auth greška: {r.text}")
    return r.json()["access_token"]


@api_router.post("/payments/paypal/create-order")
async def paypal_create(payload: dict, request: Request):
    user = await require_user(request)
    origin_url = (payload or {}).get("origin_url")
    if not origin_url:
        raise HTTPException(status_code=400, detail="Nedostaje origin_url.")
    token = await paypal_access_token()
    body = {
        "intent": "CAPTURE",
        "purchase_units": [{
            "reference_id": user["user_id"],
            "description": PREMIUM_PACKAGE["label"],
            "amount": {
                "currency_code": PREMIUM_PACKAGE["currency"].upper(),
                "value": f"{float(PREMIUM_PACKAGE['amount']):.2f}",
            },
        }],
        "application_context": {
            "brand_name": "OpisAI",
            "user_action": "PAY_NOW",
            "return_url": f"{origin_url}/",
            "cancel_url": f"{origin_url}/",
        },
    }
    async with httpx.AsyncClient(timeout=15.0) as cli:
        r = await cli.post(
            f"{PAYPAL_API_BASE}/v2/checkout/orders",
            headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
            json=body,
        )
    if r.status_code not in (200, 201):
        raise HTTPException(status_code=502, detail=f"PayPal greška: {r.text}")
    data = r.json()
    order_id = data["id"]
    approve = next((l["href"] for l in data.get("links", []) if l.get("rel") == "approve"), None)
    if not approve:
        raise HTTPException(status_code=502, detail="PayPal approve link nedostaje.")

    await db.payment_transactions.insert_one({
        "id": str(uuid.uuid4()),
        "provider": "paypal",
        "session_id": order_id,
        "user_id": user["user_id"],
        "email": user["email"],
        "amount": PREMIUM_PACKAGE["amount"],
        "currency": PREMIUM_PACKAGE["currency"],
        "package_id": PREMIUM_PACKAGE["id"],
        "metadata": {"user_id": user["user_id"]},
        "status": "initiated",
        "payment_status": "pending",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "processed": False,
    })
    return {"url": approve, "order_id": order_id}


@api_router.post("/payments/paypal/capture/{order_id}")
async def paypal_capture(order_id: str, request: Request):
    user = await require_user(request)
    tx = await db.payment_transactions.find_one({"session_id": order_id, "provider": "paypal"}, {"_id": 0})
    if tx and tx.get("user_id") != user["user_id"]:
        raise HTTPException(status_code=403, detail="Nije Vaša transakcija.")

    token = await paypal_access_token()
    async with httpx.AsyncClient(timeout=15.0) as cli:
        r = await cli.post(
            f"{PAYPAL_API_BASE}/v2/checkout/orders/{order_id}/capture",
            headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
        )
    if r.status_code not in (200, 201):
        # Idempotency: if already captured, status will say so
        if "ORDER_ALREADY_CAPTURED" not in r.text:
            raise HTTPException(status_code=502, detail=f"PayPal capture greška: {r.text}")
    data = r.json() if r.content else {}
    status = data.get("status", "COMPLETED")
    paid = status == "COMPLETED"

    update = {"status": status.lower(), "payment_status": "paid" if paid else "pending"}
    if paid and tx and not tx.get("processed"):
        update["processed"] = True
        await db.opisai_users.update_one(
            {"device_id": user["user_id"]},
            {"$set": {"is_premium": True, "device_id": user["user_id"]}},
            upsert=True,
        )
    await db.payment_transactions.update_one({"session_id": order_id}, {"$set": update})
    return {"status": status, "is_premium": paid}


@api_router.post("/tools/quick-reply")
async def tool_quick_reply(payload: dict, request: Request):
    user = await require_user(request)
    udoc = await db.opisai_users.find_one({"device_id": user["user_id"]}, {"_id": 0}) or {}
    is_premium = bool(udoc.get("is_premium", False))
    count = int(udoc.get("count", 0))
    if not is_premium and count >= FREE_LIMIT:
        raise HTTPException(status_code=402, detail="Iskoristili ste 5 besplatnih generiranja. Otključajte premium.")

    msg_type = payload.get("type", "Dostupnost")
    tone = payload.get("tone", "Profesionalno")
    language = payload.get("language", "Hrvatski")
    guest = payload.get("guest_name", "")
    arrive = payload.get("arrive", "")
    depart = payload.get("depart", "")
    persons = payload.get("persons", "")
    price = payload.get("price", "")
    extra = payload.get("extra", "")

    prompt = (
        f"Generiraj kratki odgovor (3-5 rečenica) gostu na {language} jeziku, ton: {tone}.\n"
        f"Tip poruke: {msg_type}\n"
        f"Ime gosta: {guest or '(nepoznato)'}\n"
        f"Datumi: {arrive or '?'} → {depart or '?'}\n"
        f"Broj osoba: {persons or '?'}\n"
        f"Cijena: {price or '?'}\n"
        f"Dodatne napomene: {extra or '-'}\n\n"
        "Pravila: profesionalan, ljubazan i jasan ton. Bez emojija osim 1 na kraju. "
        f"Piši ISKLJUČIVO na {language} jeziku. Završi pozdravom."
    )
    try:
        text = await call_llm(prompt, session_id=f"reply-{user['user_id']}-{uuid.uuid4()}")
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"AI servis: {e}")
    await db.opisai_users.update_one({"device_id": user["user_id"]}, {"$inc": {"count": 1}}, upsert=True)
    return {"text": text}


@api_router.post("/tools/titles")
async def tool_titles(payload: dict, request: Request):
    user = await require_user(request)
    udoc = await db.opisai_users.find_one({"device_id": user["user_id"]}, {"_id": 0}) or {}
    if not udoc.get("is_premium") and int(udoc.get("count", 0)) >= FREE_LIMIT:
        raise HTTPException(status_code=402, detail="Iskoristili ste 5 besplatnih generiranja.")

    desc = payload.get("description", "")
    language = payload.get("language", "Hrvatski")
    prompt = (
        f"Na osnovu sljedećeg opisa smještaja/oglasa generiraj 5 različitih kratkih naslova na {language} jeziku, "
        f"svaki u zasebnom redu, BEZ numeriranja i bez emojija. Naslovi moraju biti privlačni, prodajno orijentirani i različiti po stilu.\n\n"
        f"Opis: {desc or '(nije naveden, koristi maštu)'}"
    )
    try:
        text = await call_llm(prompt, session_id=f"titles-{user['user_id']}-{uuid.uuid4()}")
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"AI servis: {e}")
    titles = [t.strip("•-* \t").strip() for t in text.split("\n") if t.strip()][:5]
    await db.opisai_users.update_one({"device_id": user["user_id"]}, {"$inc": {"count": 1}}, upsert=True)
    return {"titles": titles}


@api_router.post("/tools/hashtags")
async def tool_hashtags(payload: dict, request: Request):
    user = await require_user(request)
    udoc = await db.opisai_users.find_one({"device_id": user["user_id"]}, {"_id": 0}) or {}
    if not udoc.get("is_premium") and int(udoc.get("count", 0)) >= FREE_LIMIT:
        raise HTTPException(status_code=402, detail="Iskoristili ste 5 besplatnih generiranja.")

    desc = payload.get("description", "")
    language = payload.get("language", "Hrvatski")
    prompt = (
        f"Na osnovu sljedećeg oglasa generiraj:\n"
        f"1. 15-20 Instagram hashtagova (engleski + hrvatski mix, počinju s #, jedan po retku)\n"
        f"2. 8-10 SEO ključnih riječi (zarez-odvojeno, bez #, na {language} jeziku)\n\n"
        f"Format odgovora STRIKTNO:\n"
        f"HASHTAGS:\n"
        f"#tag1\n#tag2\n...\n\n"
        f"KEYWORDS:\nkljucna1, kljucna2, ...\n\n"
        f"Opis: {desc or '(generički apartman/smještaj)'}"
    )
    try:
        text = await call_llm(prompt, session_id=f"hash-{user['user_id']}-{uuid.uuid4()}")
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"AI servis: {e}")
    hashtags: list = []
    keywords = ""
    section = None
    for line in text.split("\n"):
        s = line.strip()
        if s.upper().startswith("HASHTAGS"):
            section = "h"
            continue
        if s.upper().startswith("KEYWORDS"):
            section = "k"
            continue
        if section == "h" and s.startswith("#"):
            hashtags.append(s.split()[0])
        elif section == "k" and s:
            keywords += (" " + s)
    await db.opisai_users.update_one({"device_id": user["user_id"]}, {"$inc": {"count": 1}}, upsert=True)
    return {"hashtags": hashtags[:20], "keywords": keywords.strip()}


@api_router.post("/tools/score")
async def tool_score(payload: dict, request: Request):
    user = await require_user(request)
    text = (payload or {}).get("text", "").strip()
    if not text:
        raise HTTPException(status_code=400, detail="Unesite tekst za analizu.")
    prompt = (
        "Analiziraj sljedeći oglas i vrati STROGO JSON format (bez markdown blokova) sa sljedećim poljima:\n"
        '{"score": <0-100 cijeli broj>, "length_ok": <bool>, "has_keywords": <bool>, '
        '"emotional_tone": <bool>, "has_cta": <bool>, "tips": [<3 kratka konkretna savjeta na hrvatskom>]}\n\n'
        "Score se računa po: dužina opisa (25%), prisutnost ključnih riječi (25%), emocionalni ton (25%), "
        "poziv na akciju / CTA (25%).\n\n"
        f"Oglas:\n{text[:3000]}"
    )
    try:
        raw = await call_llm(prompt, session_id=f"score-{user['user_id']}-{uuid.uuid4()}")
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"AI servis: {e}")
    import json as _json
    cleaned = raw.strip().lstrip("`").rstrip("`")
    if cleaned.lower().startswith("json"):
        cleaned = cleaned[4:].strip()
    start = cleaned.find("{")
    end = cleaned.rfind("}")
    parsed: dict = {"score": 60, "tips": ["AI nije vratio JSON, pokušajte ponovno."]}
    if start != -1 and end != -1:
        try:
            parsed = _json.loads(cleaned[start:end + 1])
        except Exception:
            pass
    return parsed


@api_router.post("/tools/last-minute")
async def tool_last_minute(payload: dict, request: Request):
    user = await require_user(request)
    udoc = await db.opisai_users.find_one({"device_id": user["user_id"]}, {"_id": 0}) or {}
    if not udoc.get("is_premium") and int(udoc.get("count", 0)) >= FREE_LIMIT:
        raise HTTPException(status_code=402, detail="Iskoristili ste 5 besplatnih generiranja.")

    date = payload.get("date", "")
    discount = payload.get("discount", "")
    nights = payload.get("nights", "")
    note = payload.get("note", "")
    language = payload.get("language", "Hrvatski")
    prompt = (
        f"Generiraj kratku, energičnu Last Minute promo objavu na {language} jeziku za smještaj.\n"
        f"Datum: {date}\n"
        f"Popust: {discount}%\n"
        f"Broj noći: {nights}\n"
        f"Posebna napomena: {note or '-'}\n\n"
        "Pravila: Počni s 🔥 emojijem. Maks 3 rečenice. Snažan poziv na akciju. "
        "Stil: hitno, privlačno, prodajno. Bez izmišljanja podataka."
    )
    try:
        text = await call_llm(prompt, session_id=f"lm-{user['user_id']}-{uuid.uuid4()}")
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"AI servis: {e}")
    await db.opisai_users.update_one({"device_id": user["user_id"]}, {"$inc": {"count": 1}}, upsert=True)
    return {"text": text}


@api_router.post("/tools/translate")
async def tool_translate(payload: dict, request: Request):
    user = await require_user(request)
    udoc = await db.opisai_users.find_one({"device_id": user["user_id"]}, {"_id": 0}) or {}
    if not udoc.get("is_premium") and int(udoc.get("count", 0)) >= FREE_LIMIT:
        raise HTTPException(status_code=402, detail="Iskoristili ste 5 besplatnih generiranja.")
    text = (payload or {}).get("text", "").strip()
    if not text:
        raise HTTPException(status_code=400, detail="Nedostaje tekst za prijevod.")
    prompt = (
        "Prevedi sljedeći oglas na 4 jezika: Hrvatski, Engleski, Njemački, Talijanski. "
        "Zadrži emojije, strukturu, ton i sav smisao. "
        "Vrati STRIKTNO ovaj format (bez markdowna):\n\n"
        "==HR==\n<hrvatski tekst>\n==EN==\n<engleski tekst>\n==DE==\n<njemački tekst>\n==IT==\n<talijanski tekst>\n\n"
        f"TEKST:\n{text[:3000]}"
    )
    try:
        raw = await call_llm(prompt, session_id=f"tr-{user['user_id']}-{uuid.uuid4()}")
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"AI servis: {e}")
    out = {"hr": "", "en": "", "de": "", "it": ""}
    cur = ""
    for line in raw.split("\n"):
        s = line.strip()
        if s.upper() in ("==HR==", "==EN==", "==DE==", "==IT=="):
            cur = s.upper().strip("=").lower()
            continue
        if cur in out:
            out[cur] += (line + "\n")
    out = {k: v.strip() for k, v in out.items()}
    await db.opisai_users.update_one({"device_id": user["user_id"]}, {"$inc": {"count": 1}}, upsert=True)
    return out


app.include_router(api_router)

# ---------------------------------------------------------------------------
# OAuth bouncer for native (APK) login flow.
# When the native app launches OAuth, Emergent Auth redirects to:
#   https://<this-host>/login?native=<deeplink>#session_id=<...>
# Since the deployment serves the FastAPI backend at "/" (no Expo web static),
# we serve a tiny HTML page that JS-redirects the browser to the deep link
# (preserving the URL fragment with session_id) so WebBrowser.openAuthSessionAsync
# inside the APK can capture it.
# ---------------------------------------------------------------------------
from fastapi.responses import HTMLResponse, PlainTextResponse


@app.get("/login", response_class=HTMLResponse)
async def login_bouncer():
    return HTMLResponse(
        """<!doctype html>
<html lang="hr">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>StayBoost AI — Prijava</title>
<style>
  body { margin:0; font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;
         background:#0F172A; color:#F8FAFC; min-height:100vh; display:flex;
         align-items:center; justify-content:center; text-align:center; padding:24px; }
  .card { background:#1E293B; border-radius:20px; padding:32px 24px; max-width:380px; width:100%;
          box-shadow:0 20px 50px rgba(0,0,0,0.4); }
  h1 { font-size:22px; margin:0 0 8px; }
  p  { color:#94A3B8; margin:8px 0 0; line-height:1.5; font-size:14px; }
  .spinner { width:36px; height:36px; border:3px solid #334155; border-top-color:#2563EB;
             border-radius:50%; animation:spin 0.9s linear infinite; margin:18px auto; }
  @keyframes spin { to { transform: rotate(360deg); } }
  a.btn { display:inline-block; margin-top:16px; padding:12px 18px; background:#2563EB;
          color:#fff; text-decoration:none; border-radius:12px; font-weight:700; }
</style>
</head>
<body>
  <div class="card">
    <div style="font-size:34px">✨</div>
    <h1>StayBoost AI</h1>
    <p id="msg">Dovršavam prijavu…</p>
    <div class="spinner" id="sp"></div>
    <p id="sub" style="font-size:12px;color:#64748B"></p>
    <a id="open" class="btn" style="display:none">Otvori aplikaciju</a>
  </div>
<script>
(function(){
  try {
    var hash = window.location.hash || "";
    var search = window.location.search || "";
    var sidMatch = hash.match(/session_id=([^&]+)/);
    var sid = sidMatch ? sidMatch[1] : null;

    var qs = new URLSearchParams(search);
    var native = qs.get("native");

    if (native && sid) {
      var sep = native.indexOf("#") >= 0 ? "&" : "#";
      var deepLink = native + sep + "session_id=" + sid;
      // Show open button as fallback in case auto-redirect is blocked
      var btn = document.getElementById("open");
      btn.href = deepLink;
      btn.style.display = "inline-block";
      document.getElementById("msg").textContent = "Otvaranje aplikacije…";
      document.getElementById("sub").textContent = "Ako se aplikacija ne otvori automatski, klikni gumb ispod.";
      // Try multiple navigation methods
      window.location.replace(deepLink);
      setTimeout(function(){ window.location.href = deepLink; }, 200);
    } else if (!native && sid) {
      // Web flow: keep on this page and show success
      document.getElementById("msg").textContent = "Prijava uspješna ✅";
      document.getElementById("sub").textContent = "Možete zatvoriti ovaj prozor.";
      document.getElementById("sp").style.display = "none";
    } else {
      document.getElementById("msg").textContent = "Nedostaje session_id.";
      document.getElementById("sub").textContent = "Pokušaj se ponovno prijaviti iz aplikacije.";
      document.getElementById("sp").style.display = "none";
    }
  } catch (e) {
    document.getElementById("msg").textContent = "Greška kod prijave";
    document.getElementById("sub").textContent = String(e && e.message || e);
    document.getElementById("sp").style.display = "none";
  }
})();
</script>
</body>
</html>"""
    )


@app.get("/", response_class=HTMLResponse)
async def root_landing():
    return HTMLResponse(
        """<!doctype html>
<html lang="hr"><head><meta charset="utf-8" /><title>StayBoost AI</title>
<meta name="viewport" content="width=device-width,initial-scale=1" />
<style>body{margin:0;font-family:-apple-system,BlinkMacSystemFont,Segoe UI,Roboto,sans-serif;
background:#0F172A;color:#F8FAFC;min-height:100vh;display:flex;align-items:center;
justify-content:center;text-align:center;padding:24px}.c{max-width:420px}h1{font-size:28px;margin:8px 0}
p{color:#94A3B8;line-height:1.5}</style></head>
<body><div class="c"><div style="font-size:48px">✨</div>
<h1>StayBoost AI</h1>
<p>AI alat za iznajmljivače apartmana, vila i kuća za odmor.<br/>
Više rezervacija. Manje pisanja.</p>
<p style="font-size:12px;color:#64748B;margin-top:24px">Mobilna aplikacija — preuzmi APK i prijavi se preko Google-a.</p>
</div></body></html>"""
    )


@app.get("/favicon.ico")
async def favicon():
    return PlainTextResponse("", status_code=204)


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
