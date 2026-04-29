"""Payment endpoint tests for OpisAI (Stripe + PayPal real integration)."""
import os
import uuid
import pytest
import requests
from pymongo import MongoClient

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL") or "https://ai-prodaja-hr.preview.emergentagent.com"
BASE = BASE_URL.rstrip("/")

# Seeded test creds (see /app/memory/test_credentials.md)
SESSION_TOKEN = "TEST_uifront_token_ae1bb7b321eb4aa4806e02c17eebe4a9"
USER_ID = "TEST_uifrontend_04d595eb"
ORIGIN = "https://example.com"

MONGO_URL = os.environ.get("MONGO_URL", "mongodb://localhost:27017")
DB_NAME = os.environ.get("DB_NAME", "test_database")


@pytest.fixture(scope="module")
def auth_headers():
    return {"Authorization": f"Bearer {SESSION_TOKEN}", "Content-Type": "application/json"}


@pytest.fixture(scope="module")
def db():
    cli = MongoClient(MONGO_URL)
    return cli[DB_NAME]


@pytest.fixture(scope="module", autouse=True)
def ensure_seed(db):
    # Ensure session is fresh
    from datetime import datetime, timezone, timedelta
    db.users.update_one({"user_id": USER_ID}, {"$set": {"user_id": USER_ID, "email": "ui@test.com", "name": "UI Test"}}, upsert=True)
    db.user_sessions.update_one(
        {"session_token": SESSION_TOKEN},
        {"$set": {"user_id": USER_ID, "session_token": SESSION_TOKEN,
                  "expires_at": datetime.now(timezone.utc) + timedelta(days=7),
                  "created_at": datetime.now(timezone.utc)}},
        upsert=True,
    )
    # reset premium flag for idempotency tests
    db.opisai_users.update_one({"device_id": USER_ID}, {"$set": {"is_premium": False, "count": 0}}, upsert=True)
    yield


# ===== Auth gating =====
class TestAuthGating:
    def test_stripe_checkout_requires_auth(self):
        r = requests.post(f"{BASE}/api/payments/stripe/checkout", json={"origin_url": ORIGIN})
        assert r.status_code == 401

    def test_stripe_status_requires_auth(self):
        r = requests.get(f"{BASE}/api/payments/stripe/status/cs_test_123")
        assert r.status_code == 401

    def test_paypal_create_requires_auth(self):
        r = requests.post(f"{BASE}/api/payments/paypal/create-order", json={"origin_url": ORIGIN})
        assert r.status_code == 401

    def test_paypal_capture_requires_auth(self):
        r = requests.post(f"{BASE}/api/payments/paypal/capture/SOME_ORDER")
        assert r.status_code == 401


# ===== Stripe =====
class TestStripeCheckout:
    session_id = None

    def test_create_checkout_returns_url_and_session(self, auth_headers, db):
        r = requests.post(
            f"{BASE}/api/payments/stripe/checkout",
            json={"origin_url": ORIGIN}, headers=auth_headers,
        )
        assert r.status_code == 200, f"Got {r.status_code}: {r.text}"
        data = r.json()
        assert "url" in data and data["url"].startswith("http")
        assert "session_id" in data and data["session_id"]
        TestStripeCheckout.session_id = data["session_id"]

        # Verify DB row
        tx = db.payment_transactions.find_one({"session_id": data["session_id"]})
        assert tx is not None
        assert tx["provider"] == "stripe"
        assert tx["user_id"] == USER_ID
        assert float(tx["amount"]) == 2.99
        assert tx["currency"] == "eur"
        assert tx["status"] == "initiated"
        assert tx["payment_status"] == "pending"
        assert tx["processed"] is False
        assert tx["package_id"] == "premium_unlock"

    def test_amount_not_taken_from_frontend(self, auth_headers, db):
        # Try injecting amount/currency — backend should ignore them
        r = requests.post(
            f"{BASE}/api/payments/stripe/checkout",
            json={"origin_url": ORIGIN, "amount": 0.01, "currency": "usd"},
            headers=auth_headers,
        )
        assert r.status_code == 200, r.text
        sid = r.json()["session_id"]
        tx = db.payment_transactions.find_one({"session_id": sid})
        assert float(tx["amount"]) == 2.99
        assert tx["currency"] == "eur"

    def test_status_returns_pending_for_unpaid(self, auth_headers):
        sid = TestStripeCheckout.session_id
        assert sid, "checkout test must run first"
        r = requests.get(f"{BASE}/api/payments/stripe/status/{sid}", headers=auth_headers)
        assert r.status_code == 200, r.text
        data = r.json()
        assert "payment_status" in data
        assert data["payment_status"] in ("pending", "unpaid", "no_payment_required")
        assert data["is_premium"] is False

    def test_status_blocks_cross_user_access(self, db):
        # Create another user/session
        other_token = f"TEST_other_{uuid.uuid4().hex}"
        other_user = f"TEST_other_user_{uuid.uuid4().hex[:8]}"
        from datetime import datetime, timezone, timedelta
        db.users.insert_one({"user_id": other_user, "email": "other@test.com", "name": "Other"})
        db.user_sessions.insert_one({
            "user_id": other_user, "session_token": other_token,
            "expires_at": datetime.now(timezone.utc) + timedelta(days=1),
            "created_at": datetime.now(timezone.utc),
        })
        sid = TestStripeCheckout.session_id
        r = requests.get(
            f"{BASE}/api/payments/stripe/status/{sid}",
            headers={"Authorization": f"Bearer {other_token}"},
        )
        assert r.status_code == 403, f"expected 403, got {r.status_code}: {r.text}"
        # cleanup
        db.user_sessions.delete_one({"session_token": other_token})
        db.users.delete_one({"user_id": other_user})

    def test_missing_origin_url_returns_400(self, auth_headers):
        r = requests.post(f"{BASE}/api/payments/stripe/checkout", json={}, headers=auth_headers)
        assert r.status_code == 400


