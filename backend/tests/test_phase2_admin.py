import pytest
from fastapi.testclient import TestClient
from app.core.security import verify_password
from app.models.location import Location
from app.models.user import User


def test_admin_create_warehouse_manager(client: TestClient, sample_users, sample_locations, auth_headers):
    admin_headers = auth_headers("admin")
    wh = sample_locations["warehouse"]
    payload = {
        "name": "Arun Kumar",
        "email": "arun.manager@example.com",
        "password": "strongPassword123",
        "role": "WAREHOUSE_MANAGER",
        "location_id": wh.location_id,
        "phone": "+91 98450 11111",
    }
    res = client.post("/api/v1/users/", headers=admin_headers, json=payload)
    assert res.status_code == 201
    data = res.json()
    assert data["name"] == "Arun Kumar"
    assert data["email"] == "arun.manager@example.com"
    assert data["role"] == "WAREHOUSE_MANAGER"
    assert data["location_id"] == wh.location_id
    assert "password" not in data
    assert "password_hash" not in data


def test_admin_create_shop_owner_and_worker(client: TestClient, sample_users, sample_locations, auth_headers):
    admin_headers = auth_headers("admin")
    shop = sample_locations["shop"]
    wh = sample_locations["warehouse"]

    # Create SHOP_OWNER
    res_shop = client.post("/api/v1/users/", headers=admin_headers, json={
        "name": "Divya Rao",
        "email": "divya.shop@example.com",
        "password": "shopPassword123",
        "role": "SHOP_OWNER",
        "location_id": shop.location_id,
    })
    assert res_shop.status_code == 201
    assert res_shop.json()["role"] == "SHOP_OWNER"

    # Create WAREHOUSE_WORKER
    res_worker = client.post("/api/v1/users/", headers=admin_headers, json={
        "name": "Kiran Worker",
        "email": "kiran.worker@example.com",
        "password": "workerPassword123",
        "role": "WAREHOUSE_WORKER",
        "location_id": wh.location_id,
    })
    assert res_worker.status_code == 201
    assert res_worker.json()["role"] == "WAREHOUSE_WORKER"


def test_admin_user_creation_validations(client: TestClient, sample_users, sample_locations, auth_headers):
    admin_headers = auth_headers("admin")

    # Duplicate email rejected
    res_dup = client.post("/api/v1/users/", headers=admin_headers, json={
        "name": "Duplicate Person",
        "email": "shop@test.com",  # Already exists
        "password": "password123",
        "role": "SHOP_OWNER",
    })
    assert res_dup.status_code == 400
    assert "already registered" in res_dup.json()["detail"].lower()

    # Invalid location rejected
    res_loc = client.post("/api/v1/users/", headers=admin_headers, json={
        "name": "Invalid Loc User",
        "email": "invalidloc@example.com",
        "password": "password123",
        "role": "WAREHOUSE_MANAGER",
        "location_id": 999999,
    })
    assert res_loc.status_code == 400
    assert "does not exist" in res_loc.json()["detail"].lower()

    # Invalid role rejected
    res_role = client.post("/api/v1/users/", headers=admin_headers, json={
        "name": "Invalid Role User",
        "email": "invalidrole@example.com",
        "password": "password123",
        "role": "CHIEF_EXECUTIVE",
    })
    assert res_role.status_code == 400
    assert "invalid role" in res_role.json()["detail"].lower()


def test_admin_user_update_and_reassignment(client: TestClient, sample_users, sample_locations, auth_headers, db_session):
    admin_headers = auth_headers("admin")
    worker = sample_users["worker"]
    shop = sample_locations["shop"]

    # Reassign worker to shop and promote role
    res = client.put(f"/api/v1/users/{worker.user_id}", headers=admin_headers, json={
        "name": "Suresh Gowda (Promoted)",
        "role": "SHOP_OWNER",
        "location_id": shop.location_id,
        "phone": "+91 99999 00000",
    })
    assert res.status_code == 200
    data = res.json()
    assert data["name"] == "Suresh Gowda (Promoted)"
    assert data["role"] == "SHOP_OWNER"
    assert data["location_id"] == shop.location_id
    assert data["phone"] == "+91 99999 00000"

    # Verify invalid location update is rejected
    res_bad_loc = client.put(f"/api/v1/users/{worker.user_id}", headers=admin_headers, json={
        "location_id": 888888,
    })
    assert res_bad_loc.status_code == 400


