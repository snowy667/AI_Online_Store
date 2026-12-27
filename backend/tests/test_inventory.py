from __future__ import annotations

from sqlalchemy import select

from app.database import SessionLocal
from app.models import InventoryMovement, SKU
from tests.helpers import auth_headers, login


def test_inventory_query_search_and_pagination(client):
    admin = login(client, "admin", staff=True)
    headers = auth_headers(admin)
    listing = client.get("/admin/inventory", headers=headers)
    assert listing.status_code == 200
    body = listing.json()
    assert body["total"] == 18 and len(body["items"]) == 18
    assert [item["id"] for item in body["items"][:3]] == ["S001-1", "S001-2", "S001-3"]
    assert body["items"][0]["stock"] == 36
    assert body["items"][2]["stock"] == 0

    by_id = client.get("/admin/inventory", headers=headers, params={"q": "S001-1"}).json()
    assert by_id["total"] == 1 and by_id["items"][0]["id"] == "S001-1"
    by_name = client.get("/admin/inventory", headers=headers, params={"q": "1000ml"}).json()
    assert [item["id"] for item in by_name["items"]] == ["S002-3", "S006-2"]
    page = client.get(
        "/admin/inventory", headers=headers, params={"page": 2, "page_size": 5}
    ).json()
    assert page["total"] == 18 and len(page["items"]) == 5
    assert page["items"][0]["id"] == "S002-3"

    for params in ({"page": 0}, {"page_size": 101}, {"q": "x" * 101}):
        response = client.get("/admin/inventory", headers=headers, params=params)
        assert response.status_code == 422
        assert response.json()["code"] == "VALIDATION_ERROR"


def test_stock_adjustment_is_absolute_audited_and_atomic(client):
    admin = login(client, "admin", staff=True)
    headers = auth_headers(admin)
    first = client.put(
        "/admin/skus/S001-1/stock",
        headers=headers,
        json={"stock": 10, "reason": " 盘点修正 "},
    )
    assert first.status_code == 200
    assert first.json() == {"sku_id": "S001-1", "stock": 10}
    second = client.put(
        "/admin/skus/S001-1/stock",
        headers=headers,
        json={"stock": 7, "reason": "再次盘点"},
    )
    assert second.status_code == 200 and second.json()["stock"] == 7

    with SessionLocal() as db:
        sku = db.get(SKU, "S001-1")
        assert sku is not None and sku.stock == 7
        movements = list(
            db.scalars(
                select(InventoryMovement)
                .where(InventoryMovement.sku_id == "S001-1")
                .order_by(InventoryMovement.created_at.asc())
            ).all()
        )
        assert [(m.delta, m.reason, m.actor_id) for m in movements] == [
            (-26, "盘点修正", "E001"),
            (-3, "再次盘点", "E001"),
        ]
        assert all(m.order_id is None for m in movements)

    for payload in (
        {"stock": -1, "reason": "bad"},
        {"stock": 1.5, "reason": "bad"},
        {"stock": "3", "reason": "bad"},
        {"stock": True, "reason": "bad"},
        {"stock": 3, "reason": "   "},
        {"stock": 3},
        {"reason": "missing stock"},
        {"stock": 3, "reason": "x" * 501},
    ):
        response = client.put(
            "/admin/skus/S001-1/stock", headers=headers, json=payload
        )
        assert response.status_code == 422, payload
        assert response.json()["code"] == "VALIDATION_ERROR"

    missing = client.put(
        "/admin/skus/NOPE/stock", headers=headers, json={"stock": 3, "reason": "x"}
    )
    assert missing.status_code == 404
    support = login(client, "support", staff=True)
    forbidden = client.put(
        "/admin/skus/S001-1/stock",
        headers=auth_headers(support),
        json={"stock": 99, "reason": "forbidden"},
    )
    assert forbidden.status_code == 403
    with SessionLocal() as db:
        sku = db.get(SKU, "S001-1")
        assert sku is not None and sku.stock == 7
