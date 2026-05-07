#!/usr/bin/env python3
"""
StayPilot Backend API Test Suite
Tests all backend endpoints with proper authentication and multi-tenant boundaries
"""

import requests
import json
import time
import sys
from typing import Dict, Optional

# Base URL from environment
BASE_URL = "https://stay-assistant-3.preview.emergentagent.com/api"

class TestRunner:
    def __init__(self):
        self.passed = 0
        self.failed = 0
        self.host1_token = None
        self.host2_token = None
        self.host1_property_id = None
        self.host2_property_id = None
        self.session_id = None
        
    def log(self, message: str, level: str = "INFO"):
        """Log test messages"""
        print(f"[{level}] {message}")
        
    def assert_status(self, response: requests.Response, expected: int, test_name: str):
        """Assert response status code"""
        if response.status_code == expected:
            self.passed += 1
            self.log(f"✅ PASS: {test_name} (status {response.status_code})", "PASS")
            return True
        else:
            self.failed += 1
            self.log(f"❌ FAIL: {test_name}", "FAIL")
            self.log(f"   Expected status: {expected}, Got: {response.status_code}", "FAIL")
            self.log(f"   Response: {response.text[:500]}", "FAIL")
            return False
            
    def assert_field(self, data: dict, field: str, test_name: str):
        """Assert field exists in response"""
        if field in data:
            self.passed += 1
            self.log(f"✅ PASS: {test_name} - field '{field}' exists", "PASS")
            return True
        else:
            self.failed += 1
            self.log(f"❌ FAIL: {test_name} - field '{field}' missing", "FAIL")
            self.log(f"   Response data: {json.dumps(data, indent=2)[:500]}", "FAIL")
            return False
            
    def assert_not_field(self, data: dict, field: str, test_name: str):
        """Assert field does NOT exist in response"""
        if field not in data:
            self.passed += 1
            self.log(f"✅ PASS: {test_name} - field '{field}' correctly excluded", "PASS")
            return True
        else:
            self.failed += 1
            self.log(f"❌ FAIL: {test_name} - field '{field}' should not be present", "FAIL")
            return False
            
    def assert_value(self, actual, expected, test_name: str):
        """Assert value matches expected"""
        if actual == expected:
            self.passed += 1
            self.log(f"✅ PASS: {test_name} - value matches", "PASS")
            return True
        else:
            self.failed += 1
            self.log(f"❌ FAIL: {test_name}", "FAIL")
            self.log(f"   Expected: {expected}, Got: {actual}", "FAIL")
            return False
            
    def assert_non_empty(self, value, test_name: str):
        """Assert value is non-empty"""
        if value and len(str(value).strip()) > 0:
            self.passed += 1
            self.log(f"✅ PASS: {test_name} - value is non-empty", "PASS")
            return True
        else:
            self.failed += 1
            self.log(f"❌ FAIL: {test_name} - value is empty", "FAIL")
            return False

    def test_health(self):
        """Test health endpoint"""
        self.log("\n=== Testing Health Endpoint ===")
        try:
            response = requests.get(f"{BASE_URL}/health", timeout=10)
            if self.assert_status(response, 200, "GET /api/health"):
                data = response.json()
                self.assert_field(data, "ok", "Health check response")
        except Exception as e:
            self.failed += 1
            self.log(f"❌ FAIL: Health check - {str(e)}", "FAIL")

    def test_auth_register(self):
        """Test user registration"""
        self.log("\n=== Testing Auth Registration ===")
        
        # Test successful registration for host 1
        timestamp = int(time.time())
        email1 = f"host1_{timestamp}@staypilot.test"
        try:
            response = requests.post(
                f"{BASE_URL}/auth/register",
                json={"email": email1, "password": "SecurePass123!", "name": "Test Host 1"},
                timeout=10
            )
            if self.assert_status(response, 200, "POST /api/auth/register - Host 1"):
                data = response.json()
                if self.assert_field(data, "token", "Register response has token"):
                    self.host1_token = data["token"]
                if self.assert_field(data, "user", "Register response has user"):
                    user = data["user"]
                    self.assert_field(user, "id", "User has id")
                    self.assert_field(user, "email", "User has email")
                    self.assert_field(user, "name", "User has name")
                    self.assert_not_field(user, "password", "User password not exposed")
        except Exception as e:
            self.failed += 1
            self.log(f"❌ FAIL: Register Host 1 - {str(e)}", "FAIL")
            
        # Test successful registration for host 2 (for multi-tenant testing)
        email2 = f"host2_{timestamp}@staypilot.test"
        try:
            response = requests.post(
                f"{BASE_URL}/auth/register",
                json={"email": email2, "password": "SecurePass456!", "name": "Test Host 2"},
                timeout=10
            )
            if self.assert_status(response, 200, "POST /api/auth/register - Host 2"):
                data = response.json()
                if "token" in data:
                    self.host2_token = data["token"]
        except Exception as e:
            self.failed += 1
            self.log(f"❌ FAIL: Register Host 2 - {str(e)}", "FAIL")
            
        # Test duplicate email
        try:
            response = requests.post(
                f"{BASE_URL}/auth/register",
                json={"email": email1, "password": "AnotherPass123!", "name": "Duplicate"},
                timeout=10
            )
            self.assert_status(response, 409, "POST /api/auth/register - Duplicate email returns 409")
        except Exception as e:
            self.failed += 1
            self.log(f"❌ FAIL: Duplicate email test - {str(e)}", "FAIL")

    def test_auth_login(self):
        """Test user login"""
        self.log("\n=== Testing Auth Login ===")
        
        # First register a user
        timestamp = int(time.time())
        email = f"logintest_{timestamp}@staypilot.test"
        password = "LoginPass123!"
        
        try:
            requests.post(
                f"{BASE_URL}/auth/register",
                json={"email": email, "password": password, "name": "Login Test"},
                timeout=10
            )
            
            # Test successful login
            response = requests.post(
                f"{BASE_URL}/auth/login",
                json={"email": email, "password": password},
                timeout=10
            )
            if self.assert_status(response, 200, "POST /api/auth/login - Valid credentials"):
                data = response.json()
                self.assert_field(data, "token", "Login response has token")
                self.assert_field(data, "user", "Login response has user")
                
            # Test wrong password
            response = requests.post(
                f"{BASE_URL}/auth/login",
                json={"email": email, "password": "WrongPassword123!"},
                timeout=10
            )
            self.assert_status(response, 401, "POST /api/auth/login - Wrong password returns 401")
            
        except Exception as e:
            self.failed += 1
            self.log(f"❌ FAIL: Login test - {str(e)}", "FAIL")

    def test_auth_me(self):
        """Test /auth/me endpoint"""
        self.log("\n=== Testing Auth Me Endpoint ===")
        
        if not self.host1_token:
            self.log("⚠️  Skipping /auth/me test - no token available", "WARN")
            return
            
        try:
            # Test with valid token
            response = requests.get(
                f"{BASE_URL}/auth/me",
                headers={"Authorization": f"Bearer {self.host1_token}"},
                timeout=10
            )
            if self.assert_status(response, 200, "GET /api/auth/me - Valid token"):
                data = response.json()
                if self.assert_field(data, "user", "Auth me response has user"):
                    user = data["user"]
                    self.assert_field(user, "id", "User has id")
                    self.assert_field(user, "email", "User has email")
                    self.assert_not_field(user, "password", "Password not exposed in /auth/me")
                    
            # Test without token
            response = requests.get(f"{BASE_URL}/auth/me", timeout=10)
            self.assert_status(response, 401, "GET /api/auth/me - No token returns 401")
            
            # Test with invalid token
            response = requests.get(
                f"{BASE_URL}/auth/me",
                headers={"Authorization": "Bearer invalid_token_xyz"},
                timeout=10
            )
            self.assert_status(response, 401, "GET /api/auth/me - Invalid token returns 401")
            
        except Exception as e:
            self.failed += 1
            self.log(f"❌ FAIL: Auth me test - {str(e)}", "FAIL")

    def test_property_crud(self):
        """Test property CRUD operations"""
        self.log("\n=== Testing Property CRUD ===")
        
        if not self.host1_token or not self.host2_token:
            self.log("⚠️  Skipping property CRUD - tokens not available", "WARN")
            return
            
        # Test CREATE property for host 1
        try:
            response = requests.post(
                f"{BASE_URL}/properties",
                headers={"Authorization": f"Bearer {self.host1_token}"},
                json={"name": "Beachfront Villa"},
                timeout=10
            )
            if self.assert_status(response, 200, "POST /api/properties - Create property"):
                data = response.json()
                if self.assert_field(data, "property", "Create response has property"):
                    prop = data["property"]
                    self.assert_field(prop, "id", "Property has id")
                    self.assert_field(prop, "slug", "Property has slug")
                    self.assert_field(prop, "hostId", "Property has hostId")
                    self.assert_field(prop, "name", "Property has name")
                    if "id" in prop:
                        self.host1_property_id = prop["id"]
        except Exception as e:
            self.failed += 1
            self.log(f"❌ FAIL: Create property - {str(e)}", "FAIL")
            
        # Test CREATE property for host 2
        try:
            response = requests.post(
                f"{BASE_URL}/properties",
                headers={"Authorization": f"Bearer {self.host2_token}"},
                json={"name": "Mountain Cabin"},
                timeout=10
            )
            if self.assert_status(response, 200, "POST /api/properties - Create property Host 2"):
                data = response.json()
                if "property" in data and "id" in data["property"]:
                    self.host2_property_id = data["property"]["id"]
        except Exception as e:
            self.failed += 1
            self.log(f"❌ FAIL: Create property Host 2 - {str(e)}", "FAIL")
            
        if not self.host1_property_id:
            self.log("⚠️  Skipping remaining property tests - no property created", "WARN")
            return
            
        # Test UPDATE property
        try:
            update_data = {
                "description": "Beautiful beachfront property with stunning views",
                "location": {
                    "address": "123 Beach Road",
                    "city": "Miami",
                    "country": "USA",
                    "lat": 25.7617,
                    "lng": -80.1918
                },
                "wifi": {
                    "ssid": "BeachVilla_Guest",
                    "password": "Welcome2024!"
                },
                "checkIn": "3:00 PM",
                "checkOut": "11:00 AM",
                "houseRules": "No smoking, No parties",
                "parking": "Free parking available in driveway",
                "appliances": [
                    {"title": "Coffee Maker", "instructions": "Use filtered water, press brew button"}
                ],
                "emergencyContacts": [
                    {"name": "Property Manager", "phone": "+1-555-0100"}
                ],
                "faq": [
                    {"q": "Where is the thermostat?", "a": "In the hallway near the bedroom"}
                ],
                "recommendations": {
                    "restaurants": [
                        {"name": "Ocean Grill", "description": "Fresh seafood", "address": "456 Ocean Ave"}
                    ],
                    "beaches": [],
                    "bars": [],
                    "attractions": [],
                    "activities": [],
                    "shops": [],
                    "nightlife": [],
                    "hiddenGems": []
                }
            }
            response = requests.put(
                f"{BASE_URL}/properties/{self.host1_property_id}",
                headers={"Authorization": f"Bearer {self.host1_token}"},
                json=update_data,
                timeout=10
            )
            if self.assert_status(response, 200, "PUT /api/properties/:id - Update property"):
                data = response.json()
                if self.assert_field(data, "property", "Update response has property"):
                    prop = data["property"]
                    self.assert_value(prop.get("description"), update_data["description"], "Description updated")
                    self.assert_value(prop.get("wifi", {}).get("ssid"), "BeachVilla_Guest", "WiFi SSID updated")
        except Exception as e:
            self.failed += 1
            self.log(f"❌ FAIL: Update property - {str(e)}", "FAIL")
            
        # Test GET all properties (should only return host's own)
        try:
            response = requests.get(
                f"{BASE_URL}/properties",
                headers={"Authorization": f"Bearer {self.host1_token}"},
                timeout=10
            )
            if self.assert_status(response, 200, "GET /api/properties - List properties"):
                data = response.json()
                if self.assert_field(data, "properties", "List response has properties"):
                    props = data["properties"]
                    # Should only see host1's properties
                    if len(props) > 0:
                        self.log(f"✅ PASS: Host 1 sees {len(props)} property(ies)", "PASS")
                        self.passed += 1
                        # Verify host2's property is NOT in the list
                        if self.host2_property_id:
                            host2_in_list = any(p.get("id") == self.host2_property_id for p in props)
                            if not host2_in_list:
                                self.log("✅ PASS: Multi-tenant boundary - Host 1 cannot see Host 2's property", "PASS")
                                self.passed += 1
                            else:
                                self.log("❌ FAIL: Multi-tenant boundary violated - Host 1 can see Host 2's property", "FAIL")
                                self.failed += 1
        except Exception as e:
            self.failed += 1
            self.log(f"❌ FAIL: List properties - {str(e)}", "FAIL")
            
        # Test GET single property (own)
        try:
            response = requests.get(
                f"{BASE_URL}/properties/{self.host1_property_id}",
                headers={"Authorization": f"Bearer {self.host1_token}"},
                timeout=10
            )
            if self.assert_status(response, 200, "GET /api/properties/:id - Get own property"):
                data = response.json()
                self.assert_field(data, "property", "Get response has property")
        except Exception as e:
            self.failed += 1
            self.log(f"❌ FAIL: Get own property - {str(e)}", "FAIL")
            
        # Test GET another host's property (should fail)
        if self.host2_property_id:
            try:
                response = requests.get(
                    f"{BASE_URL}/properties/{self.host2_property_id}",
                    headers={"Authorization": f"Bearer {self.host1_token}"},
                    timeout=10
                )
                self.assert_status(response, 404, "GET /api/properties/:id - Cannot access other host's property")
            except Exception as e:
                self.failed += 1
                self.log(f"❌ FAIL: Multi-tenant boundary test - {str(e)}", "FAIL")

    def test_public_endpoints(self):
        """Test public guest endpoints"""
        self.log("\n=== Testing Public Guest Endpoints ===")
        
        if not self.host1_property_id:
            self.log("⚠️  Skipping public endpoints - no property available", "WARN")
            return
            
        # Test GET public property (no auth)
        try:
            response = requests.get(
                f"{BASE_URL}/public/properties/{self.host1_property_id}",
                timeout=10
            )
            if self.assert_status(response, 200, "GET /api/public/properties/:id - Public access"):
                data = response.json()
                if self.assert_field(data, "property", "Public response has property"):
                    prop = data["property"]
                    self.assert_field(prop, "id", "Public property has id")
                    self.assert_field(prop, "name", "Public property has name")
                    self.assert_not_field(prop, "hostId", "Public property does NOT expose hostId")
        except Exception as e:
            self.failed += 1
            self.log(f"❌ FAIL: Public property access - {str(e)}", "FAIL")
            
        # Test GET non-existent property
        try:
            response = requests.get(
                f"{BASE_URL}/public/properties/00000000-0000-0000-0000-000000000000",
                timeout=10
            )
            self.assert_status(response, 404, "GET /api/public/properties/:id - Non-existent returns 404")
        except Exception as e:
            self.failed += 1
            self.log(f"❌ FAIL: Non-existent property test - {str(e)}", "FAIL")
            
        # Test POST event (scan)
        try:
            response = requests.post(
                f"{BASE_URL}/public/properties/{self.host1_property_id}/event",
                json={"type": "scan"},
                timeout=10
            )
            if self.assert_status(response, 200, "POST /api/public/properties/:id/event - Log scan event"):
                data = response.json()
                self.assert_field(data, "ok", "Event response has ok field")
        except Exception as e:
            self.failed += 1
            self.log(f"❌ FAIL: Log event - {str(e)}", "FAIL")

    def test_ai_concierge(self):
        """Test AI concierge endpoint"""
        self.log("\n=== Testing AI Concierge ===")
        
        if not self.host1_property_id:
            self.log("⚠️  Skipping AI concierge - no property available", "WARN")
            return
            
        # Test first message (WiFi password question)
        try:
            self.log("Sending first concierge query (may take 5-15 seconds)...", "INFO")
            response = requests.post(
                f"{BASE_URL}/public/properties/{self.host1_property_id}/concierge",
                json={"message": "What is the WiFi password?"},
                timeout=30
            )
            if self.assert_status(response, 200, "POST /api/public/properties/:id/concierge - First query"):
                data = response.json()
                if self.assert_field(data, "sessionId", "Concierge response has sessionId"):
                    self.session_id = data["sessionId"]
                if self.assert_field(data, "answer", "Concierge response has answer"):
                    answer = data["answer"]
                    if self.assert_non_empty(answer, "Concierge answer is non-empty"):
                        # Check if answer mentions the WiFi password
                        if "Welcome2024" in answer or "BeachVilla_Guest" in answer:
                            self.log("✅ PASS: Concierge answer mentions WiFi credentials", "PASS")
                            self.passed += 1
                        else:
                            self.log(f"⚠️  WARNING: Answer may not contain WiFi info: {answer[:200]}", "WARN")
        except Exception as e:
            self.failed += 1
            self.log(f"❌ FAIL: AI concierge first query - {str(e)}", "FAIL")
            
        # Test follow-up message (multi-turn context)
        if self.session_id:
            try:
                self.log("Sending follow-up concierge query (may take 5-15 seconds)...", "INFO")
                response = requests.post(
                    f"{BASE_URL}/public/properties/{self.host1_property_id}/concierge",
                    json={"sessionId": self.session_id, "message": "And recommend a restaurant"},
                    timeout=30
                )
                if self.assert_status(response, 200, "POST /api/public/properties/:id/concierge - Follow-up query"):
                    data = response.json()
                    if self.assert_field(data, "answer", "Follow-up response has answer"):
                        answer = data["answer"]
                        if self.assert_non_empty(answer, "Follow-up answer is non-empty"):
                            # Check if answer mentions the restaurant recommendation
                            if "Ocean Grill" in answer or "seafood" in answer.lower():
                                self.log("✅ PASS: Concierge answer mentions restaurant recommendation", "PASS")
                                self.passed += 1
                            else:
                                self.log(f"⚠️  WARNING: Answer may not contain restaurant info: {answer[:200]}", "WARN")
            except Exception as e:
                self.failed += 1
                self.log(f"❌ FAIL: AI concierge follow-up query - {str(e)}", "FAIL")
                
        # Test empty message
        try:
            response = requests.post(
                f"{BASE_URL}/public/properties/{self.host1_property_id}/concierge",
                json={"message": ""},
                timeout=10
            )
            self.assert_status(response, 400, "POST /api/public/properties/:id/concierge - Empty message returns 400")
        except Exception as e:
            self.failed += 1
            self.log(f"❌ FAIL: Empty message test - {str(e)}", "FAIL")

    def test_analytics(self):
        """Test analytics endpoint"""
        self.log("\n=== Testing Analytics ===")
        
        if not self.host1_token or not self.host1_property_id:
            self.log("⚠️  Skipping analytics - token or property not available", "WARN")
            return
            
        # Test GET analytics for own property
        try:
            response = requests.get(
                f"{BASE_URL}/analytics/{self.host1_property_id}",
                headers={"Authorization": f"Bearer {self.host1_token}"},
                timeout=10
            )
            if self.assert_status(response, 200, "GET /api/analytics/:propertyId - Get analytics"):
                data = response.json()
                if self.assert_field(data, "counts", "Analytics has counts"):
                    counts = data["counts"]
                    # Should have scan and concierge_query events
                    if "scan" in counts:
                        self.log(f"✅ PASS: Analytics shows {counts['scan']} scan event(s)", "PASS")
                        self.passed += 1
                    if "concierge_query" in counts:
                        self.log(f"✅ PASS: Analytics shows {counts['concierge_query']} concierge query(ies)", "PASS")
                        self.passed += 1
                        
                if self.assert_field(data, "last7Days", "Analytics has last7Days"):
                    last7 = data["last7Days"]
                    if len(last7) == 7:
                        self.log("✅ PASS: last7Days has 7 entries", "PASS")
                        self.passed += 1
                    else:
                        self.log(f"❌ FAIL: last7Days should have 7 entries, got {len(last7)}", "FAIL")
                        self.failed += 1
                        
                self.assert_field(data, "totalEvents", "Analytics has totalEvents")
        except Exception as e:
            self.failed += 1
            self.log(f"❌ FAIL: Get analytics - {str(e)}", "FAIL")
            
        # Test analytics for another host's property (should fail)
        if self.host2_property_id:
            try:
                response = requests.get(
                    f"{BASE_URL}/analytics/{self.host2_property_id}",
                    headers={"Authorization": f"Bearer {self.host1_token}"},
                    timeout=10
                )
                self.assert_status(response, 404, "GET /api/analytics/:propertyId - Cannot access other host's analytics")
            except Exception as e:
                self.failed += 1
                self.log(f"❌ FAIL: Analytics multi-tenant test - {str(e)}", "FAIL")

    def test_delete_property(self):
        """Test property deletion"""
        self.log("\n=== Testing Property Deletion ===")
        
        if not self.host1_token or not self.host1_property_id:
            self.log("⚠️  Skipping delete test - token or property not available", "WARN")
            return
            
        # Test DELETE own property
        try:
            response = requests.delete(
                f"{BASE_URL}/properties/{self.host1_property_id}",
                headers={"Authorization": f"Bearer {self.host1_token}"},
                timeout=10
            )
            if self.assert_status(response, 200, "DELETE /api/properties/:id - Delete own property"):
                data = response.json()
                self.assert_field(data, "ok", "Delete response has ok field")
        except Exception as e:
            self.failed += 1
            self.log(f"❌ FAIL: Delete property - {str(e)}", "FAIL")
            
        # Test DELETE another host's property (should fail)
        if self.host2_property_id:
            try:
                response = requests.delete(
                    f"{BASE_URL}/properties/{self.host2_property_id}",
                    headers={"Authorization": f"Bearer {self.host1_token}"},
                    timeout=10
                )
                self.assert_status(response, 404, "DELETE /api/properties/:id - Cannot delete other host's property")
            except Exception as e:
                self.failed += 1
                self.log(f"❌ FAIL: Delete multi-tenant test - {str(e)}", "FAIL")

    def run_all_tests(self):
        """Run all test suites"""
        self.log("=" * 80)
        self.log("StayPilot Backend API Test Suite")
        self.log(f"Base URL: {BASE_URL}")
        self.log("=" * 80)
        
        # Run tests in order
        self.test_health()
        self.test_auth_register()
        self.test_auth_login()
        self.test_auth_me()
        self.test_property_crud()
        self.test_public_endpoints()
        self.test_ai_concierge()
        self.test_analytics()
        self.test_delete_property()
        
        # Print summary
        self.log("\n" + "=" * 80)
        self.log("TEST SUMMARY")
        self.log("=" * 80)
        self.log(f"✅ PASSED: {self.passed}")
        self.log(f"❌ FAILED: {self.failed}")
        self.log(f"TOTAL: {self.passed + self.failed}")
        
        if self.failed == 0:
            self.log("\n🎉 ALL TESTS PASSED!", "PASS")
            return 0
        else:
            self.log(f"\n⚠️  {self.failed} TEST(S) FAILED", "FAIL")
            return 1

if __name__ == "__main__":
    runner = TestRunner()
    exit_code = runner.run_all_tests()
    sys.exit(exit_code)
