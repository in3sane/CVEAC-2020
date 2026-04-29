"""Auth + migration tests for OpisAI.

Strategy: seed users & sessions directly in MongoDB (Emergent OAuth cannot be
triggered headlessly), then call the FastAPI endpoints with Bearer token.
"""
import os
import uuid
import time
from datetime import datetime, timezone, timedelta
from pathlib import Path

import pytest
import requests
from dotenv import load_dotenv
from pymongo import MongoClient

load_dotenv(Path(__file__).resolve().parents[1] / ".env")

BASE_URL = (
    os.environ.get("EXPO_PUBLIC_BACKEND_URL")
    or "https://ai-prodaja-hr.preview.emergentagent.com"
).rstrip("/")
API = f"{BASE_URL}/api"

MONGO_URL = os.environ["MONGO_URL"]
DB_NAME = os.environ["DB_NAME"]


@pytest.fixture(scope="module")
def db():
    cli = MongoClient(MONGO_URL)
    yield cli[DB_NAME]
    cli.close()


@pytest.fixture
def seeded_user(db):
    """Seed a user + valid session, yield (user_id, session_token); cleanup after."""
    user_id = f"TEST_user_{uuid.uuid4().hex[:10]}"
    session_token = f"TEST_sess_{uuid.uuid4().hex}"
    email = f"TEST_{uuid.uuid4().hex[:8]}@example.com"
    db.users.insert_one({
        "user_id": user_id,
        "email": email,
        "name": "TEST User",
        "picture": "https://via.placeholder.com/150",
        "created_at": datetime.now(timezone.utc).isoformat(),
    })
    db.user_sessions.insert_one({
        "user_id": user_id,
        "session_token": session_token,
        "expires_at": datetime.now(timezone.utc) + timedelta(days=7),
        "created_at": datetime.now(timezone.utc),
    })
    yield {"user_id": user_id, "session_token": session_token, "email": email}
    db.users.delete_one({"user_id": user_id})
    db.user_sessions.delete_many({"user_id": user_id})
    db.opisai_users.delete_many({"device_id": user_id})
    db.opisai_history.delete_many({"device_id": user_id})


# ---------- /api/auth/me ----------
def test_auth_me_without_token_returns_401():
    r = requests.get(f"{API}/auth/me")
    assert r.status_code == 401
    assert r.json().get("detail") == "Niste prijavljeni."


def test_auth_me_with_invalid_token_returns_401():
    r = requests.get(f"{API}/auth/me", headers={"Authorization": "Bearer not_a_real_token"})
    assert r.status_code == 401


def test_auth_me_with_bearer_returns_user(seeded_user):
    r = requests.get(
        f"{API}/auth/me",
        headers={"Authorization": f"Bearer {seeded_user['session_token']}"},
    )
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["user_id"] == seeded_user["user_id"]
    assert body["email"] == seeded_user["email"]
    assert body["name"] == "TEST User"
    assert "picture" in body


def test_auth_me_with_cookie_returns_user(seeded_user):
    r = requests.get(
        f"{API}/auth/me",
        cookies={"session_token": seeded_user["session_token"]},
    )
    assert r.status_code == 200
    assert r.json()["user_id"] == seeded_user["user_id"]


def test_auth_me_with_expired_session_returns_401(db):
    user_id = f"TEST_exp_{uuid.uuid4().hex[:8]}"
    token = f"TEST_exp_token_{uuid.uuid4().hex}"
    db.users.insert_one({"user_id": user_id, "email": "x@x.com", "name": "X", "picture": None})
    db.user_sessions.insert_one({
        "user_id": user_id,
        "session_token": token,
        "expires_at": datetime.now(timezone.utc) - timedelta(days=1),
    })
    try:
        r = requests.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {token}"})
        assert r.status_code == 401
    finally:
        db.users.delete_one({"user_id": user_id})
        db.user_sessions.delete_one({"session_token": token})


# ---------- /api/auth/logout ----------
def test_auth_logout_deletes_session(db, seeded_user):
    token = seeded_user["session_token"]
    # confirm session exists
    assert db.user_sessions.find_one({"session_token": token}) is not None
    r = requests.post(
        f"{API}/auth/logout",
        headers={"Authorization": f"Bearer {token}"},
    )
    assert r.status_code == 200
    assert r.json() == {"success": True}
    # row deleted
    assert db.user_sessions.find_one({"session_token": token}) is None
    # /auth/me with same token now 401
    r2 = requests.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert r2.status_code == 401


