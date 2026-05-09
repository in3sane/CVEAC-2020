#!/usr/bin/env python3
"""
Beta Feedback Endpoints Test Suite
Tests POST /api/feedback and GET /api/admin/feedback
"""

import requests
import json
import base64
from pymongo import MongoClient

BASE_URL = "http://localhost:3000/api"
TEST_USER_EMAIL = "freetest@staypilot.app"
TEST_USER_PASSWORD = "test1234"

# MongoDB connection
MONGO_URL = "mongodb://localhost:27017"
DB_NAME = "staypilot"

def get_mongo_client():
    return MongoClient(MONGO_URL)

def promote_to_admin(email):
    """Promote user to admin"""
    client = get_mongo_client()
    db = client[DB_NAME]
    result = db.users.update_one(
        {'email': email},
        {'$set': {'is_admin': True}}
    )
    client.close()
    return result.modified_count > 0

def demote_from_admin(email):
    """Demote user from admin"""
    client = get_mongo_client()
    db = client[DB_NAME]
    result = db.users.update_one(
        {'email': email},
        {'$set': {'is_admin': False}}
    )
    client.close()
    return result.modified_count > 0

def login(email, password):
    """Login and return token"""
    response = requests.post(f"{BASE_URL}/auth/login", json={
        "email": email,
        "password": password
    })
    if response.status_code == 200:
        return response.json().get('token')
    return None

def create_base64_image():
    """Create a small valid base64 image data URL"""
    # 1x1 red pixel PNG
    png_bytes = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==')
    return f"data:image/png;base64,{base64.b64encode(png_bytes).decode()}"

print("=" * 80)
print("BETA FEEDBACK ENDPOINTS TEST SUITE")
print("=" * 80)

# Test 1: POST /api/feedback without auth → 401
print("\n[TEST 1] POST /api/feedback without auth → 401")
try:
    response = requests.post(f"{BASE_URL}/feedback", json={
        "likes": "Great app!"
    })
    assert response.status_code == 401, f"Expected 401, got {response.status_code}"
    assert "error" in response.json(), "Expected error message"
    print("✅ PASS: Returns 401 without auth")
except AssertionError as e:
    print(f"❌ FAIL: {e}")
except Exception as e:
    print(f"❌ ERROR: {e}")

# Login to get token
print("\n[TEST 9 - Regression] POST /api/auth/login for freetest")
try:
    token = login(TEST_USER_EMAIL, TEST_USER_PASSWORD)
    assert token is not None, "Login failed"
    print(f"✅ PASS: Login successful, token obtained")
except AssertionError as e:
    print(f"❌ FAIL: {e}")
    exit(1)
except Exception as e:
    print(f"❌ ERROR: {e}")
    exit(1)

headers = {"Authorization": f"Bearer {token}"}

# Test 2: POST /api/feedback with empty body → 400
print("\n[TEST 2] POST /api/feedback with empty body → 400")
try:
    response = requests.post(f"{BASE_URL}/feedback", json={}, headers=headers)
    assert response.status_code == 400, f"Expected 400, got {response.status_code}"
    data = response.json()
    assert "error" in data, "Expected error message"
    assert "at least one question" in data["error"].lower(), f"Expected 'at least one question' in error, got: {data['error']}"
    print("✅ PASS: Returns 400 with correct error message")
except AssertionError as e:
    print(f"❌ FAIL: {e}")
except Exception as e:
    print(f"❌ ERROR: {e}")

# Test 3: POST /api/feedback with only likes → 200
print("\n[TEST 3] POST /api/feedback with only likes → 200")
try:
    response = requests.post(f"{BASE_URL}/feedback", json={
        "likes": "I love the AI concierge feature! It's super helpful for guests."
    }, headers=headers)
    assert response.status_code == 200, f"Expected 200, got {response.status_code}"
    data = response.json()
    assert data.get("ok") is True, "Expected ok: true"
    assert "feedback" in data, "Expected feedback object"
    feedback = data["feedback"]
    assert "id" in feedback, "Expected id field"
    assert "userId" in feedback, "Expected userId field"
    assert "userEmail" in feedback, "Expected userEmail field"
    assert feedback["userEmail"] == TEST_USER_EMAIL, f"Expected email {TEST_USER_EMAIL}, got {feedback['userEmail']}"
    assert "plan" in feedback, "Expected plan field"
    assert feedback["plan"] == "FREE", f"Expected plan FREE, got {feedback['plan']}"
    assert feedback["likes"] == "I love the AI concierge feature! It's super helpful for guests.", "Likes content mismatch"
    assert feedback["screenshot"] is None, "Expected screenshot to be null"
    print(f"✅ PASS: Feedback created with id={feedback['id']}, userId={feedback['userId']}, plan={feedback['plan']}")
except AssertionError as e:
    print(f"❌ FAIL: {e}")
except Exception as e:
    print(f"❌ ERROR: {e}")

