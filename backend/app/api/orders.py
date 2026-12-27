from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.mappers import order_page
from app.auth.dependencies import CustomerUser
from app.database import get_db
from app.schemas import CreateOrderInput, OrderOut, OrderPage, OrderStatus
from app.services.orders import OrderService

router = APIRouter(tags=["orders"])


@router.post("/orders", response_model=OrderOut, status_code=201, summary="创建待支付订单并预扣库存")
def create_order(
    payload: CreateOrderInput,
    user: CustomerUser,
    db: Annotated[Session, Depends(get_db)],
) -> OrderOut:
    order = OrderService(db).create_order(user, payload)
    return OrderOut.model_validate(order)


@router.get("/orders", response_model=OrderPage, summary="我的订单")
def list_orders(
    user: CustomerUser,
    db: Annotated[Session, Depends(get_db)],
    status: Annotated[OrderStatus | None, Query()] = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 20,
) -> OrderPage:
    items, total = OrderService(db).list_customer_orders(
        user, status=status, page=page, page_size=page_size
    )
    return order_page(items, total, page, page_size)


@router.get("/orders/{order_id}", response_model=OrderOut, summary="订单详情及物流")
def get_order(
    order_id: str,
    user: CustomerUser,
    db: Annotated[Session, Depends(get_db)],
) -> OrderOut:
    return OrderOut.model_validate(OrderService(db).get_customer_order(user, order_id))


@router.post("/orders/{order_id}/pay", response_model=OrderOut, summary="模拟支付")
def pay_order(
    order_id: str,
    user: CustomerUser,
    db: Annotated[Session, Depends(get_db)],
) -> OrderOut:
    return OrderOut.model_validate(OrderService(db).pay(user, order_id))


@router.post("/orders/{order_id}/cancel", response_model=OrderOut, summary="取消待支付订单")
def cancel_order(
    order_id: str,
    user: CustomerUser,
    db: Annotated[Session, Depends(get_db)],
) -> OrderOut:
    return OrderOut.model_validate(OrderService(db).cancel(user, order_id))


@router.post(
    "/orders/{order_id}/confirm-delivery",
    response_model=OrderOut,
    summary="确认收货",
)
def confirm_delivery(
    order_id: str,
    user: CustomerUser,
    db: Annotated[Session, Depends(get_db)],
) -> OrderOut:
    return OrderOut.model_validate(OrderService(db).confirm_delivery(user, order_id))
