"""OpisAI backend API tests"""
import os
import uuid
import pytest
import requests
from dotenv import load_dotenv
from pathlib import Path

load_dotenv(Path(__file__).resolve().parents[1] / ".env")

BASE_URL = (os.environ.get("EXPO_PUBLIC_BACKEND_URL") or "https://ai-prodaja-hr.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"
FREE_LIMIT = int(os.environ.get("FREE_LIMIT", "5"))


@pytest.fixture
def device_id():
    return f"TEST_{uuid.uuid4().hex[:12]}"


@pytest.fixture
def s():
    sess = requests.Session()
    sess.headers.update({"Content-Type": "application/json"})
    return sess


# Health
def test_root(s):
    r = s.get(f"{API}/")
    assert r.status_code == 200
    assert "OpisAI" in r.json().get("message", "")


# Usage endpoint
def test_usage_new_device(s, device_id):
    r = s.get(f"{API}/usage/{device_id}")
    assert r.status_code == 200
    d = r.json()
    assert d["device_id"] == device_id
    assert d["count"] == 0
    assert d["free_limit"] == FREE_LIMIT
    assert d["is_premium"] is False
    assert d["remaining"] == FREE_LIMIT


# Generate produces Croatian text + persists history
def test_generate_and_history(s, device_id):
    payload = {
        "device_id": device_id,
        "ad_type": "Proizvod za prodaju",
        "style": "Profesionalno",
        "title": "iPhone 13 128GB",
        "details": "Stanje odlično, baterija 92%, bez ogrebotina, original kutija.",
    }
    r = s.post(f"{API}/generate", json=payload, timeout=60)
    assert r.status_code == 200, r.text
    d = r.json()
    assert isinstance(d["text"], str) and len(d["text"]) > 30
    assert d["usage"]["count"] == 1
    assert d["usage"]["remaining"] == FREE_LIMIT - 1
    assert d["item"]["device_id"] == device_id

    # GET history persistence
    h = s.get(f"{API}/history/{device_id}")
    assert h.status_code == 200
    items = h.json()
    assert len(items) == 1
    assert items[0]["title"] == payload["title"]
    assert "_id" not in items[0]


def test_generate_validation_missing_fields(s, device_id):
    r = s.post(f"{API}/generate", json={
        "device_id": device_id, "ad_type": "Apartman", "style": "Profesionalno",
        "title": "", "details": "",
    })
    assert r.status_code == 400


# Paywall: 6th call returns 402
def test_free_limit_enforcement(s):
    dev = f"TEST_LIMIT_{uuid.uuid4().hex[:8]}"
    # Seed by setting count=5 via 5 actual generations would be slow; instead, use unlock then re-test.
    # Strategy: hit generate FREE_LIMIT times then expect 402. Use minimal prompts.
    for i in range(FREE_LIMIT):
        r = s.post(f"{API}/generate", json={
            "device_id": dev, "ad_type": "Proizvod za prodaju",
            "style": "Kratko i jasno", "title": f"X{i}", "details": "test",
        }, timeout=60)
        assert r.status_code == 200, f"call {i}: {r.text}"
    # 6th
    r6 = s.post(f"{API}/generate", json={
        "device_id": dev, "ad_type": "Proizvod za prodaju",
        "style": "Kratko i jasno", "title": "X6", "details": "test",
    }, timeout=60)
    assert r6.status_code == 402

    # History trimmed to last 5
    h = s.get(f"{API}/history/{dev}").json()
    assert len(h) == 5

    # Unlock premium
    u = s.post(f"{API}/unlock-premium/{dev}")
    assert u.status_code == 200
    assert u.json()["is_premium"] is True

    # Usage shows premium
    us = s.get(f"{API}/usage/{dev}").json()
    assert us["is_premium"] is True
    assert us["remaining"] == -1

    # Now generate works again
    r7 = s.post(f"{API}/generate", json={
        "device_id": dev, "ad_type": "Proizvod za prodaju",
        "style": "Kratko i jasno", "title": "X7", "details": "test",
    }, timeout=60)
    assert r7.status_code == 200