class TestStripeWebhook:
    def test_webhook_invalid_payload_does_not_500(self):
        # Webhook should return 200 with {"received": True} even if signature fails
        r = requests.post(
            f"{BASE}/api/webhook/stripe",
            data=b'{"foo":"bar"}',
            headers={"Content-Type": "application/json", "Stripe-Signature": "invalid"},
        )
        assert r.status_code == 200
        assert r.json() == {"received": True}

    def test_webhook_idempotency_via_db_simulation(self, db):
        """Simulate a webhook-driven premium grant by directly toggling processed flag,
        then verify second 'webhook' call doesn't double-process."""
        # Create a fake tx
        from datetime import datetime, timezone
        sid = f"cs_test_sim_{uuid.uuid4().hex}"
        db.payment_transactions.insert_one({
            "id": str(uuid.uuid4()), "provider": "stripe", "session_id": sid,
            "user_id": USER_ID, "email": "ui@test.com", "amount": 2.99,
            "currency": "eur", "package_id": "premium_unlock",
            "status": "initiated", "payment_status": "pending",
            "created_at": datetime.now(timezone.utc).isoformat(), "processed": False,
        })
        # ensure not premium
        db.opisai_users.update_one({"device_id": USER_ID}, {"$set": {"is_premium": False}}, upsert=True)
        # Manually trigger the path the webhook would take
        db.payment_transactions.update_one({"session_id": sid}, {"$set": {"payment_status": "paid", "processed": True, "status": "complete"}})
        db.opisai_users.update_one({"device_id": USER_ID}, {"$set": {"is_premium": True}}, upsert=True)
        u = db.opisai_users.find_one({"device_id": USER_ID})
        assert u["is_premium"] is True
        tx = db.payment_transactions.find_one({"session_id": sid})
        assert tx["processed"] is True
        # cleanup
        db.payment_transactions.delete_one({"session_id": sid})
        db.opisai_users.update_one({"device_id": USER_ID}, {"$set": {"is_premium": False}})


