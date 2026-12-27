from __future__ import annotations

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.models import Order, Shipment

from .catalog import like_pattern


class OrderRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def _conditions(
        self,
        *,
        user_id: str | None,
        status: str | None,
        q: str | None,
    ) -> list[object]:
        conditions: list[object] = []
        if user_id is not None:
            conditions.append(Order.user_id == user_id)
        if status is not None:
            conditions.append(Order.status == status)
        if q:
            pattern = like_pattern(q)
            conditions.append(
                or_(
                    Order.id.ilike(pattern, escape="\\"),
                    Order.user_id.ilike(pattern, escape="\\"),
                )
            )
        return conditions

    def list(
        self,
        *,
        user_id: str | None,
        status: str | None,
        q: str | None,
        offset: int,
        limit: int,
    ) -> tuple[list[Order], int]:
        conditions = self._conditions(user_id=user_id, status=status, q=q)
        total = int(
            self.db.scalar(select(func.count()).select_from(Order).where(*conditions)) or 0
        )
        statement = (
            select(Order)
            .where(*conditions)
            .order_by(Order.created_at.desc(), Order.id.desc())
            .offset(offset)
            .limit(limit)
        )
        return list(self.db.scalars(statement).all()), total

    def get_by_id(self, order_id: str, *, for_update: bool = False) -> Order | None:
        statement = select(Order).where(Order.id == order_id)
        if for_update:
            statement = statement.with_for_update()
        return self.db.scalar(statement)

    def get_for_customer(
        self, order_id: str, user_id: str, *, for_update: bool = False
    ) -> Order | None:
        statement = select(Order).where(Order.id == order_id, Order.user_id == user_id)
        if for_update:
            statement = statement.with_for_update()
        return self.db.scalar(statement)

    def add(self, order: Order) -> Order:
        self.db.add(order)
        return order

    def get_shipment(self, order_id: str, *, for_update: bool = False) -> Shipment | None:
        statement = select(Shipment).where(Shipment.order_id == order_id)
        if for_update:
            statement = statement.with_for_update()
        return self.db.scalar(statement)

    def add_shipment(self, shipment: Shipment) -> Shipment:
        self.db.add(shipment)
        return shipment
