from __future__ import annotations

from sqlalchemy import func, select

from app.database import SessionLocal
from app.models import Order, OrderItem, SKU, Shipment
from tests.helpers import auth_headers, login


def test_error_envelopes_cors_and_body_limit(client):
    # Unknown route -> unified 404 envelope.
    missing = client.get("/does-not-exist")
    assert missing.status_code == 404
    assert missing.json()["code"] == "NOT_FOUND"
    assert set(missing.json()) == {"code", "message"}

    # Method mismatch also uses the envelope.
    wrong_method = client.delete("/products")
    assert wrong_method.status_code == 405
    assert wrong_method.json()["code"] == "METHOD_NOT_ALLOWED"

    # Only allowed local frontend origins receive CORS approval.
    allowed = client.options(
        "/products",
        headers={
            "Origin": "http://localhost:3000",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert allowed.status_code == 200
    assert allowed.headers.get("access-control-allow-origin") == "http://localhost:3000"
    denied = client.options(
        "/products",
        headers={
            "Origin": "http://evil.example",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert denied.status_code == 400
    assert "access-control-allow-origin" not in denied.headers

    # Oversized request bodies are rejected before authentication/business logic.
    oversized = b'{"username":"' + b"a" * (1_048_576 + 10) + b'","password":"x"}'
    too_large = client.post(
        "/auth/login", content=oversized, headers={"Content-Type": "application/json"}
    )
    assert too_large.status_code == 413
    assert too_large.json()["code"] == "PAYLOAD_TOO_LARGE"

    # Invalid status filter values are validation errors, never silent success.
    customer = login(client, "demo01")
    bad_filter = client.get(
        "/orders", headers=auth_headers(customer), params={"status": "UNKNOWN"}
    )
    assert bad_filter.status_code == 422
    assert bad_filter.json()["code"] == "VALIDATION_ERROR"


def test_scenario_t05_rollback(client):
    """Fresh seed: S001-1 stock 36, S001-3 stock 0; mixed order must not partially write."""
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
    assert client.get("/skus/S001-1/stock").json()["stock"] == 36
    with SessionLocal() as db:
        assert db.scalar(select(func.count()).select_from(Order)) == 20
        assert db.scalar(select(func.count()).select_from(OrderItem)) == 20
        sku = db.get(SKU, "S001-1")
        assert sku is not None and sku.stock == 36


def test_scenario_t05_state(client):
    """Fresh seed O001 is pending payment; staff shipping must fail without a shipment."""
    support = login(client, "support", staff=True)
    response = client.post(
        "/admin/orders/O001/ship",
        headers=auth_headers(support),
        json={"carrier": "小满模拟快递", "tracking_no": "ILLEGAL-SHIP"},
    )
    assert response.status_code == 409
    assert response.json()["code"] == "INVALID_STATE"
    with SessionLocal() as db:
        count = db.scalar(
            select(func.count()).select_from(Shipment).where(Shipment.order_id == "O001")
        )
        assert count == 0
        order = db.get(Order, "O001")
        assert order is not None and order.status == "PENDING_PAYMENT"


def test_scenario_t06_role(client):
    """SUPPORT cannot modify stock; value stays unchanged."""
    support = login(client, "support", staff=True)
    response = client.put(
        "/admin/skus/S001-1/stock",
        headers=auth_headers(support),
        json={"stock": 1, "reason": "forbidden"},
    )
    assert response.status_code == 403
    assert response.json()["code"] == "FORBIDDEN"
    assert client.get("/skus/S001-1/stock").json()["stock"] == 36


def test_scenario_t01_import(client):
    """Changing stock then repeating seed preserves business change and row counts."""
    admin = login(client, "admin", staff=True)
    changed = client.put(
        "/admin/skus/S001-1/stock",
        headers=auth_headers(admin),
        json={"stock": 47, "reason": "重复导入保护测试"},
    )
    assert changed.status_code == 200 and changed.json()["stock"] == 47
    from pathlib import Path

    from app.config import get_settings
    from app.seed import run_seed
    from tests.conftest import DATASET_DIR

    code, message = run_seed(Path(DATASET_DIR), settings=get_settings())
    assert code == 0 and message.startswith("SKIPPED:")
    assert client.get("/skus/S001-1/stock").json()["stock"] == 47
    with SessionLocal() as db:
        assert db.scalar(select(func.count()).select_from(Order)) == 20
        assert db.scalar(select(func.count()).select_from(SKU)) == 18


def test_scenario_t04_reject(client):
    """demo04 O004 delivered: reject leaves order delivered and stock unchanged."""
    owner = login(client, "demo04")
    support = login(client, "support", staff=True)
    applied = client.post(
        "/after-sales",
        headers=auth_headers(owner),
        json={"order_id": "O004", "reason": "补充验收拒绝场景"},
    )
    assert applied.status_code == 201
    case_id = applied.json()["id"]
    reviewed = client.post(
        f"/admin/after-sales/{case_id}/review",
        headers=auth_headers(support),
        json={"decision": "REJECTED", "reason": "不符合条件"},
    )
    assert reviewed.status_code == 200 and reviewed.json()["status"] == "REJECTED"
    assert client.get("/orders/O004", headers=auth_headers(owner)).json()["status"] == "DELIVERED"
    assert client.get("/skus/S004-1/stock").json()["stock"] == 50