# Test 4: POST /api/feedback with all 3 fields + valid base64 image screenshot → 200
print("\n[TEST 4] POST /api/feedback with all 3 fields + valid screenshot → 200")
try:
    image_data_url = create_base64_image()
    response = requests.post(f"{BASE_URL}/feedback", json={
        "likes": "The property editor is intuitive",
        "confusing": "The analytics tab could use better labels",
        "wishlist": "Would love to see bulk property import",
        "screenshot": image_data_url
    }, headers=headers)
    assert response.status_code == 200, f"Expected 200, got {response.status_code}"
    data = response.json()
    assert data.get("ok") is True, "Expected ok: true"
    feedback = data["feedback"]
    assert feedback["likes"] == "The property editor is intuitive", "Likes mismatch"
    assert feedback["confusing"] == "The analytics tab could use better labels", "Confusing mismatch"
    assert feedback["wishlist"] == "Would love to see bulk property import", "Wishlist mismatch"
    assert feedback["screenshot"] == "[stored]", f"Expected screenshot '[stored]', got {feedback['screenshot']}"
    print(f"✅ PASS: Feedback with all fields + screenshot created, screenshot=[stored]")
except AssertionError as e:
    print(f"❌ FAIL: {e}")
except Exception as e:
    print(f"❌ ERROR: {e}")

# Test 5: POST /api/feedback with non-image screenshot string → screenshot dropped to null
print("\n[TEST 5] POST /api/feedback with non-image screenshot → screenshot=null")
try:
    response = requests.post(f"{BASE_URL}/feedback", json={
        "likes": "Great overall experience",
        "screenshot": "not-a-valid-image-data-url"
    }, headers=headers)
    assert response.status_code == 200, f"Expected 200, got {response.status_code}"
    data = response.json()
    assert data.get("ok") is True, "Expected ok: true"
    feedback = data["feedback"]
    assert feedback["screenshot"] is None, f"Expected screenshot null, got {feedback['screenshot']}"
    print(f"✅ PASS: Non-image screenshot dropped to null")
except AssertionError as e:
    print(f"❌ FAIL: {e}")
except Exception as e:
    print(f"❌ ERROR: {e}")

# Test 6: GET /api/admin/feedback without auth → 401
print("\n[TEST 6] GET /api/admin/feedback without auth → 401")
try:
    response = requests.get(f"{BASE_URL}/admin/feedback")
    assert response.status_code == 401, f"Expected 401, got {response.status_code}"
    assert "error" in response.json(), "Expected error message"
    print("✅ PASS: Returns 401 without auth")
except AssertionError as e:
    print(f"❌ FAIL: {e}")
except Exception as e:
    print(f"❌ ERROR: {e}")

# Test 7: GET /api/admin/feedback with non-admin token → 403
print("\n[TEST 7] GET /api/admin/feedback with non-admin token → 403")
try:
    response = requests.get(f"{BASE_URL}/admin/feedback", headers=headers)
    assert response.status_code == 403, f"Expected 403, got {response.status_code}"
    data = response.json()
    assert "error" in data, "Expected error message"
    assert "admin" in data["error"].lower(), f"Expected 'admin' in error message, got: {data['error']}"
    print("✅ PASS: Returns 403 for non-admin user")
except AssertionError as e:
    print(f"❌ FAIL: {e}")
except Exception as e:
    print(f"❌ ERROR: {e}")

# Test 8: Promote to admin, test GET /api/admin/feedback → 200
print("\n[TEST 8] Promote freetest to admin and GET /api/admin/feedback → 200")
try:
    # Promote to admin
    promoted = promote_to_admin(TEST_USER_EMAIL)
    print(f"   Promoted {TEST_USER_EMAIL} to admin")
    
    # Get new token (admin status should be reflected)
    admin_token = login(TEST_USER_EMAIL, TEST_USER_PASSWORD)
    assert admin_token is not None, "Admin login failed"
    admin_headers = {"Authorization": f"Bearer {admin_token}"}
    
    # Test admin endpoint
    response = requests.get(f"{BASE_URL}/admin/feedback", headers=admin_headers)
    assert response.status_code == 200, f"Expected 200, got {response.status_code}"
    data = response.json()
    assert "feedback" in data, "Expected feedback array"
    assert "count" in data, "Expected count field"
    assert isinstance(data["feedback"], list), "Expected feedback to be array"
    assert data["count"] == len(data["feedback"]), "Count mismatch"
    
    # Verify feedback entries are sorted by createdAt desc
    if len(data["feedback"]) > 1:
        for i in range(len(data["feedback"]) - 1):
            current = data["feedback"][i]["createdAt"]
            next_item = data["feedback"][i + 1]["createdAt"]
            assert current >= next_item, f"Feedback not sorted desc by createdAt: {current} < {next_item}"
    
    # Verify enrichment (user + propertyCount fields)
    if len(data["feedback"]) > 0:
        first_feedback = data["feedback"][0]
        assert "user" in first_feedback, "Expected user field in feedback"
        assert "propertyCount" in first_feedback, "Expected propertyCount field in feedback"
        if first_feedback["user"]:
            assert "email" in first_feedback["user"], "Expected email in user object"
            assert "plan" in first_feedback["user"], "Expected plan in user object"
    
    print(f"✅ PASS: Admin endpoint returns {data['count']} feedback entries, sorted desc, with user + propertyCount enrichment")
    
    # Demote back to non-admin
    demoted = demote_from_admin(TEST_USER_EMAIL)
    print(f"   Demoted {TEST_USER_EMAIL} from admin")
    
except AssertionError as e:
    print(f"❌ FAIL: {e}")
    # Ensure cleanup
    demote_from_admin(TEST_USER_EMAIL)
except Exception as e:
    print(f"❌ ERROR: {e}")
    # Ensure cleanup
    demote_from_admin(TEST_USER_EMAIL)

print("\n" + "=" * 80)
print("BETA FEEDBACK ENDPOINTS TEST SUITE COMPLETE")
print("=" * 80)
