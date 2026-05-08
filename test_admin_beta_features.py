#!/usr/bin/env python3
"""
Test suite for new admin/beta features in StayPilot backend.
Tests: beta-request location field, founding-hosts stats, trial auto-downgrade,
admin beta request approval/rejection, admin user updates, cascade delete.
"""

import requests
import time
from datetime import datetime, timedelta
from pymongo import MongoClient

# Config
BASE_URL = "https://stay-assistant-3.preview.emergentagent.com/api"
MONGO_URL = "mongodb://localhost:27017"
DB_NAME = "staypilot"

# Test credentials
FREE_EMAIL = "freetest@staypilot.app"
FREE_PASSWORD = "test1234"

# Test state
test_results = {
    "passed": 0,
    "failed": 0,
    "errors": []
}

def log_test(name, passed, details=""):
    """Log test result"""
    if passed:
        test_results["passed"] += 1
        print(f"✅ {name}")
        if details:
            print(f"   {details}")
    else:
        test_results["failed"] += 1
        test_results["errors"].append(f"{name}: {details}")
        print(f"❌ {name}")
        print(f"   {details}")

def get_mongo_db():
    """Get MongoDB database connection"""
    client = MongoClient(MONGO_URL)
    return client[DB_NAME]

def promote_to_admin(email):
    """Promote user to admin via direct mongo update"""
    db = get_mongo_db()
    result = db.users.update_one(
        {"email": email},
        {"$set": {"is_admin": True}}
    )
    return result.modified_count > 0

def demote_from_admin(email):
    """Demote user from admin via direct mongo update"""
    db = get_mongo_db()
    result = db.users.update_one(
        {"email": email},
        {"$set": {"is_admin": False}}
    )
    return result.modified_count > 0

def reset_user_to_free(email):
    """Reset user to FREE plan with no trial"""
    db = get_mongo_db()
    result = db.users.update_one(
        {"email": email},
        {
            "$set": {"plan": "FREE", "trialActive": False},
            "$unset": {"trialStartDate": "", "trialEndDate": "", "downgradedAt": "", "foundingHost": "", "notes": ""}
        }
    )
    return result.modified_count > 0

def cleanup_test_users(emails):
    """Delete test users from database"""
    db = get_mongo_db()
    for email in emails:
        db.users.delete_many({"email": email})
        db.beta_requests.delete_many({"email": email})
        print(f"   Cleaned up: {email}")

def login(email, password):
    """Login and return token"""
    try:
        resp = requests.post(f"{BASE_URL}/auth/login", json={"email": email, "password": password}, timeout=10)
        if resp.status_code == 200:
            return resp.json().get("token")
        return None
    except Exception as e:
        print(f"   Login error: {e}")
        return None

def register(email, password, name):
    """Register new user"""
    try:
        resp = requests.post(f"{BASE_URL}/auth/register", json={"email": email, "password": password, "name": name}, timeout=10)
        return resp
    except Exception as e:
        print(f"   Register error: {e}")
        return None

print("=" * 80)
print("STAYPILOT ADMIN/BETA FEATURES TEST SUITE")
print("=" * 80)
print()

# ============================================================================
# TEST 1: POST /api/beta-request now accepts `location` field
# ============================================================================
print("\n[TEST 1] POST /api/beta-request with location field")
try:
    resp = requests.post(f"{BASE_URL}/beta-request", json={
        "name": "Test User Croatia",
        "email": "testcroatia@example.com",
        "location": "Istria, Croatia",
        "plan": "PRO",
        "message": "Testing location field"
    }, timeout=10)
    
    log_test("POST /api/beta-request returns 200", resp.status_code == 200, f"Status: {resp.status_code}")
    
    if resp.status_code == 200:
        data = resp.json()
        log_test("Response includes request object", "request" in data)
        log_test("Location field preserved", data.get("request", {}).get("location") == "Istria, Croatia", 
                f"Location: {data.get('request', {}).get('location')}")
        log_test("Status defaults to NEW", data.get("request", {}).get("status") == "NEW",
                f"Status: {data.get('request', {}).get('status')}")
        log_test("Plan is PRO", data.get("request", {}).get("plan") == "PRO",
                f"Plan: {data.get('request', {}).get('plan')}")
