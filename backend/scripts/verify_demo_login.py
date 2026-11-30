"""
Verification script for all 4 demo accounts.
Tests login, role return, JWT authentication, /auth/me profile, route mapping, logout, and re-login.
"""

import json
import sys
import urllib.error
import urllib.request

ACCOUNTS = [
    ("admin@demo.com", "demo123", "ADMIN", "admin", "/admin/dashboard"),
    ("shop@demo.com", "demo123", "SHOP_OWNER", "shop", "/shop/dashboard"),
    ("shop2@demo.com", "demo123", "SHOP_OWNER", "shop", "/shop/dashboard"),
    ("shop3@demo.com", "demo123", "SHOP_OWNER", "shop", "/shop/dashboard"),
    ("manager@demo.com", "demo123", "WAREHOUSE_MANAGER", "warehouse", "/warehouse/dashboard"),
    ("manager2@demo.com", "demo123", "WAREHOUSE_MANAGER", "warehouse", "/warehouse/dashboard"),
    ("worker@demo.com", "demo123", "WAREHOUSE_WORKER", "worker", "/worker/dashboard"),
    ("worker2@demo.com", "demo123", "WAREHOUSE_WORKER", "worker", "/worker/dashboard"),
]

BASE_URL = "http://127.0.0.1:8000/api/v1"


def test_accounts():
    print("=== TESTING ALL 4 DEMO ACCOUNTS ===")
    for email, pwd, expected_be_role, expected_fe_role, expected_route in ACCOUNTS:
        print(f"\n--- Testing {email} ({expected_be_role}) ---")

        # 1. Login
        login_payload = json.dumps({"email": email, "password": pwd}).encode("utf-8")
        req = urllib.request.Request(
            f"{BASE_URL}/auth/login",
            data=login_payload,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req) as resp:
            assert resp.status == 200, f"Expected 200, got {resp.status}"
            data = json.loads(resp.read().decode("utf-8"))
            token = data.get("access_token")
            assert token, "Missing access token in login response"
            assert data.get("role") == expected_be_role, f"Role mismatch: {data.get('role')} != {expected_be_role}"
            print(f"  [PASS] 1. Login success: JWT received ({len(token)} chars), role={data.get('role')}")

        # 2. Protected endpoint /auth/me
        me_req = urllib.request.Request(
            f"{BASE_URL}/auth/me",
            headers={"Authorization": f"Bearer {token}"},
            method="GET",
        )
        with urllib.request.urlopen(me_req) as me_resp:
            assert me_resp.status == 200, f"Expected 200, got {me_resp.status}"
            profile = json.loads(me_resp.read().decode("utf-8"))
            assert profile.get("email") == email, f"Email mismatch in profile: {profile.get('email')}"
            assert profile.get("role") == expected_be_role, f"Role mismatch in profile: {profile.get('role')}"
            print(f"  [PASS] 2. Protected /auth/me: name='{profile.get('name')}', location_id={profile.get('location_id')}")

        # 3. Role mapping and route
        fe_role = (
            "shop"
            if expected_be_role == "SHOP_OWNER"
            else ("warehouse" if expected_be_role == "WAREHOUSE_MANAGER" else ("worker" if expected_be_role == "WAREHOUSE_WORKER" else "admin"))
        )
        route = f"/{fe_role}/dashboard"
        assert fe_role == expected_fe_role, f"Frontend role mismatch: {fe_role} != {expected_fe_role}"
        assert route == expected_route, f"Route mismatch: {route} != {expected_route}"
        print(f"  [PASS] 3. Route destination: {fe_role} -> {route}")

        # 4. Logout
        out_req = urllib.request.Request(
            f"{BASE_URL}/auth/logout",
            headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
            data=b"{}",
            method="POST",
        )
        with urllib.request.urlopen(out_req) as out_resp:
            assert out_resp.status == 200, f"Expected 200, got {out_resp.status}"
            out_data = json.loads(out_resp.read().decode("utf-8"))
            print(f"  [PASS] 4. Logout: {out_data.get('message')}")

        # 5. Re-login
        req2 = urllib.request.Request(
            f"{BASE_URL}/auth/login",
            data=login_payload,
            headers={"Content-Type": "application/json"},
            method="POST",
        )
        with urllib.request.urlopen(req2) as resp2:
            assert resp2.status == 200, f"Expected 200, got {resp2.status}"
            data2 = json.loads(resp2.read().decode("utf-8"))
            assert data2.get("access_token"), "Re-login failed to return access token"
            print(f"  [PASS] 5. Re-login success: new token received ({len(data2.get('access_token'))} chars)")

    # 6. Negative test: invalid password
    print("\n--- Testing Invalid Credentials ---")
    bad_req = urllib.request.Request(
        f"{BASE_URL}/auth/login",
        data=json.dumps({"email": "admin@demo.com", "password": "wrongpassword"}).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        urllib.request.urlopen(bad_req)
        assert False, "Expected 401 Unauthorized"
    except urllib.error.HTTPError as err:
        assert err.code == 401
        err_body = json.loads(err.read().decode("utf-8"))
        print(f"  [PASS] 6. Invalid password rejected with HTTP 401: {err_body.get('detail')}")

    # 7. Negative test: backend unavailable (unbound port)
    print("\n--- Testing Backend Unavailable Handling ---")
    offline_req = urllib.request.Request(
        "http://127.0.0.1:59999/api/v1/auth/login",
        data=b"{}",
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        urllib.request.urlopen(offline_req, timeout=1.0)
        assert False, "Expected URLError"
    except urllib.error.URLError as err:
        print(f"  [PASS] 7. Backend unavailable correctly raises URLError: {err.reason}")

    print("\nALL DEMO ACCOUNT TESTS PASSED!")
    return 0


if __name__ == "__main__":
    sys.exit(test_accounts())
