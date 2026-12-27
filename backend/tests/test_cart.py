from __future__ import annotations

from tests.helpers import auth_headers, login


def test_cart_set_update_delete_and_totals(client):
    token = login(client, "demo01")
    headers = auth_headers(token)
    empty = client.get("/cart", headers=headers)
    assert empty.status_code == 200
    assert empty.json() == {"items": [], "total_cents": 0}

    added = client.put("/cart/items/S001-1", headers=headers, json={"quantity": 2})
    assert added.status_code == 200
    assert added.json() == {
        "items": [
            {
                "sku_id": "S001-1",
                "quantity": 2,
                "unit_price_cents": 7900,
                "line_total_cents": 15800,
            }
        ],
        "total_cents": 15800,
    }
    # Cart never reserves inventory.
    assert client.get("/skus/S001-1/stock").json()["stock"] == 36

    # PUT is an absolute set, not an increment.
    replaced = client.put("/cart/items/S001-1", headers=headers, json={"quantity": 3})
    assert replaced.json()["items"][0]["quantity"] == 3
    assert replaced.json()["total_cents"] == 23700
    assert client.get("/cart", headers=headers).json()["total_cents"] == 23700

    second = client.put("/cart/items/S002-1", headers=headers, json={"quantity": 1})
    assert second.json()["total_cents"] == 23700 + 4900
    assert [i["sku_id"] for i in second.json()["items"]] == ["S001-1", "S002-1"]

    deleted = client.delete("/cart/items/S001-1", headers=headers)
    assert deleted.status_code == 200
    assert [i["sku_id"] for i in deleted.json()["items"]] == ["S002-1"]
    assert deleted.json()["total_cents"] == 4900

    # Deletion is idempotent and returns the current cart.
    again = client.delete("/cart/items/S001-1", headers=headers)
    assert again.status_code == 200 and again.json()["items"][0]["sku_id"] == "S002-1"
    no_such_sku = client.delete("/cart/items/NO-SUCH-SKU", headers=headers)
    assert no_such_sku.status_code == 200


def test_cart_validation_ownership_role_and_current_price(client):
    token = login(client, "demo01")
    other_token = login(client, "demo02")
    headers = auth_headers(token)

    for payload in (
        {"quantity": 0},
        {"quantity": 100},
        {"quantity": -1},
        {"quantity": 1.0},
        {"quantity": "2"},
        {"quantity": True},
        {},
        {"quantity": 2, "unit_price_cents": 1},
    ):
        response = client.put("/cart/items/S001-1", headers=headers, json=payload)
        if payload.get("unit_price_cents") == 1:
            # Extra fields are ignored; the valid quantity still applies.
            assert response.status_code == 200 and response.json()["total_cents"] == 15800
        else:
            assert response.status_code == 422, payload
            assert response.json()["code"] == "VALIDATION_ERROR"

    assert (
        client.put(
            "/cart/items/NOPE", headers=headers, json={"quantity": 1}
        ).status_code
        == 404
    )
    # Carts are isolated per consumer.
    assert client.get("/cart", headers=auth_headers(other_token)).json()["items"] == []
    admin = login(client, "admin", staff=True)
    assert client.get("/cart", headers=auth_headers(admin)).status_code == 403
    assert client.get("/cart").status_code == 401

    # Cart prices are read live from the SKU; snapshots only start at order time.
    admin_headers = auth_headers(admin)
    client.put(
        "/admin/skus/S001-1",
        headers=admin_headers,
        json={
            "name": "蓝色 500ml",
            "attributes": {"颜色": "蓝色", "规格": "500ml"},
            "price_cents": 9900,
        },
    )
    cart = client.get("/cart", headers=headers).json()
    assert cart["items"][0]["unit_price_cents"] == 9900
    assert cart["total_cents"] == 19800