except Exception as e:
    log_test("POST /api/beta-request with location", False, str(e))

# ============================================================================
# TEST 2: GET /api/founding-hosts/stats (PUBLIC, no auth)
# ============================================================================
print("\n[TEST 2] GET /api/founding-hosts/stats (public endpoint)")
try:
    resp = requests.get(f"{BASE_URL}/founding-hosts/stats", timeout=10)
    
    log_test("GET /api/founding-hosts/stats returns 200", resp.status_code == 200, f"Status: {resp.status_code}")
    
    if resp.status_code == 200:
        data = resp.json()
        log_test("Response includes limit field", "limit" in data, f"Data: {data}")
        log_test("Limit is 25", data.get("limit") == 25, f"Limit: {data.get('limit')}")
        log_test("Response includes approved count", "approved" in data, f"Approved: {data.get('approved')}")
        log_test("Response includes remaining count", "remaining" in data, f"Remaining: {data.get('remaining')}")
        log_test("Response includes full boolean", "full" in data, f"Full: {data.get('full')}")
        log_test("Remaining = limit - approved", 
                data.get("remaining") == max(0, data.get("limit", 0) - data.get("approved", 0)),
                f"Remaining: {data.get('remaining')}, Limit: {data.get('limit')}, Approved: {data.get('approved')}")
except Exception as e:
    log_test("GET /api/founding-hosts/stats", False, str(e))

# ============================================================================
# TEST 3: GET /api/auth/me auto-downgrades expired trials
# ============================================================================
print("\n[TEST 3] GET /api/auth/me auto-downgrades expired trials")
try:
    # First, login as freetest
    token = login(FREE_EMAIL, FREE_PASSWORD)
    log_test("Login as freetest", token is not None, f"Token: {'present' if token else 'missing'}")
    
    if token:
        # Manually set expired trial via mongo
        db = get_mongo_db()
        past_date = (datetime.now() - timedelta(days=5)).isoformat()
        db.users.update_one(
            {"email": FREE_EMAIL},
            {"$set": {
                "plan": "PRO",
                "trialActive": True,
                "trialEndDate": past_date
            }}
        )
        print(f"   Set expired trial: trialEndDate={past_date}")
        
        # Now call /auth/me - should auto-downgrade
        resp = requests.get(f"{BASE_URL}/auth/me", headers={"Authorization": f"Bearer {token}"}, timeout=10)
        log_test("GET /api/auth/me returns 200", resp.status_code == 200, f"Status: {resp.status_code}")
        
        if resp.status_code == 200:
            data = resp.json()
            user = data.get("user", {})
            log_test("User plan downgraded to FREE", user.get("plan") == "FREE", f"Plan: {user.get('plan')}")
            log_test("trialActive set to false", user.get("trialActive") == False, f"trialActive: {user.get('trialActive')}")
            log_test("downgradedAt timestamp set", "downgradedAt" in user, f"downgradedAt: {user.get('downgradedAt')}")
        
        # Reset user back to FREE
        reset_user_to_free(FREE_EMAIL)
        print("   Reset freetest to FREE plan")
except Exception as e:
    log_test("GET /api/auth/me auto-downgrade", False, str(e))

# ============================================================================
# PROMOTE FREETEST TO ADMIN FOR REMAINING TESTS
# ============================================================================
print("\n[SETUP] Promoting freetest to admin for admin endpoint tests")
promote_to_admin(FREE_EMAIL)
admin_token = login(FREE_EMAIL, FREE_PASSWORD)
log_test("Promoted freetest to admin", admin_token is not None)

