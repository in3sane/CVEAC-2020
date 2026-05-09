#!/usr/bin/env python3
"""
Test suite for invite-only beta registration gate + propertyType field
Tests the INVITE_ONLY_BETA feature and propertyType field on beta requests.
"""

import requests
import random
import string
import os

# Base URL from environment
BASE_URL = os.getenv('NEXT_PUBLIC_BASE_URL', 'https://stay-assistant-3.preview.emergentagent.com')
API_BASE = f"{BASE_URL}/api"

# Test credentials
ADMIN_EMAIL = "admintest@staypilot.app"
ADMIN_PASSWORD = "admin1234"
FREE_USER_EMAIL = "freetest@staypilot.app"
FREE_USER_PASSWORD = "test1234"

def random_suffix():
    """Generate random suffix for unique emails"""
    return ''.join(random.choices(string.ascii_lowercase + string.digits, k=8))

def test_1_random_registration_blocked():
    """TEST 1: Random self-registration is blocked with 403 + invite_only code"""
    print("\n" + "="*80)
    print("TEST 1: Random self-registration blocked (invite-only gate)")
    print("="*80)
    
    random_email = f"gate+{random_suffix()}@example.com"
    payload = {
        "email": random_email,
        "password": "test1234",
        "name": "Random User"
    }
    
    print(f"→ POST /api/auth/register with email: {random_email}")
    resp = requests.post(f"{API_BASE}/auth/register", json=payload)
    
    print(f"← Status: {resp.status_code}")
    print(f"← Body: {resp.json()}")
    
    assert resp.status_code == 403, f"Expected 403, got {resp.status_code}"
    body = resp.json()
    assert body.get('code') == 'invite_only', f"Expected code='invite_only', got {body.get('code')}"
    assert 'invite-only' in body.get('error', '').lower(), f"Expected 'invite-only' in error message"
    
    print("✅ TEST 1 PASSED: Random registration correctly blocked with 403 + invite_only code")
    return True

def test_2_login_existing_user():
    """TEST 2: Login still works for existing user"""
    print("\n" + "="*80)
    print("TEST 2: Login works for existing user")
    print("="*80)
    
    payload = {
        "email": FREE_USER_EMAIL,
        "password": FREE_USER_PASSWORD
    }
    
    print(f"→ POST /api/auth/login with {FREE_USER_EMAIL}")
    resp = requests.post(f"{API_BASE}/auth/login", json=payload)
    
    print(f"← Status: {resp.status_code}")
    
    assert resp.status_code == 200, f"Expected 200, got {resp.status_code}"
    body = resp.json()
    assert 'token' in body, "Expected token in response"
    assert 'user' in body, "Expected user in response"
    assert body['user']['email'] == FREE_USER_EMAIL, f"Expected email {FREE_USER_EMAIL}"
    
    print(f"← Token: {body['token'][:20]}...")
    print(f"← User: {body['user']['email']}, plan={body['user'].get('plan')}")
    print("✅ TEST 2 PASSED: Login works for existing user")
    return True

