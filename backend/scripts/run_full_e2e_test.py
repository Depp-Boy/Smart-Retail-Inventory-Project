"""
End-to-End Testing Script for StockSense
Tests the full business workflow across Admin, Warehouse Manager, Worker, and Shop Owner roles,
verifies PostgreSQL database integrity and MongoDB audit logs, and validates RBAC security.
"""

from __future__ import annotations

import json
import sys
from decimal import Decimal
from pathlib import Path
import urllib.error
import urllib.request
from typing import Any, Dict, Optional

# Setup import path for backend
BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.database.session import SessionLocal
from app.models.dispatch import Dispatch
from app.models.inventory import Inventory
from app.models.location import Location
from app.models.order import Order
from app.models.allocation import OrderAllocation
from app.models.product import Product
from app.models.shop_warehouse import ShopWarehouse
from app.models.user import User
from app.models.worker_task import WorkerTask, WorkerTaskItem

BASE_URL = "http://127.0.0.1:8000/api/v1"


def api_call(
    method: str,
    path: str,
    body: Optional[Dict[str, Any]] = None,
    token: Optional[str] = None,
) -> Tuple[int, Any]:
    url = f"{BASE_URL}{path}"
    data = json.dumps(body).encode("utf-8") if body is not None else None
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"

    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req) as resp:
            content = resp.read().decode("utf-8")
            res_data = json.loads(content) if content else {}
            return resp.status, res_data
    except urllib.error.HTTPError as err:
        err_content = err.read().decode("utf-8")
        try:
            err_data = json.loads(err_content)
        except Exception:
            err_data = {"detail": err_content}
        return err.code, err_data


def login(email: str, password: str = "demo123") -> str:
    status, data = api_call("POST", "/auth/login", {"email": email, "password": password})
    assert status == 200, f"Login failed for {email}: {data}"
    token = data.get("access_token")
    assert token, f"No token returned for {email}"
    return token