# ============================================================================
# TEST 4: PUT /api/admin/beta-requests/:id (status APPROVED) - NEW USER
# ============================================================================
print("\n[TEST 4] PUT /api/admin/beta-requests/:id (APPROVED) - new user bob@example.com")
try:
    # Submit beta request as bob
    resp = requests.post(f"{BASE_URL}/beta-request", json={
        "name": "Bob Smith",
        "email": "bob@example.com",
        "plan": "PRO",
        "message": "Test approval flow"
    }, timeout=10)
    
    log_test("Submit beta request for bob", resp.status_code == 200)
    
    if resp.status_code == 200:
        bob_request_id = resp.json().get("request", {}).get("id")
        print(f"   Bob's beta request ID: {bob_request_id}")
        
        # Approve the request as admin
        resp = requests.put(
            f"{BASE_URL}/admin/beta-requests/{bob_request_id}",
            headers={"Authorization": f"Bearer {admin_token}"},
            json={"status": "APPROVED"},
            timeout=10
        )
        
        log_test("PUT /api/admin/beta-requests/:id returns 200", resp.status_code == 200, f"Status: {resp.status_code}")
        
        if resp.status_code == 200:
            data = resp.json()
            request = data.get("request", {})
            log_test("Status is APPROVED", request.get("status") == "APPROVED", f"Status: {request.get('status')}")
            log_test("decidedAt timestamp set", "decidedAt" in request, f"decidedAt: {request.get('decidedAt')}")
            log_test("decidedBy is admin email", request.get("decidedBy") == FREE_EMAIL, 
                    f"decidedBy: {request.get('decidedBy')}")
            log_test("upgraded is null (user doesn't exist yet)", data.get("upgraded") is None,
                    f"upgraded: {data.get('upgraded')}")
            log_test("pendingActivation flag set", request.get("pendingActivation") == True,
                    f"pendingActivation: {request.get('pendingActivation')}")
            log_test("trialStartDate set", "trialStartDate" in request, f"trialStartDate: {request.get('trialStartDate')}")
            log_test("trialEndDate set", "trialEndDate" in request, f"trialEndDate: {request.get('trialEndDate')}")
            
            # Now register bob - should auto-activate trial
            print("   Registering bob@example.com...")
            resp = register("bob@example.com", "bobpass123", "Bob Smith")
            log_test("Bob registration returns 200", resp.status_code == 200, f"Status: {resp.status_code}")
            
            if resp.status_code == 200:
                bob_data = resp.json()
                bob_user = bob_data.get("user", {})
                log_test("Bob auto-activated to PRO", bob_user.get("plan") == "PRO", f"Plan: {bob_user.get('plan')}")
                
                # Login as bob and check /auth/me
                bob_token = bob_data.get("token")
                if bob_token:
                    resp = requests.get(f"{BASE_URL}/auth/me", headers={"Authorization": f"Bearer {bob_token}"}, timeout=10)
                    if resp.status_code == 200:
                        bob_me = resp.json().get("user", {})
                        log_test("Bob foundingHost is true", bob_me.get("foundingHost") == True,
                                f"foundingHost: {bob_me.get('foundingHost')}")
                        log_test("Bob trialActive is true", bob_me.get("trialActive") == True,
                                f"trialActive: {bob_me.get('trialActive')}")
                        log_test("Bob trialEndDate set", "trialEndDate" in bob_me,
                                f"trialEndDate: {bob_me.get('trialEndDate')}")
        
        # Cleanup bob
        cleanup_test_users(["bob@example.com"])
except Exception as e:
    log_test("PUT /api/admin/beta-requests/:id (APPROVED) new user", False, str(e))

# ============================================================================
# TEST 5: PUT /api/admin/beta-requests/:id (APPROVED) - EXISTING USER
# ============================================================================
print("\n[TEST 5] PUT /api/admin/beta-requests/:id (APPROVED) - existing user freetest")
try:
    # Submit beta request for freetest
    resp = requests.post(f"{BASE_URL}/beta-request", json={
        "name": "Free Test",
        "email": FREE_EMAIL,
        "plan": "PRO",
        "message": "Test approval for existing user"
    }, timeout=10)
    
    log_test("Submit beta request for freetest", resp.status_code == 200)
    
    if resp.status_code == 200:
        freetest_request_id = resp.json().get("request", {}).get("id")
        print(f"   Freetest beta request ID: {freetest_request_id}")
        
        # Approve the request as admin
        resp = requests.put(
            f"{BASE_URL}/admin/beta-requests/{freetest_request_id}",
            headers={"Authorization": f"Bearer {admin_token}"},
            json={"status": "APPROVED"},
            timeout=10
        )
        
        log_test("PUT /api/admin/beta-requests/:id returns 200", resp.status_code == 200, f"Status: {resp.status_code}")
        
        if resp.status_code == 200:
            data = resp.json()
            upgraded = data.get("upgraded")
            log_test("upgraded object present", upgraded is not None, f"upgraded: {upgraded}")
            if upgraded:
                log_test("upgraded.email is freetest", upgraded.get("email") == FREE_EMAIL,
                        f"email: {upgraded.get('email')}")
                log_test("upgraded.plan is PRO", upgraded.get("plan") == "PRO",
                        f"plan: {upgraded.get('plan')}")
            
            # Check /auth/me for freetest
            resp = requests.get(f"{BASE_URL}/auth/me", headers={"Authorization": f"Bearer {admin_token}"}, timeout=10)
            if resp.status_code == 200:
                user = resp.json().get("user", {})
                log_test("Freetest plan is PRO", user.get("plan") == "PRO", f"Plan: {user.get('plan')}")
                log_test("Freetest trialActive is true", user.get("trialActive") == True,
                        f"trialActive: {user.get('trialActive')}")
                log_test("Freetest trialEndDate set", "trialEndDate" in user,
                        f"trialEndDate: {user.get('trialEndDate')}")
        
        # Cleanup: reset freetest to FREE and delete beta request
        reset_user_to_free(FREE_EMAIL)
        db = get_mongo_db()
        db.beta_requests.delete_one({"id": freetest_request_id})
        print("   Reset freetest to FREE and deleted beta request")