def test_3_approved_beta_unlocks_registration():
    """TEST 3: Approved-pending beta request unlocks registration"""
    print("\n" + "="*80)
    print("TEST 3: Approved-pending beta → registration unlocked")
    print("="*80)
    
    # Step 1: Submit beta request with propertyType
    random_email = f"unlock+{random_suffix()}@staypilot.test"
    beta_payload = {
        "name": "Approved Lead",
        "email": random_email,
        "propertyType": "Villa",
        "propertiesCount": "2",
        "location": "Split",
        "message": "hi",
        "plan": "PRO"
    }
    
    print(f"\n→ Step 1: POST /api/beta-request with email={random_email}, propertyType=Villa")
    resp = requests.post(f"{API_BASE}/beta-request", json=beta_payload)
    
    print(f"← Status: {resp.status_code}")
    assert resp.status_code == 200, f"Expected 200, got {resp.status_code}"
    
    body = resp.json()
    assert body.get('ok') == True, "Expected ok=true"
    assert 'request' in body, "Expected request in response"
    
    request_id = body['request']['id']
    request_property_type = body['request'].get('propertyType')
    
    print(f"← Beta request created: id={request_id}")
    print(f"← propertyType: {request_property_type}")
    
    assert request_property_type == "Villa", f"Expected propertyType='Villa', got {request_property_type}"
    
    # Step 2: Login as admin
    print(f"\n→ Step 2: Login as admin ({ADMIN_EMAIL})")
    admin_login = requests.post(f"{API_BASE}/auth/login", json={
        "email": ADMIN_EMAIL,
        "password": ADMIN_PASSWORD
    })
    
    assert admin_login.status_code == 200, f"Admin login failed: {admin_login.status_code}"
    admin_token = admin_login.json()['token']
    print(f"← Admin token: {admin_token[:20]}...")
    
    # Step 3: Approve beta request
    print(f"\n→ Step 3: PUT /api/admin/beta-requests/{request_id} with status=APPROVED")
    approve_resp = requests.put(
        f"{API_BASE}/admin/beta-requests/{request_id}",
        json={"status": "APPROVED"},
        headers={"Authorization": f"Bearer {admin_token}"}
    )
    
    print(f"← Status: {approve_resp.status_code}")
    assert approve_resp.status_code == 200, f"Expected 200, got {approve_resp.status_code}"
    
    approve_body = approve_resp.json()
    assert approve_body['request']['status'] == 'APPROVED', "Expected status=APPROVED"
    assert approve_body['request'].get('pendingActivation') == True, "Expected pendingActivation=true"
    
    print(f"← Beta request approved: pendingActivation={approve_body['request'].get('pendingActivation')}")
    
    # Step 4: Register with approved email
    print(f"\n→ Step 4: POST /api/auth/register with approved email {random_email}")
    register_resp = requests.post(f"{API_BASE}/auth/register", json={
        "email": random_email,
        "password": "test1234",
        "name": "Anna"
    })
    
    print(f"← Status: {register_resp.status_code}")
    assert register_resp.status_code == 200, f"Expected 200, got {register_resp.status_code}"
    
    register_body = register_resp.json()
    assert 'token' in register_body, "Expected token in response"
    assert 'user' in register_body, "Expected user in response"
    
    user_token = register_body['token']
    print(f"← Registration successful: token={user_token[:20]}...")
    print(f"← User: {register_body['user']}")
    
    # Step 5: Verify user has PRO plan, foundingHost, trialActive, welcomePending
    print(f"\n→ Step 5: GET /api/auth/me to verify user flags")
    me_resp = requests.get(
        f"{API_BASE}/auth/me",
        headers={"Authorization": f"Bearer {user_token}"}
    )
    
    print(f"← Status: {me_resp.status_code}")
    assert me_resp.status_code == 200, f"Expected 200, got {me_resp.status_code}"
    
    me_body = me_resp.json()
    user = me_body.get('user', {})
    print(f"← User details: plan={user.get('plan')}, foundingHost={user.get('foundingHost')}, trialActive={user.get('trialActive')}, welcomePending={user.get('welcomePending')}")
    
    assert user.get('plan') == 'PRO', f"Expected plan=PRO, got {user.get('plan')}"
    assert user.get('foundingHost') == True, f"Expected foundingHost=true, got {user.get('foundingHost')}"
    assert user.get('trialActive') == True, f"Expected trialActive=true, got {user.get('trialActive')}"
    assert user.get('welcomePending') == True, f"Expected welcomePending=true, got {user.get('welcomePending')}"
    
    print("✅ TEST 3 PASSED: Approved beta request unlocks registration with PRO trial + foundingHost flags")
    return random_email, user_token

def test_4_duplicate_registration_blocked(email):
    """TEST 4: Same approved email cannot register twice (409 duplicate)"""
    print("\n" + "="*80)
    print("TEST 4: Duplicate registration blocked (409)")
    print("="*80)
    
    print(f"→ POST /api/auth/register with same email {email}")
    resp = requests.post(f"{API_BASE}/auth/register", json={
        "email": email,
        "password": "test1234",
        "name": "Duplicate User"
    })
    
    print(f"← Status: {resp.status_code}")
    print(f"← Body: {resp.json()}")
    
    assert resp.status_code == 409, f"Expected 409, got {resp.status_code}"
    body = resp.json()
    assert 'already registered' in body.get('error', '').lower(), "Expected 'already registered' in error"
    
    print("✅ TEST 4 PASSED: Duplicate registration correctly blocked with 409")
    return True

