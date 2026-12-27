from __future__ import annotations

from sqlalchemy import select

from app.database import SessionLocal
from app.models import InventoryMovement, OrderItem, SKU
from tests.helpers import auth_headers, login

P001 = {
    "name": "通勤保温杯",
    "category": "水杯",
    "description": "不锈钢保温杯，适合日常通勤",
    "image_url": "/assets/P001.svg",
    "status": "ACTIVE",
}


def test_public_catalog_search_filter_pagination_and_detail(client):
    listing = client.get("/products")
    assert listing.status_code == 200
    body = listing.json()
    assert body["total"] == 6 and body["page"] == 1 and body["page_size"] == 20
    assert [item["id"] for item in body["items"]] == [
        "P001",
        "P002",
        "P003",
        "P004",
        "P005",
        "P006",
    ]
    first_product = body["items"][0]
    assert first_product["name"] == "通勤保温杯"
    assert len(first_product["skus"]) == 3
    assert {sku["id"] for sku in first_product["skus"]} == {
        "S001-1",
        "S001-2",
        "S001-3",
    }
    assert "password" not in listing.text

    search = client.get("/products", params={"q": "保温杯"}).json()
    assert search["total"] == 1
    assert search["items"][0]["id"] == "P001"

    # q searches name and description, not just the title.
    description_search = client.get("/products", params={"q": "不锈钢"}).json()
    assert [item["id"] for item in description_search["items"]] == ["P001"]

    category = client.get("/products", params={"category": "水杯"}).json()
    assert [item["id"] for item in category["items"]] == ["P001", "P002"]

    empty = client.get("/products", params={"q": "不存在的商品"}).json()
    assert empty == {"items": [], "total": 0, "page": 1, "page_size": 20}

    page_one = client.get("/products", params={"page": 1, "page_size": 2}).json()
    page_two = client.get("/products", params={"page": 2, "page_size": 2}).json()
    assert [x["id"] for x in page_one["items"]] == ["P001", "P002"]
    assert [x["id"] for x in page_two["items"]] == ["P003", "P004"]
    assert page_one["total"] == page_two["total"] == 6

    detail = client.get("/products/P001")
    assert detail.status_code == 200
    p001 = detail.json()
    assert p001["name"] == "通勤保温杯"
    assert p001["status"] == "ACTIVE"
    sku_map = {sku["id"]: sku for sku in p001["skus"]}
    assert sku_map["S001-1"]["price_cents"] == 7900
    assert sku_map["S001-1"]["stock"] == 36
    assert sku_map["S001-2"]["stock"] == 4
    assert sku_map["S001-3"]["stock"] == 0
    assert sku_map["S001-1"]["attributes"] == {"颜色": "蓝色", "规格": "500ml"}
    assert client.get("/products/UNKNOWN").status_code == 404

    stock = client.get("/skus/S001-1/stock")
    assert stock.status_code == 200 and stock.json() == {"sku_id": "S001-1", "stock": 36}
    assert client.get("/skus/S001-3/stock").json()["stock"] == 0
    assert client.get("/skus/UNKNOWN/stock").status_code == 404


def test_catalog_query_validation_boundaries(client):
    for params in (
        {"page": 0},
        {"page": -1},
        {"page": "abc"},
        {"page_size": 0},
        {"page_size": 101},
        {"q": "x" * 101},
        {"category": "x" * 101},
    ):
        response = client.get("/products", params=params)
        assert response.status_code == 422, params
        assert response.json()["code"] == "VALIDATION_ERROR"
        assert set(response.json()) == {"code", "message"}