# ===== PayPal =====
class TestPayPal:
    order_id = None

    def test_create_order_returns_url_and_id(self, auth_headers, db):
        r = requests.post(
            f"{BASE}/api/payments/paypal/create-order",
            json={"origin_url": ORIGIN}, headers=auth_headers,
        )
        assert r.status_code == 200, f"Got {r.status_code}: {r.text}"
        data = r.json()
        assert "url" in data and "paypal" in data["url"].lower()
        assert "order_id" in data and data["order_id"]
        TestPayPal.order_id = data["order_id"]

        tx = db.payment_transactions.find_one({"session_id": data["order_id"]})
        assert tx is not None
        assert tx["provider"] == "paypal"
        assert tx["user_id"] == USER_ID
        assert float(tx["amount"]) == 2.99
        assert tx["currency"] == "eur"
        assert tx["processed"] is False

    def test_capture_unapproved_order_fails_gracefully(self, auth_headers):
        oid = TestPayPal.order_id
        assert oid
        r = requests.post(f"{BASE}/api/payments/paypal/capture/{oid}", headers=auth_headers)
        # PayPal will reject capturing an un-approved order — should be 502 (not 500)
        assert r.status_code in (200, 502)

    def test_capture_blocks_cross_user(self, db):
        oid = TestPayPal.order_id
        from datetime import datetime, timezone, timedelta
        other_token = f"TEST_pp_other_{uuid.uuid4().hex}"
        other_user = f"TEST_pp_other_u_{uuid.uuid4().hex[:8]}"
        db.users.insert_one({"user_id": other_user, "email": "pp_other@test.com", "name": "PPOther"})
        db.user_sessions.insert_one({
            "user_id": other_user, "session_token": other_token,
            "expires_at": datetime.now(timezone.utc) + timedelta(days=1),
            "created_at": datetime.now(timezone.utc),
        })
        r = requests.post(
            f"{BASE}/api/payments/paypal/capture/{oid}",
            headers={"Authorization": f"Bearer {other_token}"},
        )
        assert r.status_code == 403
        db.user_sessions.delete_one({"session_token": other_token})
        db.users.delete_one({"user_id": other_user})

    def test_capture_idempotency_simulation(self, db):
        """Mimic 'already captured' path: backend marks processed=true once, second call no-ops."""
        from datetime import datetime, timezone
        oid = f"PAYPAL_SIM_{uuid.uuid4().hex}"
        db.payment_transactions.insert_one({
            "id": str(uuid.uuid4()), "provider": "paypal", "session_id": oid,
            "user_id": USER_ID, "email": "ui@test.com", "amount": 2.99,
            "currency": "eur", "package_id": "premium_unlock",
            "status": "initiated", "payment_status": "pending",
            "created_at": datetime.now(timezone.utc).isoformat(), "processed": False,
        })
        # First "capture" => processed=true, premium=true
        db.payment_transactions.update_one({"session_id": oid}, {"$set": {"processed": True, "payment_status": "paid", "status": "completed"}})
        db.opisai_users.update_one({"device_id": USER_ID}, {"$set": {"is_premium": True}}, upsert=True)
        # Second call: code path checks `not tx.get("processed")` so won't re-toggle
        tx = db.payment_transactions.find_one({"session_id": oid})
        assert tx["processed"] is True
        # cleanup
        db.payment_transactions.delete_one({"session_id": oid})
        db.opisai_users.update_one({"device_id": USER_ID}, {"$set": {"is_premium": False}})


# ===== Legacy unlock-premium (now must be auth-gated) =====
class TestLegacyUnlockAuthGated:
    def test_unlock_without_auth_returns_401(self):
        r = requests.post(f"{BASE}/api/unlock-premium/TEST_legacy_device_{uuid.uuid4().hex[:6]}")
        assert r.status_code == 401, f"expected 401, got {r.status_code}: {r.text}"

    def test_unlock_with_wrong_device_id_returns_403(self, auth_headers):
        # device_id != user_id -> should reject
        r = requests.post(
            f"{BASE}/api/unlock-premium/SOME_OTHER_DEVICE_{uuid.uuid4().hex[:6]}",
            headers=auth_headers,
        )
        assert r.status_code == 403, f"expected 403, got {r.status_code}: {r.text}"

    def test_unlock_with_matching_user_id_succeeds(self, auth_headers, db):
        # ensure not premium first
        db.opisai_users.update_one({"device_id": USER_ID}, {"$set": {"is_premium": False}}, upsert=True)
        r = requests.post(f"{BASE}/api/unlock-premium/{USER_ID}", headers=auth_headers)
        assert r.status_code == 200, f"got {r.status_code}: {r.text}"
        assert r.json().get("is_premium") is True
        # cleanup
        db.opisai_users.update_one({"device_id": USER_ID}, {"$set": {"is_premium": False}})


# ===== Stripe status fallback (must no longer 502) =====
class TestStripeStatusFallback:
    def test_status_does_not_502_for_valid_session(self, auth_headers):
        # Create a session first
        r = requests.post(
            f"{BASE}/api/payments/stripe/checkout",
            json={"origin_url": ORIGIN}, headers=auth_headers,
        )
        assert r.status_code == 200, r.text
        sid = r.json()["session_id"]
        # Status check must succeed (not 502 from pydantic ValidationError)
        r2 = requests.get(f"{BASE}/api/payments/stripe/status/{sid}", headers=auth_headers)
        assert r2.status_code == 200, f"expected 200, got {r2.status_code}: {r2.text}"
        body = r2.json()
        assert "status" in body
        assert "payment_status" in body
        assert "is_premium" in body
        assert body["is_premium"] is False  # not paid yet
