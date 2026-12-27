from __future__ import annotations

from datetime import datetime, timezone
from uuid import uuid4

from sqlalchemy import delete
from sqlalchemy.orm import Session

from app.errors import AppError
from app.models import CartItem, Order, OrderItem, Shipment, User
from app.repositories.catalog import CatalogRepository
from app.repositories.inventory import InventoryRepository
from app.repositories.orders import OrderRepository
from app.schemas import CreateOrderInput, ShipInput


def now_utc() -> datetime:
    return datetime.now(timezone.utc)


class OrderService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.orders = OrderRepository(db)
        self.catalog = CatalogRepository(db)
        self.movements = InventoryRepository(db)

    def _get_owned(self, order_id: str, user: User, *, for_update: bool = False) -> Order:
        order = self.orders.get_for_customer(order_id, user.id, for_update=for_update)
        if order is None:
            raise AppError(404, "NOT_FOUND", "订单不存在")
        return order

    def _get_any(self, order_id: str, *, for_update: bool = False) -> Order:
        order = self.orders.get_by_id(order_id, for_update=for_update)
        if order is None:
            raise AppError(404, "NOT_FOUND", "订单不存在")
        return order

    def list_customer_orders(
        self, user: User, *, status: str | None, page: int, page_size: int
    ) -> tuple[list[Order], int]:
        return self.orders.list(
            user_id=user.id,
            status=status,
            q=None,
            offset=(page - 1) * page_size,
            limit=page_size,
        )

    def get_customer_order(self, user: User, order_id: str) -> Order:
        return self._get_owned(order_id, user)

    def list_admin_orders(
        self,
        *,
        q: str | None,
        status: str | None,
        page: int,
        page_size: int,
    ) -> tuple[list[Order], int]:
        cleaned = q.strip() if q and q.strip() else None
        return self.orders.list(
            user_id=None,
            status=status,
            q=cleaned,
            offset=(page - 1) * page_size,
            limit=page_size,
        )

    def get_admin_order(self, order_id: str) -> Order:
        return self._get_any(order_id)

    def create_order(self, user: User, data: CreateOrderInput) -> Order:
        sku_ids = [line.sku_id for line in data.items]
        if len(sku_ids) != len(set(sku_ids)):
            raise AppError(422, "VALIDATION_ERROR", "订单商品 SKU 不能重复")

        # All stock-bearing reads below participate in one transaction. SKU
        # locks are acquired in a global ascending order to avoid deadlocks.
        skus = self.catalog.get_skus_by_ids(sku_ids, for_update=True)
        sku_map = {sku.id: sku for sku in skus}
        if len(skus) != len(sku_ids):
            raise AppError(404, "NOT_FOUND", "订单中包含不存在的 SKU")

        product_ids = sorted({sku.product_id for sku in skus})
        products = self.catalog.get_products_by_ids(product_ids, for_update=True)
        product_map = {product.id: product for product in products}

        for sku in skus:
            product = product_map.get(sku.product_id)
            if product is None:
                raise AppError(404, "NOT_FOUND", "SKU 所属商品不存在")
            if product.status != "ACTIVE":
                raise AppError(
                    409, "PRODUCT_INACTIVE", f"商品「{product.name}」已下架，无法创建订单"
                )

        total_cents = 0
        for line in data.items:
            sku = sku_map[line.sku_id]
            if sku.stock < line.quantity:
                raise AppError(
                    409, "INSUFFICIENT_STOCK", f"「{sku.name}」可售库存不足"
                )
            total_cents += sku.price_cents * line.quantity

        created_at = now_utc()
        order_id = str(uuid4())
        order = Order(
            id=order_id,
            user_id=user.id,
            status="PENDING_PAYMENT",
            total_cents=total_cents,
            created_at=created_at,
        )
        self.orders.add(order)
        # Flush the order header before related rows that reference it (order
        # items and inventory movements) within the same transaction.
        self.db.flush()

        for line in data.items:
            sku = sku_map[line.sku_id]
            product = product_map[sku.product_id]
            sku.stock -= line.quantity
            order_item = OrderItem(
                id=str(uuid4()),
                order_id=order_id,
                sku_id=sku.id,
                product_name=product.name,
                sku_name=sku.name,
                unit_price_cents=sku.price_cents,
                quantity=line.quantity,
            )
            self.db.add(order_item)
            self.movements.add_movement(
                sku_id=sku.id,
                delta=-line.quantity,
                reason="下单预扣库存",
                actor_id=user.id,
                order_id=order_id,
                created_at=created_at,
            )
            self.db.execute(
                delete(CartItem).where(
                    CartItem.user_id == user.id, CartItem.sku_id == sku.id
                )
            )

        self.db.commit()
        return self._get_any(order_id)

    def pay(self, user: User, order_id: str) -> Order:
        order = self._get_owned(order_id, user, for_update=True)
        if order.status != "PENDING_PAYMENT":
            raise AppError(409, "INVALID_STATE", "仅待支付订单可以执行模拟支付")
        order.status = "PAID"
        self.db.commit()
        return order

    def cancel(self, user: User, order_id: str) -> Order:
        order = self._get_owned(order_id, user, for_update=True)
        if order.status != "PENDING_PAYMENT":
            raise AppError(409, "INVALID_STATE", "仅待支付订单可以取消")

        items = sorted(order.items, key=lambda item: item.sku_id)
        skus = self.catalog.get_skus_by_ids([item.sku_id for item in items], for_update=True)
        sku_map = {sku.id: sku for sku in skus}
        if len(skus) != len(items):  # pragma: no cover - defensive invariant
            raise AppError(500, "INTERNAL_ERROR", "订单商品数据不完整")
        for item in items:
            sku = sku_map.get(item.sku_id)
            if sku is None:  # pragma: no cover - defensive invariant
                raise AppError(500, "INTERNAL_ERROR", "订单商品数据不完整")
            sku.stock += item.quantity
            self.movements.add_movement(
                sku_id=sku.id,
                delta=item.quantity,
                reason="取消订单恢复库存",
                actor_id=user.id,
                order_id=order.id,
            )
        order.status = "CANCELLED"
        self.db.commit()
        return order

    def confirm_delivery(self, user: User, order_id: str) -> Order:
        order = self._get_owned(order_id, user, for_update=True)
        if order.status != "SHIPPED":
            raise AppError(409, "INVALID_STATE", "仅已发货订单可以确认收货")
        shipment = self.orders.get_shipment(order.id, for_update=True)
        if shipment is None:  # pragma: no cover - database invariant
            raise AppError(409, "INVALID_STATE", "订单物流记录不存在")
        delivered_at = now_utc()
        shipment.delivered_at = delivered_at
        order.status = "DELIVERED"
        self.db.commit()
        return order

    def ship(self, order_id: str, data: ShipInput) -> Order:
        order = self._get_any(order_id, for_update=True)
        if order.status != "PAID":
            raise AppError(409, "INVALID_STATE", "仅已支付订单可以发货")
        shipped_at = now_utc()
        shipment = Shipment(
            id=str(uuid4()),
            order_id=order.id,
            carrier=data.carrier,
            tracking_no=data.tracking_no,
            shipped_at=shipped_at,
            delivered_at=None,
        )
        # Assign through the relationship so the already-loaded response object
        # exposes the newly created shipment instead of a cached None.
        order.shipment = shipment
        order.status = "SHIPPED"
        self.db.commit()
        return order