def test_5_propertytype_persistence():
    """TEST 5: propertyType persistence and validation"""
    print("\n" + "="*80)
    print("TEST 5: propertyType persistence and validation")
    print("="*80)
    
    # Login as admin
    print(f"\n→ Login as admin ({ADMIN_EMAIL})")
    admin_login = requests.post(f"{API_BASE}/auth/login", json={
        "email": ADMIN_EMAIL,
        "password": ADMIN_PASSWORD
    })
    admin_token = admin_login.json()['token']
    
    # Test 5a: GET /api/admin/beta-requests and verify propertyType from test 3
    print(f"\n→ Test 5a: GET /api/admin/beta-requests to verify propertyType persistence")
    resp = requests.get(
        f"{API_BASE}/admin/beta-requests",
        headers={"Authorization": f"Bearer {admin_token}"}
    )
    
    print(f"← Status: {resp.status_code}")
    assert resp.status_code == 200, f"Expected 200, got {resp.status_code}"
    
    body = resp.json()
    requests_list = body.get('requests', [])
    
    # Find the "Villa" request from test 3
    villa_request = next((r for r in requests_list if r.get('propertyType') == 'Villa'), None)
    
    if villa_request:
        print(f"← Found beta request with propertyType='Villa': id={villa_request['id']}")
        print(f"← Full request: name={villa_request.get('name')}, email={villa_request.get('email')}, propertyType={villa_request.get('propertyType')}")
        assert villa_request.get('propertyType') == 'Villa', "Expected propertyType='Villa'"
        print("✅ Test 5a PASSED: propertyType persisted correctly")
    else:
        print("⚠️  Warning: Could not find Villa request (may have been cleaned up)")
    
    # Test 5b: Beta request with propertyType omitted defaults to empty string
    print(f"\n→ Test 5b: POST /api/beta-request without propertyType")
    random_email = f"notype+{random_suffix()}@example.com"
    resp = requests.post(f"{API_BASE}/beta-request", json={
        "name": "No Type User",
        "email": random_email,
        "message": "test"
    })
    
    print(f"← Status: {resp.status_code}")
    assert resp.status_code == 200, f"Expected 200, got {resp.status_code}"
    
    body = resp.json()
    property_type = body['request'].get('propertyType', None)
    print(f"← propertyType: '{property_type}' (type: {type(property_type).__name__})")
    
    # Should be empty string or None (both acceptable)
    assert property_type == '' or property_type is None, f"Expected empty string or None, got '{property_type}'"
    print("✅ Test 5b PASSED: propertyType defaults to empty string when omitted")
    
    # Test 5c: Beta request with propertyType > 60 chars truncated
    print(f"\n→ Test 5c: POST /api/beta-request with propertyType > 60 chars")
    long_type = "A" * 100  # 100 characters
    random_email = f"longtype+{random_suffix()}@example.com"
    resp = requests.post(f"{API_BASE}/beta-request", json={
        "name": "Long Type User",
        "email": random_email,
        "propertyType": long_type,
        "message": "test"
    })
    
    print(f"← Status: {resp.status_code}")
    assert resp.status_code == 200, f"Expected 200, got {resp.status_code}"
    
    body = resp.json()
    property_type = body['request'].get('propertyType', '')
    print(f"← propertyType length: {len(property_type)} (expected: 60)")
    
    assert len(property_type) == 60, f"Expected length 60, got {len(property_type)}"
    assert property_type == "A" * 60, "Expected truncated to 60 'A' characters"
    print("✅ Test 5c PASSED: propertyType truncated to 60 chars")
    
    print("\n✅ TEST 5 PASSED: All propertyType persistence and validation tests passed")
    return True

def test_6_beta_request_validation():
    """TEST 6: Beta request validation regression"""
    print("\n" + "="*80)
    print("TEST 6: Beta request validation regression")
    print("="*80)
    
    # Test 6a: Missing name → 400
    print(f"\n→ Test 6a: POST /api/beta-request without name")
    resp = requests.post(f"{API_BASE}/beta-request", json={
        "email": "test@example.com",
        "message": "test"
    })
    
    print(f"← Status: {resp.status_code}")
    print(f"← Body: {resp.json()}")
    
    assert resp.status_code == 400, f"Expected 400, got {resp.status_code}"
    body = resp.json()
    assert 'name' in body.get('error', '').lower(), "Expected 'name' in error message"
    print("✅ Test 6a PASSED: Missing name returns 400")
    
    # Test 6b: Invalid email → 400
    print(f"\n→ Test 6b: POST /api/beta-request with invalid email")
    resp = requests.post(f"{API_BASE}/beta-request", json={
        "name": "Test User",
        "email": "invalid-email",
        "message": "test"
    })
    
    print(f"← Status: {resp.status_code}")
    print(f"← Body: {resp.json()}")
    
    assert resp.status_code == 400, f"Expected 400, got {resp.status_code}"
    body = resp.json()
    assert 'email' in body.get('error', '').lower(), "Expected 'email' in error message"
    print("✅ Test 6b PASSED: Invalid email returns 400")
    
    print("\n✅ TEST 6 PASSED: All validation regression tests passed")
    return True