except Exception as e:
    log_test("PUT /api/admin/beta-requests/:id (APPROVED) existing user", False, str(e))

# ============================================================================
# TEST 6: PUT /api/admin/beta-requests/:id (REJECTED)
# ============================================================================
print("\n[TEST 6] PUT /api/admin/beta-requests/:id (REJECTED)")
try:
    # Submit beta request
    resp = requests.post(f"{BASE_URL}/beta-request", json={
        "name": "Rejected User",
        "email": "rejected@example.com",
        "plan": "PRO"
    }, timeout=10)
    
    if resp.status_code == 200:
        rejected_request_id = resp.json().get("request", {}).get("id")
        
        # Reject the request
        resp = requests.put(
            f"{BASE_URL}/admin/beta-requests/{rejected_request_id}",
            headers={"Authorization": f"Bearer {admin_token}"},
            json={"status": "REJECTED", "adminNotes": "Not a good fit"},
            timeout=10
        )
        
        log_test("PUT /api/admin/beta-requests/:id (REJECTED) returns 200", resp.status_code == 200)
        
        if resp.status_code == 200:
            data = resp.json()
            request = data.get("request", {})
            log_test("Status is REJECTED", request.get("status") == "REJECTED", f"Status: {request.get('status')}")
            log_test("decidedAt set", "decidedAt" in request)
            log_test("decidedBy set", request.get("decidedBy") == FREE_EMAIL)
            log_test("adminNotes preserved", request.get("adminNotes") == "Not a good fit",
                    f"adminNotes: {request.get('adminNotes')}")
            log_test("No user upgrade happened", data.get("upgraded") is None)
        
        # Cleanup
        db = get_mongo_db()
        db.beta_requests.delete_one({"id": rejected_request_id})
except Exception as e:
    log_test("PUT /api/admin/beta-requests/:id (REJECTED)", False, str(e))

# ============================================================================
# TEST 7: PUT /api/admin/users/:id with notes
# ============================================================================
print("\n[TEST 7] PUT /api/admin/users/:id with notes")
try:
    # Get freetest user ID
    resp = requests.get(f"{BASE_URL}/auth/me", headers={"Authorization": f"Bearer {admin_token}"}, timeout=10)
    if resp.status_code == 200:
        freetest_id = resp.json().get("user", {}).get("id")
        
        # Update notes
        resp = requests.put(
            f"{BASE_URL}/admin/users/{freetest_id}",
            headers={"Authorization": f"Bearer {admin_token}"},
            json={"notes": "active tester"},
            timeout=10
        )
        
        log_test("PUT /api/admin/users/:id (notes) returns 200", resp.status_code == 200, f"Status: {resp.status_code}")
        
        if resp.status_code == 200:
            data = resp.json()
            user = data.get("user", {})
            log_test("Notes field updated", user.get("notes") == "active tester", f"notes: {user.get('notes')}")
        
        # Verify via GET /api/admin/users
        resp = requests.get(f"{BASE_URL}/admin/users", headers={"Authorization": f"Bearer {admin_token}"}, timeout=10)
        if resp.status_code == 200:
            users = resp.json().get("users", [])
            freetest_user = next((u for u in users if u.get("id") == freetest_id), None)
            if freetest_user:
                log_test("Notes visible in admin/users list", freetest_user.get("notes") == "active tester",
                        f"notes: {freetest_user.get('notes')}")
        
        # Cleanup notes
        reset_user_to_free(FREE_EMAIL)
