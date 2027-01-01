import pytest
from decimal import Decimal
from fastapi.testclient import TestClient


def test_create_order_with_multiple_items(client: TestClient, sample_locations, sample_product, auth_headers, db_session):
    shop_id = sample_locations["shop"].location_id
    headers = auth_headers("shop_owner")

    payload = {
        "shop_id": shop_id,
        "items": [
            {"product_id": sample_product.product_id, "quantity_requested": "25.00"}
        ],
    }
    res = client.post("/api/v1/orders/", headers=headers, json=payload)
    assert res.status_code == 201
    data = res.json()
    assert data["shop_id"] == shop_id
    assert data["status"] == "PENDING"
    assert len(data["items"]) == 1
    assert float(data["items"][0]["quantity_requested"]) == 25.00
    assert float(data["items"][0]["quantity_allocated"]) == 0.00  # Starts with 0 allocation


def test_order_retrieval_and_listing(client: TestClient, sample_locations, sample_product, auth_headers):
    shop_id = sample_locations["shop"].location_id
    headers = auth_headers("shop_owner")

    # Create an order first
    create_res = client.post(
        "/api/v1/orders/",
        headers=headers,
        json={"shop_id": shop_id, "items": [{"product_id": sample_product.product_id, "quantity_requested": "15.00"}]},
    )
    assert create_res.status_code == 201

    res = client.get("/api/v1/orders/?status=PENDING", headers=headers)
    assert res.status_code == 200
    orders = res.json()
    assert len(orders) >= 1
    order_id = orders[0]["order_id"]

    # Retrieve order by ID
    detail_res = client.get(f"/api/v1/orders/{order_id}", headers=headers)
    assert detail_res.status_code == 200
    assert detail_res.json()["order_id"] == order_id


def test_order_cancellation(client: TestClient, sample_locations, sample_product, auth_headers):
    shop_id = sample_locations["shop"].location_id
    headers = auth_headers("shop_owner")

    # Create order
    create_res = client.post(
        "/api/v1/orders/",
        headers=headers,
        json={"shop_id": shop_id, "items": [{"product_id": sample_product.product_id, "quantity_requested": "10.00"}]},
    )
    order_id = create_res.json()["order_id"]

    # Cancel order
    cancel_res = client.post(f"/api/v1/orders/{order_id}/cancel", headers=headers)
    assert cancel_res.status_code == 200
    assert cancel_res.json()["status"] == "CANCELLED"

    # Cannot cancel already cancelled order
    repeat_res = client.post(f"/api/v1/orders/{order_id}/cancel", headers=headers)
    assert repeat_res.status_code == 400


def test_dynamic_shop_to_warehouse_routing_and_enrichment(
    client: TestClient, sample_locations, sample_product, db_session, auth_headers
):
    from app.core.security import create_access_token, hash_password
    from app.models.location import Location
    from app.models.user import User

    wh1 = sample_locations["warehouse"]

    # Create a brand new shop + shop owner (not yet linked to any warehouse)
    new_shop = Location(location_name="Indiranagar Fresh Mart", location_type="SHOP", address="100ft Rd, Indiranagar")
    wh2 = Location(location_name="East Regional Warehouse", location_type="SUB_WAREHOUSE", address="Whitefield")
    db_session.add_all([new_shop, wh2])
    db_session.commit()
    db_session.refresh(new_shop)
    db_session.refresh(wh2)

    new_shop_owner = User(
        name="Meera Shop Owner",
        email="meera.shop@test.com",
        password_hash=hash_password("meera123"),
        role="SHOP_OWNER",
        location_id=new_shop.location_id,
    )
    wh2_manager = User(
        name="WH2 Manager",
        email="wh2.manager@test.com",
        password_hash=hash_password("wh2mgr123"),
        role="WAREHOUSE_MANAGER",
        location_id=wh2.location_id,
    )
    db_session.add_all([new_shop_owner, wh2_manager])
    db_session.commit()
    db_session.refresh(new_shop_owner)
    db_session.refresh(wh2_manager)

    shop_headers = {
        "Authorization": f"Bearer {create_access_token({'sub': str(new_shop_owner.user_id), 'email': new_shop_owner.email, 'role': new_shop_owner.role})}"
    }
    wh2_headers = {
        "Authorization": f"Bearer {create_access_token({'sub': str(wh2_manager.user_id), 'email': wh2_manager.email, 'role': wh2_manager.role})}"
    }
    wh1_headers = auth_headers("manager")

    # Newly registered shop places order explicitly targeting WH2
    create_res = client.post(
        "/api/v1/orders/",
        headers=shop_headers,
        json={
            "shop_id": new_shop.location_id,
            "warehouse_id": wh2.location_id,
            "items": [{"product_id": sample_product.product_id, "quantity_requested": "12.00"}],
        },
    )
    assert create_res.status_code == 201
    created = create_res.json()
    assert created["shop_name"] == "Indiranagar Fresh Mart"
    assert created["preferred_warehouse_id"] == wh2.location_id
    assert created["preferred_warehouse_name"] == "East Regional Warehouse"
    assert created["items"][0]["product_name"] == sample_product.product_name
    assert created["items"][0]["sku"] == sample_product.sku

    # WH2 manager immediately sees the order dynamically
    wh2_orders = client.get("/api/v1/orders/", headers=wh2_headers)
    assert wh2_orders.status_code == 200
    assert any(o["order_id"] == created["order_id"] for o in wh2_orders.json())

    # WH1 manager does NOT see orders for shops exclusively linked to WH2
    wh1_orders = client.get("/api/v1/orders/", headers=wh1_headers)
    assert wh1_orders.status_code == 200
    assert all(o["order_id"] != created["order_id"] for o in wh1_orders.json())

