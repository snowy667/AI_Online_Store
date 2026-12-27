from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.mappers import order_page
from app.auth.dependencies import StaffUser
from app.database import get_db
from app.schemas import OrderOut, OrderPage, OrderStatus, ShipInput
from app.services.orders import OrderService

router = APIRouter(tags=["admin-orders"])


@router.get("/admin/orders", response_model=OrderPage, summary="后台订单")
def list_admin_orders(
    _: StaffUser,
    db: Annotated[Session, Depends(get_db)],
    q: Annotated[str | None, Query(max_length=100)] = None,
    status: Annotated[OrderStatus | None, Query()] = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 20,
) -> OrderPage:
    items, total = OrderService(db).list_admin_orders(
        q=q, status=status, page=page, page_size=page_size
    )
    return order_page(items, total, page, page_size)


@router.get("/admin/orders/{order_id}", response_model=OrderOut, summary="后台订单详情")
def get_admin_order(
    order_id: str,
    _: StaffUser,
    db: Annotated[Session, Depends(get_db)],
) -> OrderOut:
    return OrderOut.model_validate(OrderService(db).get_admin_order(order_id))


@router.post("/admin/orders/{order_id}/ship", response_model=OrderOut, summary="模拟发货")
def ship_order(
    order_id: str,
    payload: ShipInput,
    _: StaffUser,
    db: Annotated[Session, Depends(get_db)],
) -> OrderOut:
    return OrderOut.model_validate(OrderService(db).ship(order_id, payload))