except Exception as e:
    log_test("PUT /api/admin/users/:id with notes", False, str(e))

# ============================================================================
# TEST 8: PUT /api/admin/users/:id with trialDays
# ============================================================================
print("\n[TEST 8] PUT /api/admin/users/:id with trialDays")
try:
    # Get freetest user ID
    resp = requests.get(f"{BASE_URL}/auth/me", headers={"Authorization": f"Bearer {admin_token}"}, timeout=10)
    if resp.status_code == 200:
        freetest_id = resp.json().get("user", {}).get("id")
        
        # Set 30-day trial
        resp = requests.put(
            f"{BASE_URL}/admin/users/{freetest_id}",
            headers={"Authorization": f"Bearer {admin_token}"},
            json={"plan": "PRO", "trialDays": 30},
            timeout=10
        )
        
        log_test("PUT /api/admin/users/:id (trialDays=30) returns 200", resp.status_code == 200)
        
        if resp.status_code == 200:
            data = resp.json()
            user = data.get("user", {})
            log_test("Plan is PRO", user.get("plan") == "PRO", f"plan: {user.get('plan')}")
            log_test("trialActive is true", user.get("trialActive") == True, f"trialActive: {user.get('trialActive')}")
            log_test("trialStartDate set", "trialStartDate" in user, f"trialStartDate: {user.get('trialStartDate')}")
            log_test("trialEndDate set", "trialEndDate" in user, f"trialEndDate: {user.get('trialEndDate')}")
            
            # Verify trialEndDate is ~30 days from now
            if "trialEndDate" in user:
                from datetime import timezone
                end_date = datetime.fromisoformat(user["trialEndDate"].replace("Z", "+00:00"))
                now = datetime.now(timezone.utc)
                days_diff = (end_date - now).days
                log_test("trialEndDate is ~30 days from now", 28 <= days_diff <= 31,
                        f"Days difference: {days_diff}")
        
        # Clear trial (trialDays=0)
        resp = requests.put(
            f"{BASE_URL}/admin/users/{freetest_id}",
            headers={"Authorization": f"Bearer {admin_token}"},
            json={"trialDays": 0},
            timeout=10
        )
        
        log_test("PUT /api/admin/users/:id (trialDays=0) returns 200", resp.status_code == 200)
        
        if resp.status_code == 200:
            data = resp.json()
            user = data.get("user", {})
            log_test("trialActive is false", user.get("trialActive") == False, f"trialActive: {user.get('trialActive')}")
            log_test("trialStartDate cleared", user.get("trialStartDate") is None,
                    f"trialStartDate: {user.get('trialStartDate')}")
            log_test("trialEndDate cleared", user.get("trialEndDate") is None,
                    f"trialEndDate: {user.get('trialEndDate')}")
        
        # Reset to FREE
        reset_user_to_free(FREE_EMAIL)
except Exception as e:
    log_test("PUT /api/admin/users/:id with trialDays", False, str(e))