def test_auth_logout_without_token_returns_success():
    r = requests.post(f"{API}/auth/logout")
    assert r.status_code == 200
    assert r.json().get("success") is True


# ---------- /api/auth/session (input validation) ----------
def test_auth_session_missing_session_id_returns_400():
    r = requests.post(f"{API}/auth/session", json={"session_id": ""})
    assert r.status_code == 400


def test_auth_session_invalid_session_id_returns_401_or_502():
    # Real Emergent endpoint will reject a bogus session_id (401),
    # network errors would surface as 502. Both acceptable.
    r = requests.post(
        f"{API}/auth/session",
        json={"session_id": "INVALID_TEST_SESSION_ID_xyz"},
    )
    assert r.status_code in (401, 502), r.text


# ---------- /api/auth/link-device + migration ----------
def test_link_device_migrates_usage_and_history(db, seeded_user):
    device_id = f"TEST_mig_{uuid.uuid4().hex[:10]}"
    # Seed device usage = 3 + 2 history rows
    db.opisai_users.insert_one({
        "device_id": device_id,
        "count": 3,
        "is_premium": False,
        "created_at": datetime.now(timezone.utc).isoformat(),
    })
    for i in range(2):
        db.opisai_history.insert_one({
            "id": f"hist_{uuid.uuid4().hex[:8]}",
            "device_id": device_id,
            "ad_type": "Apartman",
            "style": "Profesionalno",
            "title": f"TEST title {i}",
            "details": "TEST details",
            "text": f"TEST opis {i}",
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
        time.sleep(0.01)

    try:
        r = requests.post(
            f"{API}/auth/link-device",
            headers={"Authorization": f"Bearer {seeded_user['session_token']}"},
            json={"device_id": device_id},
        )
        assert r.status_code == 200, r.text
        assert r.json().get("success") is True

        # device row should now belong to user_id
        assert db.opisai_users.find_one({"device_id": device_id}) is None
        target = db.opisai_users.find_one({"device_id": seeded_user["user_id"]})
        assert target is not None
        assert target["count"] == 3
        assert target["is_premium"] is False

        # history rows reassigned
        rows = list(db.opisai_history.find({"device_id": seeded_user["user_id"]}))
        assert len(rows) == 2

        # /api/usage/{user_id}
        u = requests.get(f"{API}/usage/{seeded_user['user_id']}").json()
        assert u["count"] == 3
        assert u["is_premium"] is False

        # /api/history/{user_id}
        hist = requests.get(f"{API}/history/{seeded_user['user_id']}").json()
        assert len(hist) == 2
        # _id must be excluded
        for h in hist:
            assert "_id" not in h
    finally:
        db.opisai_users.delete_many({"device_id": device_id})
        db.opisai_history.delete_many({"device_id": device_id})


def test_link_device_requires_auth():
    r = requests.post(f"{API}/auth/link-device", json={"device_id": "anything"})
    assert r.status_code == 401


def test_link_device_trims_history_to_5(db, seeded_user):
    device_id = f"TEST_trim_{uuid.uuid4().hex[:8]}"
    # 7 history rows -> after migration only 5 remain on user_id
    for i in range(7):
        db.opisai_history.insert_one({
            "id": f"hist_{uuid.uuid4().hex[:8]}",
            "device_id": device_id,
            "ad_type": "Apartman",
            "style": "Premium",
            "title": f"T{i}",
            "details": "d",
            "text": "TEST",
            "created_at": (
                datetime.now(timezone.utc) + timedelta(seconds=i)
            ).isoformat(),
        })
    try:
        r = requests.post(
            f"{API}/auth/link-device",
            headers={"Authorization": f"Bearer {seeded_user['session_token']}"},
            json={"device_id": device_id},
        )
        assert r.status_code == 200
        rows = list(db.opisai_history.find({"device_id": seeded_user["user_id"]}))
        assert len(rows) == 5
    finally:
        db.opisai_history.delete_many({"device_id": device_id})


# ---------- end-to-end authenticated flow ----------
def test_authenticated_usage_endpoint(seeded_user):
    """GET /api/usage/{user_id} should auto-create + return zeroed usage."""
    r = requests.get(f"{API}/usage/{seeded_user['user_id']}")
    assert r.status_code == 200
    body = r.json()
    assert body["device_id"] == seeded_user["user_id"]
    assert body["count"] == 0
    assert body["free_limit"] == 5
    assert body["is_premium"] is False
    assert body["remaining"] == 5
