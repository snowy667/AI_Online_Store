from __future__ import annotations

from sqlalchemy import func, select

from app.database import SessionLocal
from app.models import Order, Shipment, SKU
from tests.helpers import auth_headers, login


def test_ship_only_paid_order_by_staff_and_single_shipment(client):
    admin = login(client, "admin", staff=True)
    support = login(client, "support", staff=True)
    customer = login(client, "demo02")

    customer_forbidden = client.post(
        "/admin/orders/O002/ship",
        headers=auth_headers(customer),
        json={"carrier": "小满模拟快递", "tracking_no": "DEMO-NEW-002"},
    )
    assert customer_forbidden.status_code == 403
    assert client.post(
        "/admin/orders/O002/ship",
        json={"carrier": "小满模拟快递", "tracking_no": "DEMO-NEW-002"},
    ).status_code == 401

    for payload in (
        {"carrier": "   ", "tracking_no": "X"},
        {"carrier": "A", "tracking_no": "   "},
        {"carrier": "A"},
        {"tracking_no": "X"},
        {"carrier": 1, "tracking_no": "X"},
    ):
        response = client.post(
            "/admin/orders/O002/ship", headers=auth_headers(admin), json=payload
        )
        assert response.status_code == 422, payload
        assert response.json()["code"] == "VALIDATION_ERROR"

    shipped = client.post(
        "/admin/orders/O002/ship",
        headers=auth_headers(admin),
        json={"carrier": "小满模拟快递", "tracking_no": "DEMO-NEW-002"},
    )
    assert shipped.status_code == 200, shipped.text
    body = shipped.json()
    assert body["status"] == "SHIPPED"
    assert body["shipment"]["carrier"] == "小满模拟快递"
    assert body["shipment"]["tracking_no"] == "DEMO-NEW-002"
    assert body["shipment"]["delivered_at"] is None
    assert body["shipment"]["shipped_at"].endswith("Z")

    repeat = client.post(
        "/admin/orders/O002/ship",
        headers=auth_headers(support),
        json={"carrier": "小满模拟快递", "tracking_no": "DEMO-NEW-OTHER"},
    )
    assert repeat.status_code == 409 and repeat.json()["code"] == "INVALID_STATE"
    with SessionLocal() as db:
        count = db.scalar(
            select(func.count())
            .select_from(Shipment)
            .where(Shipment.order_id == "O002")
        )
        assert count == 1
        shipment = db.scalar(select(Shipment).where(Shipment.order_id == "O002"))
        assert shipment is not None and shipment.tracking_no == "DEMO-NEW-002"

    pending = client.post(
        "/admin/orders/O001/ship",
        headers=auth_headers(support),
        json={"carrier": "小满模拟快递", "tracking_no": "BAD-STATE"},
    )
    assert pending.status_code == 409 and pending.json()["code"] == "INVALID_STATE"
    assert client.get("/admin/orders/NOPE", headers=auth_headers(support)).status_code == 404
    assert client.post(
        "/admin/orders/NOPE/ship",
        headers=auth_headers(support),
        json={"carrier": "A", "tracking_no": "B"},
    ).status_code == 404

    # SUPPORT and ADMIN both have fulfillment capability.
    support_ship = client.post(
        "/admin/orders/O006/ship",
        headers=auth_headers(support),
        json={"carrier": "小满模拟快递", "tracking_no": "SUP-006"},
    )
    assert support_ship.status_code == 200
    assert support_ship.json()["status"] == "SHIPPED"

    # The consumer sees the same shipment written by the staff side.
    customer_view = client.get("/orders/O002", headers=auth_headers(customer))
    assert customer_view.status_code == 200
    assert customer_view.json()["status"] == "SHIPPED"
    assert customer_view.json()["shipment"]["tracking_no"] == "DEMO-NEW-002"


def test_confirm_delivery_only_owner_in_shipped_state(client):
    owner = login(client, "demo03")
    other = login(client, "demo02")
    support = login(client, "support", staff=True)

    assert (
        client.post(
            "/orders/O003/confirm-delivery", headers=auth_headers(other)
        ).status_code
        == 404
    )
    assert (
        client.post(
            "/orders/O003/confirm-delivery", headers=auth_headers(support)
        ).status_code
        == 403
    )
    assert client.post("/orders/O003/confirm-delivery").status_code == 401
    # Pending and delivered orders are invalid input states for confirmation.
    demo01 = login(client, "demo01")
    assert (
        client.post(
            "/orders/O001/confirm-delivery", headers=auth_headers(demo01)
        ).status_code
        == 409
    )
    demo04 = login(client, "demo04")
    assert (
        client.post(
            "/orders/O004/confirm-delivery", headers=auth_headers(demo04)
        ).status_code
        == 409
    )

    confirmed = client.post("/orders/O003/confirm-delivery", headers=auth_headers(owner))
    assert confirmed.status_code == 200, confirmed.text
    body = confirmed.json()
    assert body["status"] == "DELIVERED"
    assert body["shipment"]["delivered_at"] is not None
    assert body["shipment"]["delivered_at"].endswith("Z")
    # Confirmation never changes stock.
    with SessionLocal() as db:
        sku = db.get(SKU, "S003-1")
        assert sku is not None and sku.stock == 20
        order = db.get(Order, "O003")
        assert order is not None and order.status == "DELIVERED"

    repeat = client.post("/orders/O003/confirm-delivery", headers=auth_headers(owner))
    assert repeat.status_code == 409 and repeat.json()["code"] == "INVALID_STATE"


def test_ship_then_confirm_visible_on_both_ends(client):
    admin = login(client, "admin", staff=True)
    owner = login(client, "demo02")
    client.post(
        "/admin/orders/O002/ship",
        headers=auth_headers(admin),
        json={"carrier": "小满模拟快递", "tracking_no": "CROSS-END-002"},
    )
    before = client.get("/orders/O002", headers=auth_headers(owner)).json()
    assert before["status"] == "SHIPPED" and before["shipment"]["delivered_at"] is None

    confirmed = client.post("/orders/O002/confirm-delivery", headers=auth_headers(owner))
    assert confirmed.status_code == 200
    admin_view = client.get("/admin/orders/O002", headers=auth_headers(admin)).json()
    assert admin_view["status"] == "DELIVERED"
    assert admin_view["shipment"]["delivered_at"] is not None
