from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

from sqlalchemy import func, select

from app.database import SessionLocal
from app.errors import AppError
from app.models import AfterSale, InventoryMovement, Order, SKU, User
from app.repositories.users import UserRepository
from app.schemas import ReviewInput
from app.services.after_sales import AfterSaleService
from tests.helpers import auth_headers, login


def _apply(client, token: str, order_id: str = "O004", reason: str = "商品不符合预期"):
    return client.post(
        "/after-sales",
        headers=auth_headers(token),
        json={"order_id": order_id, "reason": reason},
    )


def test_apply_rules_ownership_and_duplicate_prevention(client):
    owner = login(client, "demo04")
    other = login(client, "demo01")
    headers = auth_headers(owner)

    invalid_reason = _apply(client, owner, reason="   ")
    assert invalid_reason.status_code == 422
    assert invalid_reason.json()["code"] == "VALIDATION_ERROR"
    assert (
        client.post(
            "/after-sales", headers=headers, json={"reason": "missing order"}
        ).status_code
        == 422
    )
    assert _apply(client, owner, "NOPE").status_code == 404
    assert _apply(client, other, "O004").status_code == 404

    # O001 is pending; only delivered orders are eligible.
    not_delivered = _apply(client, login(client, "demo01"), "O001")
    assert not_delivered.status_code == 409
    assert not_delivered.json()["code"] == "INVALID_STATE"

    created = _apply(client, owner)
    assert created.status_code == 201, created.text
    case = created.json()
    assert case["order_id"] == "O004"
    assert case["user_id"] == "U004"
    assert case["status"] == "PENDING"
    assert case["reason"] == "商品不符合预期"
    assert case["decision_reason"] is None
    assert case["reviewer_id"] is None
    assert case["reviewed_at"] is None
    assert case["created_at"].endswith("Z")

    duplicate = _apply(client, owner)
    assert duplicate.status_code == 409
    assert duplicate.json()["code"] == "AFTER_SALE_EXISTS"
    # The order remains delivered and stock is unchanged while pending.
    assert client.get("/orders/O004", headers=headers).json()["status"] == "DELIVERED"
    assert client.get("/skus/S004-1/stock").json()["stock"] == 50

    own_detail = client.get(f"/after-sales/{case['id']}", headers=headers)
    assert own_detail.status_code == 200 and own_detail.json()["id"] == case["id"]
    assert (
        client.get(
            f"/after-sales/{case['id']}", headers=auth_headers(other)
        ).status_code
        == 404
    )
    assert client.get("/after-sales", headers=headers).json()["total"] == 1
    assert client.get("/after-sales", headers=auth_headers(other)).json()["total"] == 0
    assert (
        client.get(
            "/after-sales", headers=headers, params={"status": "PENDING"}
        ).json()["total"]
        == 1
    )
    assert (
        client.get(
            "/after-sales", headers=headers, params={"status": "BAD"}
        ).status_code
        == 422
    )


def test_reject_keeps_order_and_stock_and_blocks_reapply(client):
    owner = login(client, "demo04")
    support = login(client, "support", staff=True)
    admin = login(client, "admin", staff=True)
    case = _apply(client, owner).json()
    case_path = f"/admin/after-sales/{case['id']}"

    # Customers cannot review, and staff endpoints require authentication.
    assert (
        client.post(
            case_path + "/review",
            headers=auth_headers(owner),
            json={"decision": "REJECTED", "reason": "无权限"},
        ).status_code
        == 403
    )
    assert client.post(
        case_path + "/review",
        json={"decision": "REJECTED", "reason": "未登录"},
    ).status_code == 401
    for payload in (
        {"decision": "REJECTED", "reason": " "},
        {"decision": "MAYBE", "reason": "bad"},
        {"decision": "REJECTED"},
        {"reason": "missing"},
    ):
        assert (
            client.post(
                case_path + "/review",
                headers=auth_headers(support),
                json=payload,
            ).status_code
            == 422
        )

    rejected = client.post(
        case_path + "/review",
        headers=auth_headers(support),
        json={"decision": "REJECTED", "reason": " 已核实不符合退货条件 "},
    )
    assert rejected.status_code == 200, rejected.text
    body = rejected.json()
    assert body["status"] == "REJECTED"
    assert body["decision_reason"] == "已核实不符合退货条件"
    assert body["reviewer_id"] == "E002"
    assert body["reviewed_at"].endswith("Z")

    order = client.get("/orders/O004", headers=auth_headers(owner)).json()
    assert order["status"] == "DELIVERED"
    assert client.get("/skus/S004-1/stock").json()["stock"] == 50
    with SessionLocal() as db:
        assert db.scalar(select(func.count()).select_from(InventoryMovement)) == 0

    repeat = client.post(
        case_path + "/review",
        headers=auth_headers(admin),
        json={"decision": "APPROVED", "reason": "重复审核"},
    )
    assert repeat.status_code == 409 and repeat.json()["code"] == "INVALID_STATE"
    reapply = _apply(client, owner)
    assert reapply.status_code == 409 and reapply.json()["code"] == "AFTER_SALE_EXISTS"
    assert client.get("/skus/S004-1/stock").json()["stock"] == 50