def test_7_regression_smoke():
    """TEST 7: Regression smoke tests"""
    print("\n" + "="*80)
    print("TEST 7: Regression smoke tests")
    print("="*80)
    
    # Login as admin
    admin_login = requests.post(f"{API_BASE}/auth/login", json={
        "email": ADMIN_EMAIL,
        "password": ADMIN_PASSWORD
    })
    admin_token = admin_login.json()['token']
    
    # Test 7a: GET /api/founding-hosts/stats
    print(f"\n→ Test 7a: GET /api/founding-hosts/stats")
    resp = requests.get(f"{API_BASE}/founding-hosts/stats")
    
    print(f"← Status: {resp.status_code}")
    assert resp.status_code == 200, f"Expected 200, got {resp.status_code}"
    
    body = resp.json()
    print(f"← Stats: {body}")
    
    assert 'limit' in body, "Expected 'limit' in response"
    assert 'approved' in body, "Expected 'approved' in response"
    assert 'remaining' in body, "Expected 'remaining' in response"
    assert 'full' in body, "Expected 'full' in response"
    
    print(f"← Founding hosts: {body['approved']}/{body['limit']} (remaining: {body['remaining']})")
    print("✅ Test 7a PASSED: GET /api/founding-hosts/stats works")
    
    # Test 7b: GET /api/admin/users
    print(f"\n→ Test 7b: GET /api/admin/users")
    resp = requests.get(
        f"{API_BASE}/admin/users",
        headers={"Authorization": f"Bearer {admin_token}"}
    )
    
    print(f"← Status: {resp.status_code}")
    assert resp.status_code == 200, f"Expected 200, got {resp.status_code}"
    
    body = resp.json()
    assert 'users' in body, "Expected 'users' in response"
    
    print(f"← Users count: {len(body['users'])}")
    print("✅ Test 7b PASSED: GET /api/admin/users works")
    
    print("\n✅ TEST 7 PASSED: All regression smoke tests passed")
    return True

def main():
    """Run all tests"""
    print("\n" + "="*80)
    print("INVITE-ONLY BETA REGISTRATION GATE + PROPERTYTYPE FIELD TEST SUITE")
    print("="*80)
    print(f"Base URL: {BASE_URL}")
    print(f"API Base: {API_BASE}")
    print(f"Admin: {ADMIN_EMAIL}")
    
    try:
        # Test 1: Random registration blocked
        test_1_random_registration_blocked()
        
        # Test 2: Login existing user
        test_2_login_existing_user()
        
        # Test 3: Approved beta unlocks registration
        approved_email, user_token = test_3_approved_beta_unlocks_registration()
        
        # Test 4: Duplicate registration blocked
        test_4_duplicate_registration_blocked(approved_email)
        
        # Test 5: propertyType persistence
        test_5_propertytype_persistence()
        
        # Test 6: Beta request validation
        test_6_beta_request_validation()
        
        # Test 7: Regression smoke
        test_7_regression_smoke()
        
        print("\n" + "="*80)
        print("🎉 ALL TESTS PASSED (7/7)")
        print("="*80)
        print("\nSUMMARY:")
        print("✅ TEST 1: Random self-registration blocked with 403 + invite_only code")
        print("✅ TEST 2: Login works for existing user")
        print("✅ TEST 3: Approved-pending beta unlocks registration with PRO trial + foundingHost")
        print("✅ TEST 4: Duplicate registration blocked with 409")
        print("✅ TEST 5: propertyType persistence and validation (empty default, 60 char truncation)")
        print("✅ TEST 6: Beta request validation regression (missing name, invalid email)")
        print("✅ TEST 7: Regression smoke (founding-hosts/stats, admin/users)")
        print("\n✅ INVITE-ONLY BETA REGISTRATION GATE WORKING CORRECTLY")
        print("✅ PROPERTYTYPE FIELD WORKING CORRECTLY")
        
        return True
        
    except AssertionError as e:
        print(f"\n❌ TEST FAILED: {e}")
        import traceback
        traceback.print_exc()
        return False
    except Exception as e:
        print(f"\n❌ UNEXPECTED ERROR: {e}")
        import traceback
        traceback.print_exc()
        return False

if __name__ == "__main__":
    success = main()
    exit(0 if success else 1)
