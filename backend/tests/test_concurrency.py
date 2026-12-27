from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

from sqlalchemy import func, select

from app.database import SessionLocal
from app.errors import AppError
from app.models import InventoryMovement, Order, SKU
from app.repositories.users import UserRepository
from app.schemas import CreateOrderInput, OrderLineInput
from app.services.orders import OrderService
from tests.helpers import auth_headers, login


def test_concurrent_orders_cannot_oversell(client):
    barrier = Barrier(2)
    payload = CreateOrderInput(items=[OrderLineInput(sku_id="S001-2", quantity=3)])

    def worker() -> tuple[str, str]:
        with SessionLocal() as db:
            user = UserRepository(db).get_by_id("U001")
            assert user is not None
            barrier.wait(timeout=5)
            try:
                order = OrderService(db).create_order(user, payload)
                return "ok", order.id
            except AppError as exc:
                db.rollback()
                return "error", exc.code

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(lambda _: worker(), range(2)))
    assert sum(1 for kind, _ in results if kind == "ok") == 1
    errors = [value for kind, value in results if kind == "error"]
    assert errors == ["INSUFFICIENT_STOCK"]

    with SessionLocal() as db:
        sku = db.get(SKU, "S001-2")
        assert sku is not None and sku.stock == 1 >= 0
        new_orders = db.scalar(
            select(func.count()).select_from(Order).where(Order.id.notin_(["O001", "O002", "O003", "O004", "O005", "O006", "O007", "O008", "O009", "O010", "O011", "O012", "O013", "O014", "O015", "O016", "O017", "O018", "O019", "O020"]))
        )
        assert new_orders == 1
        movements = list(db.scalars(select(InventoryMovement)).all())
        assert len(movements) == 1 and movements[0].delta == -3


def test_pay_and_cancel_race_has_one_winner(client):
    token = login(client, "demo01")
    headers = auth_headers(token)
    order = client.post(
        "/orders", headers=headers, json={"items": [{"sku_id": "S001-1", "quantity": 2}]}
    ).json()
    order_id = order["id"]
    barrier = Barrier(2)

    def worker(action: str) -> tuple[str, str]:
        with SessionLocal() as db:
            user = UserRepository(db).get_by_id("U001")
            assert user is not None
            service = OrderService(db)
            barrier.wait(timeout=5)
            try:
                if action == "pay":
                    result = service.pay(user, order_id)
                else:
                    result = service.cancel(user, order_id)
                return "ok", result.status
            except AppError as exc:
                db.rollback()
                return "error", exc.code

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(worker, ["pay", "cancel"]))
    assert sum(1 for kind, _ in results if kind == "ok") == 1
    assert sum(1 for kind, _ in results if kind == "error") == 1
    assert [value for kind, value in results if kind == "ok"][0] in {"PAID", "CANCELLED"}

    with SessionLocal() as db:
        stored = db.get(Order, order_id)
        assert stored is not None
        sku = db.get(SKU, "S001-1")
        assert sku is not None
        if stored.status == "PAID":
            assert sku.stock == 34
            assert [m.delta for m in db.scalars(select(InventoryMovement)).all()] == [-2]
        else:
            assert stored.status == "CANCELLED"
            assert sku.stock == 36
            assert sorted(m.delta for m in db.scalars(select(InventoryMovement)).all()) == [
                -2,
                2,
            ]


def test_duplicate_concurrent_pay_only_once():
    with SessionLocal() as db:
        user = UserRepository(db).get_by_id("U001")
        assert user is not None
        order = OrderService(db).create_order(
            user, CreateOrderInput(items=[OrderLineInput(sku_id="S004-1", quantity=1)])
        )
        order_id = order.id

    barrier = Barrier(2)

    def worker() -> tuple[str, str]:
        with SessionLocal() as db:
            user = UserRepository(db).get_by_id("U001")
            assert user is not None
            barrier.wait(timeout=5)
            try:
                return "ok", OrderService(db).pay(user, order_id).status
            except AppError as exc:
                db.rollback()
                return "error", exc.code

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(lambda _: worker(), range(2)))
    assert sorted(results) == [("error", "INVALID_STATE"), ("ok", "PAID")]
    with SessionLocal() as db:
        stored = db.get(Order, order_id)
        assert stored is not None and stored.status == "PAID"
        movements = list(db.scalars(select(InventoryMovement)).all())
        assert len(movements) == 1 and movements[0].delta == -1
