from typing import List, Optional
from sqlalchemy.orm import Session, joinedload
from app.models.order import Order, OrderItem


class OrderRepository:
    def __init__(self, db: Session):
        self.db = db

    def _base_query(self):
        return self.db.query(Order).options(
            joinedload(Order.shop),
            joinedload(Order.items).joinedload(OrderItem.product),
        )

    def get_by_id(self, order_id: int) -> Optional[Order]:
        return self._base_query().filter(Order.order_id == order_id).first()

    def list(
        self,
        shop_id: Optional[int] = None,
        shop_ids: Optional[List[int]] = None,
        status: Optional[str] = None,
        skip: int = 0,
        limit: int = 50,
    ) -> List[Order]:
        query = self._base_query()
        if shop_id is not None:
            query = query.filter(Order.shop_id == shop_id)
        if shop_ids is not None:
            if not shop_ids:
                return []
            query = query.filter(Order.shop_id.in_(shop_ids))
        if status:
            query = query.filter(Order.status == status.upper())
        return query.order_by(Order.order_date.desc(), Order.order_id.desc()).offset(skip).limit(limit).all()

    def create(self, order: Order) -> Order:
        self.db.add(order)
        self.db.commit()
        return self.get_by_id(order.order_id) or order

    def update(self, order: Order) -> Order:
        self.db.commit()
        return self.get_by_id(order.order_id) or order
