from __future__ import annotations

from uuid import uuid4

from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.errors import AppError
from app.models import AfterSale, User
from app.repositories.after_sales import AfterSaleRepository
from app.repositories.catalog import CatalogRepository
from app.repositories.inventory import InventoryRepository
from app.repositories.orders import OrderRepository
from app.schemas import AfterSaleInput, ReviewInput
from app.services.orders import now_utc


class AfterSaleService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.after_sales = AfterSaleRepository(db)
        self.orders = OrderRepository(db)
        self.catalog = CatalogRepository(db)
        self.movements = InventoryRepository(db)

    def apply(self, user: User, data: AfterSaleInput) -> AfterSale:
        order = self.orders.get_for_customer(data.order_id, user.id, for_update=True)
        if order is None:
            raise AppError(404, "NOT_FOUND", "订单不存在")
        existing = self.after_sales.get_by_order_id(order.id)
        if existing is not None:
            raise AppError(409, "AFTER_SALE_EXISTS", "该订单已存在售后记录，不能重复申请")
        if order.status != "DELIVERED":
            raise AppError(409, "INVALID_STATE", "仅已签收订单可以申请售后")
        after_sale = AfterSale(
            id=str(uuid4()),
            order_id=order.id,
            user_id=user.id,
            reason=data.reason,
            status="PENDING",
            decision_reason=None,
            reviewer_id=None,
            created_at=now_utc(),
            reviewed_at=None,
        )
        self.after_sales.add(after_sale)
        try:
            self.db.commit()
        except IntegrityError as exc:
            self.db.rollback()
            raise AppError(
                409, "AFTER_SALE_EXISTS", "该订单已存在售后记录，不能重复申请"
            ) from exc
        return after_sale

    def list_customer_after_sales(
        self, user: User, *, status: str | None, page: int, page_size: int
    ) -> tuple[list[AfterSale], int]:
        return self.after_sales.list(
            user_id=user.id,
            status=status,
            offset=(page - 1) * page_size,
            limit=page_size,
        )

    def get_customer_after_sale(self, user: User, case_id: str) -> AfterSale:
        after_sale = self.after_sales.get_by_id(case_id)
        if after_sale is None or after_sale.user_id != user.id:
            raise AppError(404, "NOT_FOUND", "售后工单不存在")
        return after_sale

    def list_admin_after_sales(
        self, *, status: str | None, page: int, page_size: int
    ) -> tuple[list[AfterSale], int]:
        return self.after_sales.list(
            user_id=None,
            status=status,
            offset=(page - 1) * page_size,
            limit=page_size,
        )

    def get_admin_after_sale(self, case_id: str) -> AfterSale:
        after_sale = self.after_sales.get_by_id(case_id)
        if after_sale is None:
            raise AppError(404, "NOT_FOUND", "售后工单不存在")
        return after_sale

    def review(self, actor: User, case_id: str, data: ReviewInput) -> AfterSale:
        after_sale = self.after_sales.get_by_id(case_id, for_update=True)
        if after_sale is None:
            raise AppError(404, "NOT_FOUND", "售后工单不存在")
        if after_sale.status != "PENDING":
            raise AppError(409, "INVALID_STATE", "该售后工单已审核，不能重复处理")

        order = self.orders.get_by_id(after_sale.order_id, for_update=True)
        if order is None:  # pragma: no cover - database invariant
            raise AppError(404, "NOT_FOUND", "售后关联订单不存在")
        if order.status != "DELIVERED":
            raise AppError(409, "INVALID_STATE", "订单当前状态不允许售后审核")

        reviewed_at = now_utc()
        if data.decision == "APPROVED":
            items = sorted(order.items, key=lambda item: item.sku_id)
            sku_ids = [item.sku_id for item in items]
            skus = self.catalog.get_skus_by_ids(sku_ids, for_update=True)
            if len(skus) != len(sku_ids):  # pragma: no cover - database invariant
                raise AppError(500, "INTERNAL_ERROR", "订单商品数据不完整")
            sku_map = {sku.id: sku for sku in skus}
            for item in items:
                sku = sku_map[item.sku_id]
                sku.stock += item.quantity
                self.movements.add_movement(
                    sku_id=sku.id,
                    delta=item.quantity,
                    reason="售后退款恢复库存",
                    actor_id=actor.id,
                    order_id=order.id,
                    created_at=reviewed_at,
                )
            order.status = "REFUNDED"

        after_sale.status = data.decision
        after_sale.decision_reason = data.reason
        after_sale.reviewer_id = actor.id
        after_sale.reviewed_at = reviewed_at
        self.db.commit()
        return after_sale