def test_non_admin_blocked_from_admin_user_endpoints(client: TestClient, sample_users, auth_headers):
    for role in ["shop_owner", "manager", "worker"]:
        headers = auth_headers(role)
        # Blocked from creating users
        res_create = client.post("/api/v1/users/", headers=headers, json={
            "name": "Intruder",
            "email": f"intruder.{role}@example.com",
            "password": "password123",
            "role": "WAREHOUSE_MANAGER",
        })
        assert res_create.status_code == 403

        # Blocked from updating other users
        res_update = client.put(f"/api/v1/users/{sample_users['admin'].user_id}", headers=headers, json={
            "name": "Tampered",
        })
        assert res_update.status_code == 403


def test_location_management_and_hierarchy_validation(client: TestClient, auth_headers, db_session):
    admin_headers = auth_headers("admin")

    # 1. Create MAIN_WAREHOUSE (cannot have parent)
    res_main = client.post("/api/v1/locations/", headers=admin_headers, json={
        "location_name": "Apex Central Hub",
        "location_type": "MAIN_WAREHOUSE",
        "address": "Electronic City, Bangalore",
    })
    assert res_main.status_code == 201
    main_wh_id = res_main.json()["location_id"]

    # 2. Main warehouse with parent must be rejected
    res_bad_main = client.post("/api/v1/locations/", headers=admin_headers, json={
        "location_name": "Bad Central Hub",
        "location_type": "MAIN_WAREHOUSE",
        "address": "Somewhere",
        "parent_location_id": main_wh_id,
    })
    assert res_bad_main.status_code == 400
    assert "top-level" in res_bad_main.json()["detail"].lower()

    # 3. Create SUB_WAREHOUSE with valid parent
    res_sub = client.post("/api/v1/locations/", headers=admin_headers, json={
        "location_name": "Apex North Depot",
        "location_type": "SUB_WAREHOUSE",
        "address": "Hebbal, Bangalore",
        "parent_location_id": main_wh_id,
    })
    assert res_sub.status_code == 201
    sub_id = res_sub.json()["location_id"]
    assert res_sub.json()["parent_location_id"] == main_wh_id

    # 4. Create SHOP
    res_shop = client.post("/api/v1/locations/", headers=admin_headers, json={
        "location_name": "Apex Mart Indiranagar",
        "location_type": "SHOP",
        "address": "100 Feet Road, Indiranagar",
    })
    assert res_shop.status_code == 201
    shop_id = res_shop.json()["location_id"]

    # 5. Invalid parent: SHOP cannot be parent of another location
    res_bad_sub = client.post("/api/v1/locations/", headers=admin_headers, json={
        "location_name": "Invalid Depot",
        "location_type": "SUB_WAREHOUSE",
        "address": "Nowhere",
        "parent_location_id": shop_id,
    })
    assert res_bad_sub.status_code == 400
    assert "shop cannot be assigned as a parent" in res_bad_sub.json()["detail"].lower()

    # 6. Non-existent parent location rejected
    res_nonexistent = client.post("/api/v1/locations/", headers=admin_headers, json={
        "location_name": "Ghost Depot",
        "location_type": "SUB_WAREHOUSE",
        "address": "Nowhere",
        "parent_location_id": 999999,
    })
    assert res_nonexistent.status_code == 400


def test_non_admin_blocked_from_location_creation(client: TestClient, auth_headers):
    for role in ["shop_owner", "manager", "worker"]:
        headers = auth_headers(role)
        res = client.post("/api/v1/locations/", headers=headers, json={
            "location_name": "Unauthorized Hub",
            "location_type": "MAIN_WAREHOUSE",
            "address": "Anywhere",
        })
        assert res.status_code == 403


def test_audit_rbac_and_health(client: TestClient, sample_users, auth_headers):
    # Admin can view audit health
    res_health = client.get("/api/v1/audit/health", headers=auth_headers("admin"))
    assert res_health.status_code == 200
    assert "configured" in res_health.json()

    # Non-admin blocked from audit health
    for role in ["shop_owner", "manager", "worker"]:
        res_no_health = client.get("/api/v1/audit/health", headers=auth_headers(role))
        assert res_no_health.status_code == 403

    # Warehouse worker blocked from reading audit logs
    res_worker_audit = client.get("/api/v1/audit/", headers=auth_headers("worker"))
    assert res_worker_audit.status_code == 403


def test_demo_account_safety_in_production(client: TestClient, auth_headers, monkeypatch):
    from app.core.config import get_settings
    settings = get_settings()

    # Non-admin cannot seed demo
    res_unauth = client.post("/api/v1/auth/seed-demo", headers=auth_headers("shop_owner"))
    assert res_unauth.status_code == 403

    # Production environment rejects seed-demo even for admin
    monkeypatch.setattr(settings, "APP_ENV", "production")
    res_prod = client.post("/api/v1/auth/seed-demo", headers=auth_headers("admin"))
    assert res_prod.status_code == 403
    assert "strictly disabled in production" in res_prod.json()["detail"].lower()