def test_admin_product_and_sku_management_preserves_history(client):
    admin = login(client, "admin", staff=True)
    support = login(client, "support", staff=True)
    customer = login(client, "demo01")

    # Only ADMIN may manage catalog/inventory endpoints.
    for method, path, body in (
        ("get", "/admin/products", None),
        ("post", "/admin/products", P001),
        ("get", "/admin/inventory", None),
        ("put", "/admin/skus/S001-1", {"name": "x", "attributes": {}, "price_cents": 1}),
        ("put", "/admin/skus/S001-1/stock", {"stock": 1, "reason": "x"}),
    ):
        kwargs = {"json": body} if body is not None else {}
        assert getattr(client, method)(path, **kwargs).status_code == 401
        assert (
            getattr(client, method)(
                path, headers=auth_headers(customer), **kwargs
            ).status_code
            == 403
        )
        assert (
            getattr(client, method)(
                path, headers=auth_headers(support), **kwargs
            ).status_code
            == 403
        )

    created = client.post(
        "/admin/products", headers=auth_headers(admin), json=P001
    )
    assert created.status_code == 201
    new_product = created.json()
    assert new_product["skus"] == []
    new_id = new_product["id"]

    sku_payload = {
        "name": "星银限定 500ml",
        "attributes": {"颜色": "星银", "规格": "500ml"},
        "price_cents": 12900,
        "stock": 7,
    }
    created_sku = client.post(
        f"/admin/products/{new_id}/skus",
        headers=auth_headers(admin),
        json=sku_payload,
    )
    assert created_sku.status_code == 201
    new_sku_id = created_sku.json()["id"]
    assert created_sku.json()["stock"] == 7
    with SessionLocal() as db:
        movements = list(
            db.scalars(
                select(InventoryMovement).where(
                    InventoryMovement.sku_id == new_sku_id
                )
            ).all()
        )
        assert len(movements) == 1
        assert movements[0].delta == 7 and movements[0].actor_id == "E001"
        assert movements[0].reason == "新建 SKU 初始库存"

    edited = client.put(
        f"/admin/products/{new_id}",
        headers=auth_headers(admin),
        json={**P001, "name": "银辉通勤保温杯"},
    )
    assert edited.status_code == 200 and edited.json()["name"] == "银辉通勤保温杯"
    assert client.get(f"/products/{new_id}").json()["name"] == "银辉通勤保温杯"

    # Editing SKU price/name never changes stock or existing order snapshots.
    with SessionLocal() as db:
        before = db.get(SKU, "S001-1")
        assert before is not None
        original_stock = before.stock
    edited_sku = client.put(
        "/admin/skus/S001-1",
        headers=auth_headers(admin),
        json={
            "name": "蓝色 500ml 新装",
            "attributes": {"颜色": "蓝色", "规格": "500ml"},
            "price_cents": 8800,
            "stock": 1,  # must be ignored because SKUEdit has no stock field
        },
    )
    assert edited_sku.status_code == 200
    assert edited_sku.json()["price_cents"] == 8800
    assert edited_sku.json()["stock"] == original_stock == 36
    with SessionLocal() as db:
        item = db.scalar(
            select(OrderItem).where(OrderItem.order_id == "O001", OrderItem.sku_id == "S001-1")
        )
        assert item is not None
        assert item.unit_price_cents == 7900
        assert item.product_name == "通勤保温杯"
        assert item.sku_name == "蓝色 500ml"

    # New orders use the new current price, not the historical snapshot.
    customer_token = customer
    order = client.post(
        "/orders",
        headers=auth_headers(customer_token),
        json={"items": [{"sku_id": "S001-1", "quantity": 1}]},
    )
    assert order.status_code == 201
    assert order.json()["total_cents"] == 8800
    assert order.json()["items"][0]["unit_price_cents"] == 8800


def test_off_shelf_product_is_hidden_and_cannot_be_ordered(client):
    admin = login(client, "admin", staff=True)
    inactive = client.put(
        "/admin/products/P001",
        headers=auth_headers(admin),
        json={**P001, "status": "INACTIVE"},
    )
    assert inactive.status_code == 200
    assert inactive.json()["status"] == "INACTIVE"
    assert client.get("/products").json()["total"] == 5
    assert client.get("/products/P001").status_code == 404
    assert client.get("/skus/S001-1/stock").status_code == 404

    admin_list = client.get(
        "/admin/products", headers=auth_headers(admin), params={"status": "INACTIVE"}
    )
    assert admin_list.status_code == 200
    assert [item["id"] for item in admin_list.json()["items"]] == ["P001"]

    customer = login(client, "demo01")
    order = client.post(
        "/orders",
        headers=auth_headers(customer),
        json={"items": [{"sku_id": "S001-1", "quantity": 1}]},
    )
    assert order.status_code == 409
    assert order.json()["code"] == "PRODUCT_INACTIVE"
    assert client.get("/skus/S001-1/stock").status_code == 404
    with SessionLocal() as db:
        sku = db.get(SKU, "S001-1")
        assert sku is not None and sku.stock == 36


def test_admin_product_filters_and_validation(client):
    admin = login(client, "admin", staff=True)
    headers = auth_headers(admin)
    listing = client.get("/admin/products", headers=headers)
    assert listing.status_code == 200 and listing.json()["total"] == 6
    assert (
        client.get(
            "/admin/products", headers=headers, params={"q": "收纳"}
        ).json()["items"][0]["id"]
        == "P004"
    )
    assert (
        client.get(
            "/admin/products", headers=headers, params={"category": "雨具"}
        ).json()["total"]
        == 1
    )
    assert (
        client.get(
            "/admin/products", headers=headers, params={"status": "ACTIVE"}
        ).json()["total"]
        == 6
    )
    assert (
        client.get(
            "/admin/products", headers=headers, params={"status": "BROKEN"}
        ).status_code
        == 422
    )
    assert (
        client.get(
            "/admin/products", headers=headers, params={"page_size": 101}
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/admin/products", headers=headers, json={**P001, "name": "   "}
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/admin/products",
            headers=headers,
            json={**P001, "status": "UNKNOWN"},
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/admin/products",
            headers=headers,
            json={k: v for k, v in P001.items() if k != "image_url"},
        ).status_code
        == 422
    )
