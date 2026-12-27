from __future__ import annotations

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import AfterSale


class AfterSaleRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def get_by_id(self, case_id: str, *, for_update: bool = False) -> AfterSale | None:
        statement = select(AfterSale).where(AfterSale.id == case_id)
        if for_update:
            statement = statement.with_for_update()
        return self.db.scalar(statement)

    def get_by_order_id(self, order_id: str) -> AfterSale | None:
        return self.db.scalar(select(AfterSale).where(AfterSale.order_id == order_id))

    def list(
        self,
        *,
        user_id: str | None,
        status: str | None,
        offset: int,
        limit: int,
    ) -> tuple[list[AfterSale], int]:
        conditions: list[object] = []
        if user_id is not None:
            conditions.append(AfterSale.user_id == user_id)
        if status is not None:
            conditions.append(AfterSale.status == status)
        total = int(
            self.db.scalar(select(func.count()).select_from(AfterSale).where(*conditions)) or 0
        )
        statement = (
            select(AfterSale)
            .where(*conditions)
            .order_by(AfterSale.id.asc())
            .offset(offset)
            .limit(limit)
        )
        return list(self.db.scalars(statement).all()), total

    def add(self, after_sale: AfterSale) -> AfterSale:
        self.db.add(after_sale)
        return after_sale
