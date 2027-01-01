from decimal import Decimal
from typing import List, Optional
from fastapi import HTTPException, status
from sqlalchemy.orm import Session
from app.models.location import Location
from app.models.order import Order, OrderItem
from app.models.shop_warehouse import ShopWarehouse
from app.models.user import User
from app.repositories.location_repository import ShopWarehouseRepository
from app.repositories.order_repository import OrderRepository
from app.repositories.product_repository import ProductRepository
from app.schemas.order import OrderCreateRequest
from app.services.audit_service import AuditLogService


class OrderService:
    def __init__(self, db: Session):
        self.db = db
        self.order_repo = OrderRepository(db)
        self.prod_repo = ProductRepository(db)
        self.sw_repo = ShopWarehouseRepository(db)

    def _attach_preferred_warehouse(self, order: Order, warehouse_id: Optional[int] = None) -> Order:
        wh_id = warehouse_id
        if wh_id is None:
            pref = self.sw_repo.get_preferred_warehouse(order.shop_id)
            if pref:
                wh_id = pref.warehouse_id
            else:
                links = self.sw_repo.get_links_for_shop(order.shop_id)
                if links:
                    wh_id = links[0].warehouse_id
        order.preferred_warehouse_id = wh_id
        if wh_id is not None:
            wh = self.db.query(Location).filter(Location.location_id == wh_id).first()
            order.preferred_warehouse_name = wh.location_name if wh else None
        else:
            order.preferred_warehouse_name = None
        return order

    def create_order(self, user: User, req: OrderCreateRequest) -> Order:
        shop_id = req.shop_id or user.location_id
        if not shop_id:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Shop location ID must be specified.")
        if user.role == "SHOP_OWNER" and user.location_id != shop_id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Shop owners can only create orders for their own shop.")

        # Dynamically ensure shop-warehouse association when a target warehouse_id is specified
        target_warehouse_id = req.warehouse_id
        if target_warehouse_id is not None:
            wh = self.db.query(Location).filter(Location.location_id == target_warehouse_id).first()
            if not wh or wh.location_type not in ("MAIN_WAREHOUSE", "SUB_WAREHOUSE"):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Warehouse location {target_warehouse_id} is not a valid warehouse.",
                )
            existing_link = self.sw_repo.get_relationship(shop_id, target_warehouse_id)
            if not existing_link:
                existing_pref = self.sw_repo.get_preferred_warehouse(shop_id)
                new_link = ShopWarehouse(
                    shop_id=shop_id,
                    warehouse_id=target_warehouse_id,
                    is_preferred=(existing_pref is None),
                    priority=1 if existing_pref is None else 2,
                )
                self.sw_repo.create_or_update(new_link)

        # Identify preferred warehouse via shop_warehouse relationship
        preferred_wh = self.sw_repo.get_preferred_warehouse(shop_id)
        resolved_wh_id = target_warehouse_id or (preferred_wh.warehouse_id if preferred_wh else None)

        total_amount = Decimal("0.00")
        order_items_to_create = []

        for item in req.items:
            product = self.prod_repo.get_by_id(item.product_id)
            if not product:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Product {item.product_id} not found.")

            line_cost = item.quantity_requested * product.price
            total_amount += line_cost

            order_items_to_create.append(
                OrderItem(
                    product_id=item.product_id,
                    quantity_requested=item.quantity_requested,
                    quantity_allocated=Decimal("0.00"),
                )
            )

        order = Order(
            shop_id=shop_id,
            status="PENDING",
            total_amount=total_amount,
            expected_delivery=req.expected_delivery,
            items=order_items_to_create,
        )
        created = self.order_repo.create(order)
        self._attach_preferred_warehouse(created, warehouse_id=resolved_wh_id)
        AuditLogService.log_event(
            event_type="ORDER_CREATED",
            actor_id=user.user_id,
            actor_role=user.role,
            entity_type="ORDER",
            entity_id=created.order_id,
            location_id=created.shop_id,
            details={
                "total_amount": str(created.total_amount),
                "item_count": len(created.items),
                "status": created.status,
                "target_warehouse_id": resolved_wh_id,
            },
        )
        return created

    def cancel_order(self, user: User, order_id: int) -> Order:
        order = self.order_repo.get_by_id(order_id)
        if not order:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Order {order_id} not found.")
        if user.role == "SHOP_OWNER" and user.location_id != order.shop_id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Cannot cancel orders belonging to another shop.")

        if order.status not in ("PENDING", "PROCESSING"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Order in status '{order.status}' cannot be cancelled.",
            )

        previous_status = order.status
        order.status = "CANCELLED"
        updated = self.order_repo.update(order)
        self._attach_preferred_warehouse(updated)
        AuditLogService.log_event(
            event_type="ORDER_CANCELLED",
            actor_id=user.user_id,
            actor_role=user.role,
            entity_type="ORDER",
            entity_id=updated.order_id,
            location_id=updated.shop_id,
            details={"previous_status": previous_status, "new_status": "CANCELLED"},
        )
        return updated

    def get_by_id(self, user: User, order_id: int) -> Order:
        order = self.order_repo.get_by_id(order_id)
        if not order:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Order {order_id} not found.")
        if user.role == "SHOP_OWNER" and user.location_id != order.shop_id:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied to order.")
        return self._attach_preferred_warehouse(order)

    def list(self, user: User, shop_id: Optional[int] = None, status: Optional[str] = None, skip: int = 0, limit: int = 50) -> List[Order]:
        shop_ids: Optional[List[int]] = None
        if user.role == "SHOP_OWNER":
            shop_id = user.location_id
        elif user.role == "WAREHOUSE_MANAGER" and user.location_id is not None:
            links = self.sw_repo.get_links_for_warehouse(user.location_id)
            linked_shop_ids = [l.shop_id for l in links]
            if shop_id is not None:
                if shop_id not in linked_shop_ids:
                    return []
            else:
                shop_ids = linked_shop_ids

        orders = self.order_repo.list(shop_id=shop_id, shop_ids=shop_ids, status=status, skip=skip, limit=limit)
        unique_shop_ids = {o.shop_id for o in orders}
        pref_by_shop = {}
        wh_ids = set()
        if unique_shop_ids:
            links = (
                self.db.query(ShopWarehouse)
                .filter(ShopWarehouse.shop_id.in_(unique_shop_ids))
                .order_by(ShopWarehouse.is_preferred.desc(), ShopWarehouse.priority.asc())
                .all()
            )
            for l in links:
                if l.shop_id not in pref_by_shop:
                    pref_by_shop[l.shop_id] = l.warehouse_id
                    wh_ids.add(l.warehouse_id)
        wh_names = {}
        if wh_ids:
            for loc in self.db.query(Location).filter(Location.location_id.in_(wh_ids)).all():
                wh_names[loc.location_id] = loc.location_name

        for o in orders:
            wh_id = pref_by_shop.get(o.shop_id)
            o.preferred_warehouse_id = wh_id
            o.preferred_warehouse_name = wh_names.get(wh_id) if wh_id else None
        return orders
