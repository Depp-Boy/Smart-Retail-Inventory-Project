from sqlalchemy import BigInteger, Column, ForeignKey, Numeric, String
from sqlalchemy.orm import relationship
from app.models.base import Base, PK_TYPE


class OrderAllocation(Base):
    __tablename__ = "order_allocations"

    allocation_id = Column(PK_TYPE, primary_key=True, autoincrement=True)
    order_item_id = Column(BigInteger, ForeignKey("order_items.order_item_id"), nullable=False)
    source_location_id = Column(BigInteger, ForeignKey("locations.location_id"), nullable=False)
    allocated_quantity = Column(Numeric(12, 2), nullable=False)
    status = Column(String(50), nullable=False, default="ALLOCATED")
    # Statuses: ALLOCATED, RESERVED, DISPATCHED, DELIVERED, CANCELLED

    order_item = relationship("OrderItem", backref="allocations")
    source_location = relationship("Location")
    reservations = relationship("StockReservation", back_populates="allocation", cascade="all, delete-orphan")
    dispatch_items = relationship("DispatchItem", back_populates="allocation")
    tasks = relationship("WorkerTask", back_populates="allocation")

    @property
    def product_id(self):
        return self.order_item.product_id if self.order_item else None

    @property
    def product_name(self):
        if self.order_item and self.order_item.product:
            return getattr(self.order_item.product, "product_name", None) or getattr(self.order_item.product, "name", None)
        return None

    @property
    def order_id(self):
        return self.order_item.order_id if self.order_item else None

    @property
    def sku(self):
        return self.order_item.product.sku if self.order_item and self.order_item.product else None

    @property
    def requested_quantity(self):
        return self.order_item.quantity_requested if self.order_item else None

    @property
    def shop_name(self):
        if self.order_item and self.order_item.order and self.order_item.order.shop:
            return self.order_item.order.shop.location_name
        return None

    @property
    def source_location_name(self):
        return self.source_location.location_name if self.source_location else None