# ============================================================================
# TEST 9: DELETE /api/admin/users/:id (cascade delete)
# ============================================================================
print("\n[TEST 9] DELETE /api/admin/users/:id (cascade delete)")
try:
    # Register a new user
    resp = register("deletetest@cleanup.com", "deletepass123", "Delete Test")
    log_test("Register deletetest user", resp.status_code == 200)
    
    if resp.status_code == 200:
        delete_token = resp.json().get("token")
        delete_user_id = resp.json().get("user", {}).get("id")
        
        # Create a property as deletetest
        resp = requests.post(
            f"{BASE_URL}/properties",
            headers={"Authorization": f"Bearer {delete_token}"},
            json={"name": "Test Property to Delete"},
            timeout=10
        )
        log_test("Create property as deletetest", resp.status_code == 200)
        
        property_id = None
        if resp.status_code == 200:
            property_id = resp.json().get("property", {}).get("id")
            print(f"   Created property ID: {property_id}")
        
        # Now delete the user as admin
        resp = requests.delete(
            f"{BASE_URL}/admin/users/{delete_user_id}",
            headers={"Authorization": f"Bearer {admin_token}"},
            timeout=10
        )
        
        log_test("DELETE /api/admin/users/:id returns 200", resp.status_code == 200, f"Status: {resp.status_code}")
        
        if resp.status_code == 200:
            data = resp.json()
            log_test("Response ok is true", data.get("ok") == True)
            log_test("Response includes deleted email", "deleted" in data, f"deleted: {data.get('deleted')}")
            
            summary = data.get("summary", {})
            log_test("Summary includes propertiesDeleted", "propertiesDeleted" in summary,
                    f"propertiesDeleted: {summary.get('propertiesDeleted')}")
            log_test("Summary includes eventsDeleted", "eventsDeleted" in summary,
                    f"eventsDeleted: {summary.get('eventsDeleted')}")
            log_test("Summary includes betaRequestsDeleted", "betaRequestsDeleted" in summary,
                    f"betaRequestsDeleted: {summary.get('betaRequestsDeleted')}")
            log_test("At least 1 property deleted", summary.get("propertiesDeleted", 0) >= 1,
                    f"propertiesDeleted: {summary.get('propertiesDeleted')}")
        
        # Verify user is gone
        resp = requests.get(f"{BASE_URL}/admin/users", headers={"Authorization": f"Bearer {admin_token}"}, timeout=10)
        if resp.status_code == 200:
            users = resp.json().get("users", [])
            user_exists = any(u.get("id") == delete_user_id for u in users)
            log_test("User deleted from admin/users list", not user_exists)
        
        # Verify property is gone (public endpoint should return 404)
        if property_id:
            resp = requests.get(f"{BASE_URL}/public/properties/{property_id}", timeout=10)
            log_test("Property deleted (404 on public fetch)", resp.status_code == 404,
                    f"Status: {resp.status_code}")
except Exception as e:
    log_test("DELETE /api/admin/users/:id (cascade)", False, str(e))

# ============================================================================
# TEST 10: DELETE /api/admin/users/:id self-protection
# ============================================================================
print("\n[TEST 10] DELETE /api/admin/users/:id self-protection")
try:
    # Get freetest user ID
    resp = requests.get(f"{BASE_URL}/auth/me", headers={"Authorization": f"Bearer {admin_token}"}, timeout=10)
    if resp.status_code == 200:
        freetest_id = resp.json().get("user", {}).get("id")
        
        # Try to delete own account
        resp = requests.delete(
            f"{BASE_URL}/admin/users/{freetest_id}",
            headers={"Authorization": f"Bearer {admin_token}"},
            timeout=10
        )
        
        log_test("DELETE own account returns 400", resp.status_code == 400, f"Status: {resp.status_code}")
        
        if resp.status_code == 400:
            data = resp.json()
            log_test("Error message mentions 'cannot delete your own account'",
                    "cannot delete your own account" in data.get("error", "").lower(),
                    f"Error: {data.get('error')}")
except Exception as e:
    log_test("DELETE /api/admin/users/:id self-protection", False, str(e))

# ============================================================================
# TEST 11: DELETE /api/admin/users/:id without admin auth
# ============================================================================
print("\n[TEST 11] DELETE /api/admin/users/:id without admin auth")
try:
    # Demote freetest temporarily
    demote_from_admin(FREE_EMAIL)
    non_admin_token = login(FREE_EMAIL, FREE_PASSWORD)
    
    # Try to delete a user without admin
    resp = requests.delete(
        f"{BASE_URL}/admin/users/fake-user-id",
        headers={"Authorization": f"Bearer {non_admin_token}"},
        timeout=10
    )
    
    log_test("DELETE without admin returns 403", resp.status_code == 403, f"Status: {resp.status_code}")
    
    # Try without auth at all
    resp = requests.delete(f"{BASE_URL}/admin/users/fake-user-id", timeout=10)
    log_test("DELETE without auth returns 401", resp.status_code == 401, f"Status: {resp.status_code}")
    
    # Re-promote for remaining tests
    promote_to_admin(FREE_EMAIL)
    admin_token = login(FREE_EMAIL, FREE_PASSWORD)