def test_approve_refunds_restores_stock_once_and_audits(client):
    owner = login(client, "demo04")
    support = login(client, "support", staff=True)
    admin = login(client, "admin", staff=True)
    case = _apply(client, owner).json()
    case_path = f"/admin/after-sales/{case['id']}"
    assert client.get(case_path, headers=auth_headers(admin)).status_code == 200
    assert (
        client.get(case_path, headers=auth_headers(owner)).status_code == 403
    )

    approved = client.post(
        case_path + "/review",
        headers=auth_headers(support),
        json={"decision": "APPROVED", "reason": "已模拟收货并退款"},
    )
    assert approved.status_code == 200, approved.text
    body = approved.json()
    assert body["status"] == "APPROVED"
    assert body["decision_reason"] == "已模拟收货并退款"
    assert body["reviewer_id"] == "E002"
    assert body["reviewed_at"].endswith("Z")

    assert client.get("/orders/O004", headers=auth_headers(owner)).json()["status"] == "REFUNDED"
    assert client.get("/skus/S004-1/stock").json()["stock"] == 51
    with SessionLocal() as db:
        order = db.get(Order, "O004")
        assert order is not None and order.total_cents == 2900
        movements = list(db.scalars(select(InventoryMovement)).all())
        assert len(movements) == 1
        assert (
            movements[0].sku_id,
            movements[0].delta,
            movements[0].actor_id,
            movements[0].order_id,
            movements[0].reason,
        ) == ("S004-1", 1, "E002", "O004", "售后退款恢复库存")

    repeat = client.post(
        case_path + "/review",
        headers=auth_headers(admin),
        json={"decision": "APPROVED", "reason": "重复审核"},
    )
    assert repeat.status_code == 409 and repeat.json()["code"] == "INVALID_STATE"
    assert client.get("/skus/S004-1/stock").json()["stock"] == 51
    assert client.get(case_path, headers=auth_headers(admin)).json()["status"] == "APPROVED"
    assert _apply(client, owner).status_code == 409


def test_full_multi_sku_flow_restores_each_line(client):
    customer = login(client, "demo01")
    support = login(client, "support", staff=True)
    admin = login(client, "admin", staff=True)
    headers = auth_headers(customer)
    order = client.post(
        "/orders",
        headers=headers,
        json={
            "items": [
                {"sku_id": "S001-1", "quantity": 2},
                {"sku_id": "S002-1", "quantity": 1},
            ]
        },
    ).json()
    order_id = order["id"]
    assert order["total_cents"] == 2 * 7900 + 4900
    assert client.get("/skus/S001-1/stock").json()["stock"] == 34
    assert client.get("/skus/S002-1/stock").json()["stock"] == 29
    assert client.post(f"/orders/{order_id}/pay", headers=headers).status_code == 200
    assert (
        client.post(
            f"/admin/orders/{order_id}/ship",
            headers=auth_headers(support),
            json={"carrier": "小满模拟快递", "tracking_no": "FULL-FLOW-1"},
        ).status_code
        == 200
    )
    assert (
        client.post(f"/orders/{order_id}/confirm-delivery", headers=headers).status_code
        == 200
    )
    applied = _apply(client, customer, order_id, "整单退货退款")
    assert applied.status_code == 201
    case_id = applied.json()["id"]
    approved = client.post(
        f"/admin/after-sales/{case_id}/review",
        headers=auth_headers(admin),
        json={"decision": "APPROVED", "reason": "模拟全额退款"},
    )
    assert approved.status_code == 200
    assert approved.json()["status"] == "APPROVED" and approved.json()["reviewer_id"] == "E001"
    detail = client.get(f"/orders/{order_id}", headers=headers).json()
    assert detail["status"] == "REFUNDED"
    assert detail["total_cents"] == 20700
    assert [(i["sku_id"], i["unit_price_cents"], i["quantity"]) for i in detail["items"]] == [
        ("S001-1", 7900, 2),
        ("S002-1", 4900, 1),
    ]
    assert client.get("/skus/S001-1/stock").json()["stock"] == 36
    assert client.get("/skus/S002-1/stock").json()["stock"] == 30
    with SessionLocal() as db:
        movements = list(
            db.scalars(
                select(InventoryMovement)
                .where(
                    InventoryMovement.order_id == order_id,
                    InventoryMovement.reason == "售后退款恢复库存",
                )
                .order_by(InventoryMovement.sku_id.asc())
            ).all()
        )
        assert [(m.sku_id, m.delta) for m in movements] == [
            ("S001-1", 2),
            ("S002-1", 1),
        ]


def test_concurrent_reviews_only_apply_side_effects_once(client):
    owner = login(client, "demo08")
    case = _apply(client, owner, "O008", "并发审核测试").json()
    barrier = Barrier(2)

    def worker(actor_id: str) -> tuple[str, str]:
        with SessionLocal() as db:
            actor = UserRepository(db).get_by_id(actor_id)
            assert actor is not None
            barrier.wait(timeout=5)
            try:
                result = AfterSaleService(db).review(
                    actor,
                    case["id"],
                    ReviewInput(decision="APPROVED", reason="并发批准"),
                )
                return "ok", result.status
            except AppError as exc:
                db.rollback()
                return "error", exc.code

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(worker, ["E001", "E002"]))
    assert sorted(results) == [("error", "INVALID_STATE"), ("ok", "APPROVED")]
    with SessionLocal() as db:
        stored = db.get(AfterSale, case["id"])
        assert stored is not None and stored.status == "APPROVED"
        order = db.get(Order, "O008")
        assert order is not None and order.status == "REFUNDED"
        sku = db.get(SKU, "S002-1")
        assert sku is not None and sku.stock == 31
        movements = list(
            db.scalars(
                select(InventoryMovement).where(InventoryMovement.order_id == "O008")
            ).all()
        )
        assert len(movements) == 1 and movements[0].delta == 1