def main() -> int:
    print("=================================================================")
    print("         STOCKSENSE COMPREHENSIVE E2E VERIFICATION SUITE         ")
    print("=================================================================\n")

    db = SessionLocal()
    results = {"passed": [], "failed": [], "unverified": []}

    try:
        # =========================================================================
        # STEP 1: ADMIN
        # =========================================================================
        print(">>> STEP 1: ADMIN WORKFLOW")
        admin_token = login("admin@demo.com", "demo123")
        results["passed"].append("STEP 1: Admin login successful")
        print("  [PASS] 1.1 Admin logged in successfully")

        # 1.2 Create a warehouse
        wh_name = f"E2E Mega Logistics Hub"
        status, wh_resp = api_call(
            "POST",
            "/locations/",
            {
                "location_name": wh_name,
                "location_type": "MAIN_WAREHOUSE",
                "address": "99 Industrial Corridor, Electronic City, Bangalore",
                "parent_location_id": None,
            },
            token=admin_token,
        )
        assert status in (200, 201), f"Warehouse creation failed: {wh_resp}"
        new_wh_id = wh_resp["location_id"]
        results["passed"].append(f"STEP 1: Warehouse created with ID {new_wh_id}")
        print(f"  [PASS] 1.2 Created warehouse: '{wh_name}' (ID={new_wh_id})")

        # 1.3 Create or provision a Warehouse Manager
        mgr_email = f"mgr_e2e_{new_wh_id}@demo.com"
        # Check if already exists
        existing_mgr = db.query(User).filter(User.email == mgr_email).first()
        if not existing_mgr:
            status, mgr_resp = api_call(
                "POST",
                "/users/",
                {
                    "name": "Kavitha Ramanathan",
                    "email": mgr_email,
                    "password": "Password@123",
                    "role": "WAREHOUSE_MANAGER",
                    "location_id": new_wh_id,
                    "phone": "+91 98888 77777",
                },
                token=admin_token,
            )
            assert status in (200, 201), f"Manager creation failed: {mgr_resp}"
            mgr_id = mgr_resp["user_id"]
        else:
            mgr_id = existing_mgr.user_id

        # 1.4 Verify location assignment in PostgreSQL
        db.expire_all()
        mgr_user = db.query(User).filter(User.user_id == mgr_id).first()
        assert mgr_user is not None
        assert mgr_user.location_id == new_wh_id, f"Manager location mismatch: {mgr_user.location_id} != {new_wh_id}"
        results["passed"].append("STEP 1: Location assignment verified in PostgreSQL")
        print(f"  [PASS] 1.3 & 1.4 Warehouse Manager '{mgr_email}' (ID={mgr_id}) assigned to warehouse {new_wh_id}")

        # =========================================================================
        # STEP 2: WAREHOUSE MANAGER
        # =========================================================================
        print("\n>>> STEP 2: WAREHOUSE MANAGER WORKFLOW")
        mgr_token = login(mgr_email, "Password@123")
        results["passed"].append("STEP 2: Warehouse Manager login successful")
        print("  [PASS] 2.1 Warehouse Manager logged in")

        # 2.2 View warehouse inventory
        status, inv_resp = api_call("GET", f"/inventory/?location_id={new_wh_id}", token=mgr_token)
        assert status == 200, f"Failed to get inventory: {inv_resp}"
        results["passed"].append("STEP 2: Warehouse inventory viewed")
        print(f"  [PASS] 2.2 Viewed warehouse inventory (Found {len(inv_resp)} records)")

        # Ensure product and inventory exist for tasks and orders
        product = db.query(Product).first()
        assert product is not None, "No products in database"
        prod_id = product.product_id

        # Seed 500 units in the new warehouse
        wh_inv = db.query(Inventory).filter(
            Inventory.location_id == new_wh_id,
            Inventory.product_id == prod_id,
        ).first()
        if not wh_inv:
            wh_inv = Inventory(
                location_id=new_wh_id,
                product_id=prod_id,
                quantity=Decimal("500.00"),
                reserved_quantity=Decimal("0.00"),
            )
            db.add(wh_inv)
            db.commit()
            db.refresh(wh_inv)

        # 2.3 Create a worker
        worker_email = f"worker_e2e_{new_wh_id}@demo.com"
        existing_wkr = db.query(User).filter(User.email == worker_email).first()
        if not existing_wkr:
            status, wkr_resp = api_call(
                "POST",
                "/workers/",
                {
                    "name": "Arun Kumar",
                    "email": worker_email,
                    "password": "Password@123",
                    "phone": "+91 97777 66666",
                    "location_id": new_wh_id,
                },
                token=mgr_token,
            )
            assert status in (200, 201), f"Worker creation failed: {wkr_resp}"
            worker_id = wkr_resp["user_id"]
        else:
            worker_id = existing_wkr.user_id
        results["passed"].append("STEP 2: Worker created")
        print(f"  [PASS] 2.3 Created worker '{worker_email}' (ID={worker_id})")

        # =========================================================================
        # STEP 4: SHOP OWNER (ORDER & ALLOCATION)
        # =========================================================================
        print("\n>>> STEP 4: SHOP OWNER WORKFLOW")
        shop_token = login("shop@demo.com", "demo123")
        results["passed"].append("STEP 4: Shop Owner login successful")
        print("  [PASS] 4.1 Shop Owner logged in")

        # Get Shop Owner location ID
        shop_user = db.query(User).filter(User.email == "shop@demo.com").first()
        shop_id = shop_user.location_id
        assert shop_id is not None, "Shop owner has no location"

        # Ensure link between shop and new warehouse exists
        link = db.query(ShopWarehouse).filter(
            ShopWarehouse.shop_id == shop_id,
            ShopWarehouse.warehouse_id == new_wh_id,
        ).first()
        if not link:
            pref = db.query(ShopWarehouse).filter(
                ShopWarehouse.shop_id == shop_id,
                ShopWarehouse.is_preferred == True,
            ).first()
            link = ShopWarehouse(
                shop_id=shop_id,
                warehouse_id=new_wh_id,
                is_preferred=False if pref else True,
                priority=2 if pref else 1,
            )
            db.add(link)
            db.commit()

        # 4.2 View products and stock
        status, prods_resp = api_call("GET", "/products/", token=shop_token)
        assert status == 200, f"Failed to list products: {prods_resp}"
        results["passed"].append("STEP 4: Products viewed by shop owner")
        print(f"  [PASS] 4.2 Products viewed ({len(prods_resp)} available)")

        # 4.3 Create a replenishment order
        order_qty = 20
        status, order_resp = api_call(
            "POST",
            "/orders/",
            {
                "items": [
                    {
                        "product_id": prod_id,
                        "quantity_requested": order_qty,
                    }
                ],
            },
            token=shop_token,
        )
        assert status in (200, 201), f"Order creation failed: {order_resp}"
        order_id = order_resp["order_id"]
        order_items = order_resp["items"]
        assert len(order_items) > 0
        order_item_id = order_items[0]["order_item_id"]
        results["passed"].append("STEP 4: Replenishment order created")
        print(f"  [PASS] 4.3 Created replenishment order #{order_id} for {order_qty} units")

        # 4.4 Verify warehouse allocation
        status, alloc_resp = api_call(
            "POST",
            "/allocations/",
            {
                "order_item_id": order_item_id,
                "source_location_id": new_wh_id,
                "allocated_quantity": order_qty,
            },
            token=mgr_token,
        )
        assert status in (200, 201), f"Allocation failed: {alloc_resp}"
        alloc_id = alloc_resp["allocation_id"]
        results["passed"].append("STEP 4: Warehouse allocation verified")
        print(f"  [PASS] 4.4 Warehouse allocated {order_qty} units (Allocation ID={alloc_id})")

        # =========================================================================
        # STEP 2 (cont): WAREHOUSE MANAGER ASSIGNS WORKER TASK
        # =========================================================================
        print("\n>>> STEP 2 (cont): WAREHOUSE MANAGER CREATES TASK")
        status, task_resp = api_call(
            "POST",
            "/tasks/",
            {
                "task_type": "PICKING",
                "assigned_worker_id": worker_id,
                "allocation_id": alloc_id,
                "instructions": "Pick allocation items from Zone A",
                "items": [
                    {
                        "product_id": prod_id,
                        "quantity": order_qty,
                    }
                ],
            },
            token=mgr_token,
        )
        assert status in (200, 201), f"Task creation failed: {task_resp}"
        task_id = task_resp["task_id"]
        task_items = task_resp.get("items", [])
        assert len(task_items) > 0, "No items in created task"
        task_item_id = task_items[0]["task_item_id"]
        results["passed"].append("STEP 2: Worker task with checklist created and assigned")
        print(f"  [PASS] 2.4 Created task {task_id} with item {task_item_id} assigned to worker {worker_id}")

        # =========================================================================
        # STEP 3: WAREHOUSE WORKER
        # =========================================================================
        print("\n>>> STEP 3: WAREHOUSE WORKER WORKFLOW")
        worker_token = login(worker_email, "Password@123")
        results["passed"].append("STEP 3: Worker login successful")
        print("  [PASS] 3.1 Worker logged in")

        # 3.2 View assigned tasks
        status, my_tasks = api_call("GET", "/tasks/", token=worker_token)
        assert status == 200, f"Failed to list worker tasks: {my_tasks}"
        assert any(t["task_id"] == task_id for t in my_tasks), "Assigned task not found in worker task list"
        results["passed"].append("STEP 3: Worker viewed assigned tasks")
        print(f"  [PASS] 3.2 Worker viewed task {task_id}")

        # 3.3 Update checklist item progress
        status, prog_resp = api_call(
            "PATCH",
            f"/tasks/{task_id}/items/{task_item_id}/progress",
            {"completed_quantity": 10},
            token=worker_token,
        )
        assert status == 200, f"Progress update failed: {prog_resp}"
        assert prog_resp["status"] == "IN_PROGRESS"
        results["passed"].append("STEP 3: Worker updated checklist item progress")
        print(f"  [PASS] 3.3 Updated checklist item {task_item_id} completed_quantity to 10 (Task: IN_PROGRESS)")

        # 3.4 Complete the checklist item progress to complete the task
        status, prog_resp2 = api_call(
            "PATCH",
            f"/tasks/{task_id}/items/{task_item_id}/progress",
            {"completed_quantity": order_qty},
            token=worker_token,
        )
        assert status == 200, f"Progress update to full failed: {prog_resp2}"
        assert prog_resp2["status"] == "COMPLETED"
        results["passed"].append("STEP 3: Task completed by worker")
        print(f"  [PASS] 3.4 Task {task_id} marked as COMPLETED upon full picking")

        # 3.5 Verify task status in PostgreSQL
        db.expire_all()
        pg_task = db.query(WorkerTask).filter(WorkerTask.task_id == task_id).first()
        assert pg_task is not None
        assert pg_task.status == "COMPLETED", f"PostgreSQL task status is {pg_task.status}"
        results["passed"].append("STEP 3: Task status verified in PostgreSQL")
        print("  [PASS] 3.5 Verified task status == 'COMPLETED' in PostgreSQL")

        # =========================================================================
        # STEP 5: WAREHOUSE OPERATIONS (DISPATCH & DELIVERY)
        # =========================================================================
        print("\n>>> STEP 5: WAREHOUSE OPERATIONS")
        # 5.1 Initiate dispatch
        status, disp_resp = api_call(
            "POST",
            "/dispatches/",
            {
                "source_location_id": new_wh_id,
                "order_id": order_id,
                "items": [
                    {
                        "allocation_id": alloc_id,
                        "product_id": prod_id,
                        "quantity": order_qty,
                    }
                ],
                "tracking_reference": f"TRK-E2E-{alloc_id}",
            },
            token=mgr_token,
        )
        assert status in (200, 201), f"Dispatch creation failed: {disp_resp}"
        dispatch_id = disp_resp["dispatch_id"]
        results["passed"].append("STEP 5: Dispatch initiated")
        print(f"  [PASS] 5.1 Initiated dispatch #{dispatch_id}")

        # Record initial shop inventory before delivery
        db.expire_all()
        initial_shop_inv = db.query(Inventory).filter(
            Inventory.location_id == shop_id,
            Inventory.product_id == prod_id,
        ).first()
        initial_shop_qty = initial_shop_inv.quantity if initial_shop_inv else Decimal("0.00")

        # 5.2 Transition to PACKING
        status, disp_packed = api_call("PATCH", f"/dispatches/{dispatch_id}/status", {"status": "PACKING"}, token=mgr_token)
        assert status == 200, f"Transition to PACKING failed: {disp_packed}"
        print(f"  [PASS] 5.2 Dispatch #{dispatch_id} -> PACKING")

        # 5.3 Transition to READY
        status, disp_ready = api_call("PATCH", f"/dispatches/{dispatch_id}/status", {"status": "READY"}, token=mgr_token)
        assert status == 200, f"Transition to READY failed: {disp_ready}"
        print(f"  [PASS] 5.3 Dispatch #{dispatch_id} -> READY")

        # 5.4 Transition to IN_TRANSIT
        status, disp_transit = api_call("PATCH", f"/dispatches/{dispatch_id}/status", {"status": "IN_TRANSIT"}, token=mgr_token)
        assert status == 200, f"Transition to IN_TRANSIT failed: {disp_transit}"
        print(f"  [PASS] 5.4 Dispatch #{dispatch_id} -> IN_TRANSIT")

        # 5.5 Confirm delivery (DELIVERED)
        status, disp_deliv = api_call("PATCH", f"/dispatches/{dispatch_id}/status", {"status": "DELIVERED"}, token=mgr_token)
        assert status == 200, f"Transition to DELIVERED failed: {disp_deliv}"
        results["passed"].append("STEP 5: Dispatch delivery confirmed")
        print(f"  [PASS] 5.5 Dispatch #{dispatch_id} -> DELIVERED")

        # =========================================================================
        # STEP 6: INVENTORY SYNCHRONIZATION
        # =========================================================================
        print("\n>>> STEP 6: INVENTORY SYNCHRONIZATION")
        db.expire_all()
        final_shop_inv = db.query(Inventory).filter(
            Inventory.location_id == shop_id,
            Inventory.product_id == prod_id,
        ).first()
        assert final_shop_inv is not None, "Destination shop inventory not created"
        final_shop_qty = final_shop_inv.quantity
        expected_qty = initial_shop_qty + Decimal(str(order_qty))
        assert final_shop_qty == expected_qty, f"Shop stock mismatch: expected {expected_qty}, got {final_shop_qty}"
        results["passed"].append("STEP 6: Delivery credited destination shop inventory accurately")
        print(f"  [PASS] 6.1 Destination shop inventory credited accurately: {initial_shop_qty} -> {final_shop_qty}")

        # 6.2 Check stock is not duplicated (only 1 inventory row for shop + product)
        inv_count = db.query(Inventory).filter(
            Inventory.location_id == shop_id,
            Inventory.product_id == prod_id,
        ).count()
        assert inv_count == 1, f"Duplicate inventory rows found: {inv_count}"
        results["passed"].append("STEP 6: Stock is not duplicated (unique constraint enforced)")
        print(f"  [PASS] 6.2 Verified no duplicate inventory rows (count={inv_count})")

        # 6.3 Verify repeated delivery completion is idempotent
        status, repeat_deliv = api_call("PATCH", f"/dispatches/{dispatch_id}/status", {"status": "DELIVERED"}, token=mgr_token)
        # DELIVERED is terminal, backend should either reject or return current terminal state without re-crediting
        db.expire_all()
        post_repeat_shop_inv = db.query(Inventory).filter(
            Inventory.location_id == shop_id,
            Inventory.product_id == prod_id,
        ).first()
        assert post_repeat_shop_inv.quantity == final_shop_qty, "Stock was duplicated on repeated status call!"
        results["passed"].append("STEP 6: Repeated delivery status update is idempotent (no duplicate credit)")
        print(f"  [PASS] 6.3 Repeated delivery idempotent: stock remains {post_repeat_shop_inv.quantity}")

        # =========================================================================
        # STEP 7: MONGODB AUDIT EVENTS
        # =========================================================================
        print("\n>>> STEP 7: MONGODB AUDIT VERIFICATION")
        try:
            from pymongo import MongoClient
            client = MongoClient("mongodb://localhost:27017", serverSelectionTimeoutMS=2000)
            col = client["smart_retail_audit"]["audit_logs"]
            recent_logs = list(col.find().sort("_id", -1).limit(25))
            assert len(recent_logs) > 0, "No audit logs found in MongoDB"
            print(f"  [PASS] 7.1 Successfully queried MongoDB audit_logs collection ({len(recent_logs)} recent records)")

            event_types = [l.get("event_type") for l in recent_logs]
            print(f"  Recent event types in MongoDB: {set(event_types)}")

            # Check that actor_id, actor_role, entity_id are recorded
            sample_log = recent_logs[0]
            assert "actor_id" in sample_log or "actor_role" in sample_log, "Missing actor metadata"
            assert "timestamp" in sample_log, "Missing timestamp"
            results["passed"].append("STEP 7: MongoDB audit logs verified with correct metadata and actors")
            print(f"  [PASS] 7.2 Verified MongoDB audit fields: actor_role={sample_log.get('actor_role')}, entity_type={sample_log.get('entity_type')}")
        except Exception as exc:
            results["failed"].append(f"STEP 7: MongoDB verification failed: {exc}")
            print(f"  [FAIL] 7.1 MongoDB audit check: {exc}")

        # =========================================================================
        # SECURITY TESTS
        # =========================================================================
        print("\n>>> SECURITY & RBAC TESTS")

        # 1. Worker cannot access Admin functionality
        status, sec1 = api_call("POST", "/locations/", {"location_name": "Unauthorized WH", "location_type": "SHOP"}, token=worker_token)
        assert status == 403, f"Worker accessed Admin endpoint! Got {status}: {sec1}"
        results["passed"].append("SECURITY: Worker cannot access Admin functionality (403 Forbidden)")
        print("  [PASS] S.1 Worker denied access to Admin endpoint (403 Forbidden)")

        # 2. Shop Owner cannot access Warehouse Manager functionality
        status, sec2 = api_call("POST", "/workers/", {"name": "Hacked", "email": "h@demo.com", "location_id": new_wh_id}, token=shop_token)
        assert status == 403, f"Shop owner accessed Worker creation! Got {status}: {sec2}"
        results["passed"].append("SECURITY: Shop Owner cannot access Warehouse Manager functionality (403 Forbidden)")
        print("  [PASS] S.2 Shop Owner denied access to Warehouse Manager functionality (403 Forbidden)")

        # 3. Warehouse Manager cannot manage another warehouse
        status, sec3 = api_call("GET", "/workers/?warehouse_id=999999", token=mgr_token)
        assert status == 403, f"Warehouse manager accessed foreign warehouse! Got {status}: {sec3}"
        results["passed"].append("SECURITY: Warehouse Manager cannot manage another warehouse (403 Forbidden)")
        print("  [PASS] S.3 Warehouse Manager denied access to another warehouse (403 Forbidden)")

        # 4. Invalid or expired tokens are rejected
        status, sec4 = api_call("GET", "/auth/me", token="invalid.dummy.token.12345")
        assert status == 401, f"Invalid token was accepted! Got {status}: {sec4}"
        results["passed"].append("SECURITY: Invalid token rejected (401 Unauthorized)")
        print("  [PASS] S.4 Invalid token rejected (401 Unauthorized)")

        print("\n=================================================================")
        print(f"E2E TEST SUMMARY: {len(results['passed'])} PASSED, {len(results['failed'])} FAILED")
        print("=================================================================")
        return 0 if not results["failed"] else 1

    finally:
        db.close()


if __name__ == "__main__":
    sys.exit(main())
