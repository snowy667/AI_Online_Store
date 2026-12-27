from __future__ import annotations

from uuid import uuid4

from sqlalchemy import delete, select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.orm import Session

from app.models import CartItem, SKU


class CartRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def list_with_price(self, user_id: str) -> list[tuple[CartItem, int]]:
        rows = self.db.execute(
            select(CartItem, SKU.price_cents)
            .join(SKU, SKU.id == CartItem.sku_id)
            .where(CartItem.user_id == user_id)
            .order_by(CartItem.sku_id.asc())
        ).all()
        return [(row[0], int(row[1])) for row in rows]

    def set_quantity(self, user_id: str, sku_id: str, quantity: int) -> None:
        statement = (
            pg_insert(CartItem)
            .values(id=str(uuid4()), user_id=user_id, sku_id=sku_id, quantity=quantity)
            .on_conflict_do_update(
                constraint="uq_cart_items_user_sku",
                set_={"quantity": quantity},
            )
        )
        self.db.execute(statement)

    def delete_item(self, user_id: str, sku_id: str) -> None:
        self.db.execute(
            delete(CartItem).where(CartItem.user_id == user_id, CartItem.sku_id == sku_id)
        )
