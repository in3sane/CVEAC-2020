#!/usr/bin/env python3
"""
Beta Access Request Endpoint Tests
Quick smoke test for POST /api/beta-request and GET /api/admin/beta-requests
"""

import requests
import json
import sys
from datetime import datetime

# Configuration
BASE_URL = "https://stay-assistant-3.preview.emergentagent.com/api"
FREE_USER_EMAIL = "freetest@staypilot.app"
FREE_USER_PASSWORD = "test1234"
EXISTING_PROPERTY_ID = "bfb8e3aa-aaa5-4a23-bd5b-417fd9deed0d"

def log(msg):
    print(f"[{datetime.now().strftime('%H:%M:%S')}] {msg}")

def test_beta_request_endpoints():
    """Test Beta Access Request endpoints"""
    
    log("=" * 80)
    log("BETA ACCESS REQUEST ENDPOINT TESTS")
    log("=" * 80)
    
    passed = 0
    failed = 0
    
    # Test 1: POST valid beta request → 200, response.ok === true, doc has uuid id, status='new', plan='PRO' default
    log("\n[TEST 1] POST valid beta request with default plan")
    try:
        payload = {
            "name": "John Smith",
            "email": "john.smith@example.com",
            "propertiesCount": "5",
            "message": "I'm interested in the PRO plan for my vacation rentals",
            "source": "pricing"
        }
        resp = requests.post(f"{BASE_URL}/beta-request", json=payload, timeout=10)
        log(f"Status: {resp.status_code}")
        
        assert resp.status_code == 200, f"Expected 200, got {resp.status_code}"
        data = resp.json()
        log(f"Response: {json.dumps(data, indent=2)}")
        
        assert data.get("ok") == True, "Expected ok=true"
        assert "request" in data, "Expected 'request' field in response"
        
        req = data["request"]
        assert "id" in req, "Expected 'id' field"
        assert len(req["id"]) == 36, "Expected UUID format (36 chars with dashes)"
        assert req.get("status") == "new", f"Expected status='new', got {req.get('status')}"
        assert req.get("plan") == "PRO", f"Expected plan='PRO' (default), got {req.get('plan')}"
        assert req.get("name") == "John Smith", "Name mismatch"
        assert req.get("email") == "john.smith@example.com", "Email mismatch"
        assert "_id" not in req, "MongoDB _id should not be in response"
        
        log("✅ TEST 1 PASSED: Valid beta request with default PRO plan")
        passed += 1
    except Exception as e:
        log(f"❌ TEST 1 FAILED: {e}")
        failed += 1
    
    # Test 2: POST with plan='PREMIUM' → preserves PREMIUM
    log("\n[TEST 2] POST beta request with PREMIUM plan")
    try:
        payload = {
            "name": "Jane Doe",
            "email": "jane.doe@example.com",
            "propertiesCount": "20",
            "message": "Need PREMIUM for my large portfolio",
            "plan": "PREMIUM",
            "source": "pricing"
        }
        resp = requests.post(f"{BASE_URL}/beta-request", json=payload, timeout=10)
        log(f"Status: {resp.status_code}")
        
        assert resp.status_code == 200, f"Expected 200, got {resp.status_code}"
        data = resp.json()
        
        assert data.get("ok") == True, "Expected ok=true"
        req = data["request"]
        assert req.get("plan") == "PREMIUM", f"Expected plan='PREMIUM', got {req.get('plan')}"
        
        log("✅ TEST 2 PASSED: PREMIUM plan preserved")
        passed += 1
    except Exception as e:
        log(f"❌ TEST 2 FAILED: {e}")
        failed += 1
    
    # Test 3: POST with plan='hacker' → defaults to PRO
    log("\n[TEST 3] POST beta request with invalid plan 'hacker' → defaults to PRO")
    try:
        payload = {
            "name": "Bob Hacker",
            "email": "bob.hacker@example.com",
            "propertiesCount": "1",
            "message": "Testing invalid plan",
            "plan": "hacker",
            "source": "pricing"
        }
        resp = requests.post(f"{BASE_URL}/beta-request", json=payload, timeout=10)
        log(f"Status: {resp.status_code}")
        
        assert resp.status_code == 200, f"Expected 200, got {resp.status_code}"
        data = resp.json()
        
        assert data.get("ok") == True, "Expected ok=true"
        req = data["request"]
        assert req.get("plan") == "PRO", f"Expected plan='PRO' (default for invalid), got {req.get('plan')}"
        
        log("✅ TEST 3 PASSED: Invalid plan defaults to PRO")
        passed += 1
    except Exception as e:
        log(f"❌ TEST 3 FAILED: {e}")
        failed += 1
    
    # Test 4: POST without name → 400 "Name is required"
    log("\n[TEST 4] POST without name → 400")
    try:
        payload = {
            "email": "noname@example.com",
            "propertiesCount": "3",
            "message": "Missing name"
        }
        resp = requests.post(f"{BASE_URL}/beta-request", json=payload, timeout=10)
        log(f"Status: {resp.status_code}")
        
        assert resp.status_code == 400, f"Expected 400, got {resp.status_code}"
        data = resp.json()
        log(f"Error: {data.get('error')}")
        
        assert "name" in data.get("error", "").lower(), "Expected error message about name"
        assert "required" in data.get("error", "").lower(), "Expected 'required' in error message"
        
        log("✅ TEST 4 PASSED: Missing name returns 400")
        passed += 1
    except Exception as e:
        log(f"❌ TEST 4 FAILED: {e}")
        failed += 1
    
    # Test 5: POST with bad email "not-an-email" → 400 "Valid email is required"
    log("\n[TEST 5] POST with invalid email → 400")
    try:
        payload = {
            "name": "Invalid Email User",
            "email": "not-an-email",
            "propertiesCount": "2",
            "message": "Testing bad email"
        }
        resp = requests.post(f"{BASE_URL}/beta-request", json=payload, timeout=10)
        log(f"Status: {resp.status_code}")
        
        assert resp.status_code == 400, f"Expected 400, got {resp.status_code}"
        data = resp.json()
        log(f"Error: {data.get('error')}")
        
        assert "email" in data.get("error", "").lower(), "Expected error message about email"
        assert "valid" in data.get("error", "").lower() or "required" in data.get("error", "").lower(), "Expected 'valid' or 'required' in error message"
        
        log("✅ TEST 5 PASSED: Invalid email returns 400")
        passed += 1
    except Exception as e:
        log(f"❌ TEST 5 FAILED: {e}")
        failed += 1
    
    # Test 6: POST with no email → 400
    log("\n[TEST 6] POST without email → 400")
    try:
        payload = {
            "name": "No Email User",
            "propertiesCount": "1",
            "message": "Missing email"
        }
        resp = requests.post(f"{BASE_URL}/beta-request", json=payload, timeout=10)
        log(f"Status: {resp.status_code}")
        
        assert resp.status_code == 400, f"Expected 400, got {resp.status_code}"
        data = resp.json()
        log(f"Error: {data.get('error')}")
        
        assert "email" in data.get("error", "").lower(), "Expected error message about email"
        
        log("✅ TEST 6 PASSED: Missing email returns 400")
        passed += 1
    except Exception as e:
        log(f"❌ TEST 6 FAILED: {e}")
        failed += 1
    
    # Test 7: Email is lowercased server-side
    log("\n[TEST 7] Email is lowercased server-side")
    try:
        payload = {
            "name": "Case Test User",
            "email": "CaseSensitive@EXAMPLE.COM",
            "propertiesCount": "1",
            "message": "Testing email case normalization"
        }
        resp = requests.post(f"{BASE_URL}/beta-request", json=payload, timeout=10)
        log(f"Status: {resp.status_code}")
        
        assert resp.status_code == 200, f"Expected 200, got {resp.status_code}"
        data = resp.json()
        
        req = data["request"]
        assert req.get("email") == "casesensitive@example.com", f"Expected lowercased email, got {req.get('email')}"
        
        log("✅ TEST 7 PASSED: Email lowercased server-side")
        passed += 1
    except Exception as e:
        log(f"❌ TEST 7 FAILED: {e}")
        failed += 1
    
    # Test 8: Successive submissions (same email twice) → both stored (no dedup at this stage)
    log("\n[TEST 8] Successive submissions with same email → both stored")
    try:
        payload = {
            "name": "Duplicate Test",
            "email": "duplicate@example.com",
            "propertiesCount": "3",
            "message": "First submission"
        }
        resp1 = requests.post(f"{BASE_URL}/beta-request", json=payload, timeout=10)
        log(f"First submission status: {resp1.status_code}")
        assert resp1.status_code == 200, f"Expected 200, got {resp1.status_code}"
        data1 = resp1.json()
        id1 = data1["request"]["id"]
        
        payload["message"] = "Second submission"
        resp2 = requests.post(f"{BASE_URL}/beta-request", json=payload, timeout=10)
        log(f"Second submission status: {resp2.status_code}")
        assert resp2.status_code == 200, f"Expected 200, got {resp2.status_code}"
        data2 = resp2.json()
        id2 = data2["request"]["id"]
        
        assert id1 != id2, "Expected different IDs for duplicate submissions"
        log(f"First ID: {id1}")
        log(f"Second ID: {id2}")
        
        log("✅ TEST 8 PASSED: Duplicate submissions both stored with different IDs")
        passed += 1
    except Exception as e:
        log(f"❌ TEST 8 FAILED: {e}")
        failed += 1
    
    # Test 9: GET /api/admin/beta-requests without auth → 401
    log("\n[TEST 9] GET /api/admin/beta-requests without auth → 401")
    try:
        resp = requests.get(f"{BASE_URL}/admin/beta-requests", timeout=10)
        log(f"Status: {resp.status_code}")
        
        assert resp.status_code == 401, f"Expected 401, got {resp.status_code}"
        data = resp.json()
        log(f"Error: {data.get('error')}")
        
        log("✅ TEST 9 PASSED: Unauthenticated request returns 401")
        passed += 1
    except Exception as e:
        log(f"❌ TEST 9 FAILED: {e}")
        failed += 1
    
    # Test 10: GET /api/admin/beta-requests with non-admin auth → 403
    log("\n[TEST 10] GET /api/admin/beta-requests with non-admin auth → 403")
    try:
        # First login as FREE user (non-admin)
        login_resp = requests.post(f"{BASE_URL}/auth/login", json={
            "email": FREE_USER_EMAIL,
            "password": FREE_USER_PASSWORD
        }, timeout=10)
        log(f"Login status: {login_resp.status_code}")
        assert login_resp.status_code == 200, f"Login failed: {login_resp.status_code}"
        
        token = login_resp.json().get("token")
        assert token, "No token in login response"
        
        # Try to access admin endpoint
        headers = {"Authorization": f"Bearer {token}"}
        resp = requests.get(f"{BASE_URL}/admin/beta-requests", headers=headers, timeout=10)
        log(f"Status: {resp.status_code}")
        
        assert resp.status_code == 403, f"Expected 403, got {resp.status_code}"
        data = resp.json()
        log(f"Error: {data.get('error')}")
        assert "forbidden" in data.get("error", "").lower() or "admin" in data.get("error", "").lower(), "Expected forbidden/admin error"
        
        log("✅ TEST 10 PASSED: Non-admin user returns 403")
        passed += 1
    except Exception as e:
        log(f"❌ TEST 10 FAILED: {e}")
        failed += 1
    
    # REGRESSION TESTS
    log("\n" + "=" * 80)
    log("REGRESSION TESTS")
    log("=" * 80)
    
    # Regression 1: POST /api/auth/login still works
    log("\n[REGRESSION 1] POST /api/auth/login still works")
    try:
        resp = requests.post(f"{BASE_URL}/auth/login", json={
            "email": FREE_USER_EMAIL,
            "password": FREE_USER_PASSWORD
        }, timeout=10)
        log(f"Status: {resp.status_code}")
        
        assert resp.status_code == 200, f"Expected 200, got {resp.status_code}"
        data = resp.json()
        assert "token" in data, "Expected token in response"
        assert "user" in data, "Expected user in response"
        
        log("✅ REGRESSION 1 PASSED: Login still works")
        passed += 1
    except Exception as e:
        log(f"❌ REGRESSION 1 FAILED: {e}")
        failed += 1
    
    # Regression 2: GET /api/public/properties/:id still works
    log("\n[REGRESSION 2] GET /api/public/properties/:id still works")
    try:
        resp = requests.get(f"{BASE_URL}/public/properties/{EXISTING_PROPERTY_ID}", timeout=10)
        log(f"Status: {resp.status_code}")
        
        assert resp.status_code == 200, f"Expected 200, got {resp.status_code}"
        data = resp.json()
        assert "property" in data, "Expected property in response"
        
        prop = data["property"]
        assert "capabilities" in prop, "Expected capabilities in property"
        assert "aiConcierge" in prop["capabilities"], "Expected aiConcierge in capabilities"
        assert "multilingual" in prop["capabilities"], "Expected multilingual in capabilities"
        
        log(f"Capabilities: {prop['capabilities']}")
        log("✅ REGRESSION 2 PASSED: Public property fetch still works with capabilities")
        passed += 1
    except Exception as e:
        log(f"❌ REGRESSION 2 FAILED: {e}")
        failed += 1
    
    # Summary
    log("\n" + "=" * 80)
    log("TEST SUMMARY")
    log("=" * 80)
    log(f"✅ PASSED: {passed}")
    log(f"❌ FAILED: {failed}")
    log(f"TOTAL: {passed + failed}")
    
    if failed == 0:
        log("\n🎉 ALL TESTS PASSED!")
        return 0
    else:
        log(f"\n⚠️  {failed} TEST(S) FAILED")
        return 1

if __name__ == "__main__":
    try:
        exit_code = test_beta_request_endpoints()
        sys.exit(exit_code)
    except Exception as e:
        log(f"FATAL ERROR: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)
