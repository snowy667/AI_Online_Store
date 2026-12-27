from __future__ import annotations

from sqlalchemy.orm import Session

from app.errors import AppError
from app.models import User
from app.repositories.cart import CartRepository
from app.repositories.catalog import CatalogRepository
from app.schemas import CartItemOut, CartOut


class CartService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.cart = CartRepository(db)
        self.catalog = CatalogRepository(db)

    def get_cart(self, user: User) -> CartOut:
        items: list[CartItemOut] = []
        total = 0
        for cart_item, price_cents in self.cart.list_with_price(user.id):
            line_total = price_cents * cart_item.quantity
            total += line_total
            items.append(
                CartItemOut(
                    sku_id=cart_item.sku_id,
                    quantity=cart_item.quantity,
                    unit_price_cents=price_cents,
                    line_total_cents=line_total,
                )
            )
        return CartOut(items=items, total_cents=total)

    def set_item(self, user: User, sku_id: str, quantity: int) -> CartOut:
        if self.catalog.get_sku(sku_id) is None:
            raise AppError(404, "NOT_FOUND", "SKU 不存在")
        self.cart.set_quantity(user.id, sku_id, quantity)
        self.db.commit()
        return self.get_cart(user)

    def remove_item(self, user: User, sku_id: str) -> CartOut:
        self.cart.delete_item(user.id, sku_id)
        self.db.commit()
        return self.get_cart(user)
