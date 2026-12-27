from __future__ import annotations

import pytest
from sqlalchemy import func, select

from app.database import SessionLocal
from app.models import InventoryMovement, Order, OrderItem, SKU
from tests.helpers import auth_headers, login


def _stock(client, sku_id: str = "S001-1") -> int:
    return int(client.get(f"/skus/{sku_id}/stock").json()["stock"])


def test_create_order_prepares_snapshot_and_clears_cart(client):
    token = login(client, "demo01")
    headers = auth_headers(token)
    assert client.put("/cart/items/S001-1", headers=headers, json={"quantity": 2}).status_code == 200
    assert _stock(client) == 36

    created = client.post(
        "/orders",
        headers=headers,
        json={"items": [{"sku_id": "S001-1", "quantity": 2}]},
    )
    assert created.status_code == 201, created.text
    order = created.json()
    assert order["id"] not in {"O001", "O002"}
    assert order["user_id"] == "U001"
    assert order["status"] == "PENDING_PAYMENT"
    assert order["total_cents"] == 15800
    assert order["created_at"].endswith("Z")
    assert order["shipment"] is None
    assert order["items"] == [
        {
            "id": order["items"][0]["id"],
            "order_id": order["id"],
            "sku_id": "S001-1",
            "product_name": "通勤保温杯",
            "sku_name": "蓝色 500ml",
            "unit_price_cents": 7900,
            "quantity": 2,
        }
    ]
    assert _stock(client) == 34
    assert client.get("/cart", headers=headers).json() == {"items": [], "total_cents": 0}

    # Cross-end read uses the same persisted order.
    admin = login(client, "admin", staff=True)
    admin_view = client.get(
        f"/admin/orders/{order['id']}", headers=auth_headers(admin)
    )
    assert admin_view.status_code == 200
    assert admin_view.json()["total_cents"] == 15800

    with SessionLocal() as db:
        stored = db.get(Order, order["id"])
        assert stored is not None and stored.status == "PENDING_PAYMENT"
        item = db.scalar(
            select(OrderItem).where(OrderItem.order_id == order["id"])
        )
        assert item is not None and item.unit_price_cents == 7900
        movement = db.scalar(
            select(InventoryMovement).where(
                InventoryMovement.order_id == order["id"]
            )
        )
        assert movement is not None
        assert (movement.delta, movement.actor_id, movement.sku_id) == (
            -2,
            "U001",
            "S001-1",
        )
        sku = db.get(SKU, "S001-1")
        assert sku is not None and sku.stock == 34


def test_order_price_and_identity_come_from_server(client):
    token = login(client, "demo01")
    response = client.post(
        "/orders",
        headers=auth_headers(token),
        json={
            "items": [{"sku_id": "S001-1", "quantity": 2}],
            "total_cents": 1,
            "user_id": "U002",
            "status": "PAID",
            "unit_price_cents": 1,
        },
    )
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["user_id"] == "U001"
    assert body["status"] == "PENDING_PAYMENT"
    assert body["total_cents"] == 15800
    assert body["items"][0]["unit_price_cents"] == 7900
    assert _stock(client) == 34
    # The order must not appear in another customer's order list.
    other = login(client, "demo02")
    other_orders = client.get("/orders", headers=auth_headers(other)).json()
    assert body["id"] not in [item["id"] for item in other_orders["items"]]


def test_insufficient_stock_rolls_back_every_write(client):
    token = login(client, "demo01")
    response = client.post(
        "/orders",
        headers=auth_headers(token),
        json={
            "items": [
                {"sku_id": "S001-1", "quantity": 1},
                {"sku_id": "S001-3", "quantity": 1},
            ]
        },
    )
    assert response.status_code == 409
    assert response.json()["code"] == "INSUFFICIENT_STOCK"
    assert _stock(client, "S001-1") == 36
    assert _stock(client, "S001-3") == 0
    with SessionLocal() as db:
        assert db.scalar(select(func.count()).select_from(Order)) == 20
        assert db.scalar(select(func.count()).select_from(OrderItem)) == 20
        assert db.scalar(select(func.count()).select_from(InventoryMovement)) == 0


def test_order_input_bounds_and_business_errors(client):
    token = login(client, "demo01")
    headers = auth_headers(token)
    assert (
        client.post(
            "/orders", headers=headers, json={"items": [{"sku_id": "NOPE", "quantity": 1}]}
        ).status_code
        == 404
    )
    assert (
        client.post(
            "/orders",
            headers=headers,
            json={
                "items": [
                    {"sku_id": "S001-1", "quantity": 1},
                    {"sku_id": "S001-1", "quantity": 1},
                ]
            },
        ).status_code
        == 422
    )
    invalid_bodies = [
        {"items": []},
        {"items": "not-a-list"},
        {"items": [{"sku_id": "S001-1", "quantity": 0}]},
        {"items": [{"sku_id": "S001-1", "quantity": 100}]},
        {"items": [{"sku_id": "S001-1", "quantity": 1.5}]},
        {"items": [{"sku_id": "S001-1", "quantity": "2"}]},
        {"items": [{"sku_id": "S001-1", "quantity": True}]},
        {"items": [{"sku_id": "  ", "quantity": 1}]},
        {"items": [{"quantity": 1}]},
        {"items": [{"sku_id": "S001-1", "quantity": 1}] * 51},
    ]
    for body in invalid_bodies:
        response = client.post("/orders", headers=headers, json=body)
        assert response.status_code == 422, body
        assert response.json()["code"] == "VALIDATION_ERROR"
    assert client.get("/orders", headers=headers).json()["total"] == 2
    assert _stock(client) == 36

    admin = login(client, "admin", staff=True)
    client.put(
        "/admin/products/P001",
        headers=auth_headers(admin),
        json={
            "name": "通勤保温杯",
            "category": "水杯",
            "description": "不锈钢保温杯，适合日常通勤",
            "image_url": "/assets/P001.svg",
            "status": "INACTIVE",
        },
    )
    inactive = client.post(
        "/orders", headers=headers, json={"items": [{"sku_id": "S001-1", "quantity": 1}]}
    )
    assert inactive.status_code == 409
    assert inactive.json()["code"] == "PRODUCT_INACTIVE"
    assert client.get("/skus/S001-1/stock").status_code == 404
    with SessionLocal() as db:
        sku = db.get(SKU, "S001-1")
        assert sku is not None and sku.stock == 36


