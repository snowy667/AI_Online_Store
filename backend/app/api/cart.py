from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.auth.dependencies import CustomerUser
from app.database import get_db
from app.schemas import CartOut, QuantityInput
from app.services.cart import CartService

router = APIRouter(tags=["cart"])


@router.get("/cart", response_model=CartOut, summary="我的购物车")
def get_cart(
    user: CustomerUser,
    db: Annotated[Session, Depends(get_db)],
) -> CartOut:
    return CartService(db).get_cart(user)


@router.put("/cart/items/{sku_id}", response_model=CartOut, summary="设置购物车数量，非累加")
def set_cart_item(
    sku_id: str,
    payload: QuantityInput,
    user: CustomerUser,
    db: Annotated[Session, Depends(get_db)],
) -> CartOut:
    return CartService(db).set_item(user, sku_id, payload.quantity)


@router.delete("/cart/items/{sku_id}", response_model=CartOut, summary="删除购物车项")
def delete_cart_item(
    sku_id: str,
    user: CustomerUser,
    db: Annotated[Session, Depends(get_db)],
) -> CartOut:
    return CartService(db).remove_item(user, sku_id)