except Exception as e:
    log_test("DELETE /api/admin/users/:id without admin", False, str(e))

# ============================================================================
# TEST 12: DELETE /api/admin/beta-requests/:id
# ============================================================================
print("\n[TEST 12] DELETE /api/admin/beta-requests/:id")
try:
    # Create a beta request
    resp = requests.post(f"{BASE_URL}/beta-request", json={
        "name": "Delete Test",
        "email": "deletebeta@example.com",
        "plan": "PRO"
    }, timeout=10)
    
    if resp.status_code == 200:
        beta_id = resp.json().get("request", {}).get("id")
        
        # Delete as admin
        resp = requests.delete(
            f"{BASE_URL}/admin/beta-requests/{beta_id}",
            headers={"Authorization": f"Bearer {admin_token}"},
            timeout=10
        )
        
        log_test("DELETE /api/admin/beta-requests/:id returns 200", resp.status_code == 200)
        
        if resp.status_code == 200:
            data = resp.json()
            log_test("Response ok is true", data.get("ok") == True)
    
    # Try without admin auth
    demote_from_admin(FREE_EMAIL)
    non_admin_token = login(FREE_EMAIL, FREE_PASSWORD)
    
    resp = requests.delete(
        f"{BASE_URL}/admin/beta-requests/fake-id",
        headers={"Authorization": f"Bearer {non_admin_token}"},
        timeout=10
    )
    log_test("DELETE beta-request without admin returns 403", resp.status_code == 403, f"Status: {resp.status_code}")
    
    # Re-promote
    promote_to_admin(FREE_EMAIL)
    admin_token = login(FREE_EMAIL, FREE_PASSWORD)
except Exception as e:
    log_test("DELETE /api/admin/beta-requests/:id", False, str(e))

# ============================================================================
# TEST 13: Regression - GET /api/admin/users returns new fields
# ============================================================================
print("\n[TEST 13] Regression - GET /api/admin/users returns new fields")
try:
    resp = requests.get(f"{BASE_URL}/admin/users", headers={"Authorization": f"Bearer {admin_token}"}, timeout=10)
    
    log_test("GET /api/admin/users returns 200", resp.status_code == 200)
    
    if resp.status_code == 200:
        data = resp.json()
        users = data.get("users", [])
        log_test("Users array present", len(users) > 0, f"User count: {len(users)}")
        
        # Check if any user has the new fields (notes, foundingHost, trialEndDate, trialActive)
        # We'll check the structure is correct
        if users:
            sample_user = users[0]
            log_test("User has plan field", "plan" in sample_user)
            log_test("User has is_admin field", "is_admin" in sample_user)
            log_test("User has propertyCount field", "propertyCount" in sample_user)
            # New fields may not be present on all users, but structure should support them
            print(f"   Sample user fields: {list(sample_user.keys())}")
        
        stats = data.get("stats", {})
        log_test("Stats object present", stats is not None)
        if stats:
            log_test("Stats includes total", "total" in stats)
            log_test("Stats includes plan counts", "FREE" in stats and "PRO" in stats and "PREMIUM" in stats)
            log_test("Stats includes admins count", "admins" in stats)
            log_test("Stats includes totalProperties", "totalProperties" in stats)
except Exception as e:
    log_test("GET /api/admin/users regression", False, str(e))

# ============================================================================
# CLEANUP: Revert freetest to non-admin and FREE plan
# ============================================================================
print("\n[CLEANUP] Reverting freetest to non-admin and FREE plan")
demote_from_admin(FREE_EMAIL)
reset_user_to_free(FREE_EMAIL)
print("   ✅ Freetest reverted to: is_admin=false, plan=FREE, no trial")

# Cleanup any remaining test data
cleanup_test_users(["testcroatia@example.com", "rejected@example.com", "deletebeta@example.com"])

# ============================================================================
# SUMMARY
# ============================================================================
print("\n" + "=" * 80)
print("TEST SUMMARY")
print("=" * 80)
print(f"✅ Passed: {test_results['passed']}")
print(f"❌ Failed: {test_results['failed']}")
print()

if test_results['failed'] > 0:
    print("FAILED TESTS:")
    for error in test_results['errors']:
        print(f"  - {error}")
    print()

print("=" * 80)
print("All admin/beta feature tests completed!")
print("=" * 80)