def test_pay_and_cancel_state_machine_and_stock(client):
    token = login(client, "demo01")
    headers = auth_headers(token)
    created = client.post(
        "/orders", headers=headers, json={"items": [{"sku_id": "S001-1", "quantity": 2}]}
    ).json()
    order_id = created["id"]
    assert _stock(client) == 34

    other = login(client, "demo02")
    assert (
        client.post(f"/orders/{order_id}/pay", headers=auth_headers(other)).status_code
        == 404
    )
    assert client.post(f"/orders/{order_id}/pay").status_code == 401
    support = login(client, "support", staff=True)
    assert (
        client.post(f"/orders/{order_id}/pay", headers=auth_headers(support)).status_code
        == 403
    )

    paid = client.post(f"/orders/{order_id}/pay", headers=headers)
    assert paid.status_code == 200 and paid.json()["status"] == "PAID"
    assert _stock(client) == 34
    repeat_pay = client.post(f"/orders/{order_id}/pay", headers=headers)
    assert repeat_pay.status_code == 409 and repeat_pay.json()["code"] == "INVALID_STATE"
    cancel_paid = client.post(f"/orders/{order_id}/cancel", headers=headers)
    assert cancel_paid.status_code == 409 and cancel_paid.json()["code"] == "INVALID_STATE"
    assert _stock(client) == 34

    created2 = client.post(
        "/orders", headers=headers, json={"items": [{"sku_id": "S002-1", "quantity": 1}]}
    ).json()
    order2 = created2["id"]
    assert _stock(client, "S002-1") == 29
    cancelled = client.post(f"/orders/{order2}/cancel", headers=headers)
    assert cancelled.status_code == 200 and cancelled.json()["status"] == "CANCELLED"
    assert _stock(client, "S002-1") == 30
    repeat_cancel = client.post(f"/orders/{order2}/cancel", headers=headers)
    assert repeat_cancel.status_code == 409 and repeat_cancel.json()["code"] == "INVALID_STATE"
    pay_cancelled = client.post(f"/orders/{order2}/pay", headers=headers)
    assert pay_cancelled.status_code == 409 and pay_cancelled.json()["code"] == "INVALID_STATE"
    assert _stock(client, "S002-1") == 30

    with SessionLocal() as db:
        movements = list(
            db.scalars(
                select(InventoryMovement)
                .where(InventoryMovement.order_id == order2)
                .order_by(InventoryMovement.created_at.asc())
            ).all()
        )
        assert [m.delta for m in movements] == [-1, 1]
        assert movements[1].reason == "取消订单恢复库存"


def test_customer_and_admin_order_lists_filters_sort_and_ownership(client):
    token = login(client, "demo01")
    headers = auth_headers(token)
    listing = client.get("/orders", headers=headers)
    assert listing.status_code == 200
    body = listing.json()
    assert body["total"] == 2
    assert [item["id"] for item in body["items"]] == ["O011", "O001"]
    assert all(item["user_id"] == "U001" for item in body["items"])

    pending = client.get("/orders", headers=headers, params={"status": "PENDING_PAYMENT"})
    assert [item["id"] for item in pending.json()["items"]] == ["O001"]
    assert client.get("/orders", headers=headers, params={"status": "BAD"}).status_code == 422
    assert client.get("/orders", headers=headers, params={"page": 0}).status_code == 422
    assert client.get("/orders/O002", headers=headers).status_code == 404
    assert client.get("/admin/orders", headers=headers).status_code == 403
    staff_on_customer = client.get(
        "/orders", headers=auth_headers(login(client, "admin", staff=True))
    )
    assert staff_on_customer.status_code == 403

    support = login(client, "support", staff=True)
    admin = login(client, "admin", staff=True)
    for staff_token in (support, admin):
        staff_headers = auth_headers(staff_token)
        all_orders = client.get("/admin/orders", headers=staff_headers)
        assert all_orders.status_code == 200 and all_orders.json()["total"] == 20
        assert [item["id"] for item in all_orders.json()["items"][:2]] == ["O020", "O019"]
        by_user = client.get(
            "/admin/orders", headers=staff_headers, params={"q": "U001"}
        ).json()
        assert [item["id"] for item in by_user["items"]] == ["O011", "O001"]
        by_order = client.get(
            "/admin/orders", headers=staff_headers, params={"q": "O004"}
        ).json()
        assert [item["id"] for item in by_order["items"]] == ["O004"]
        delivered = client.get(
            "/admin/orders", headers=staff_headers, params={"status": "DELIVERED"}
        ).json()
        assert delivered["total"] == 5
        assert client.get("/admin/orders/NOPE", headers=staff_headers).status_code == 404
        assert (
            client.get("/admin/orders/O001", headers=auth_headers(token)).status_code
            == 403
        )
