from __future__ import annotations

import argparse
import json
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from uuid import uuid4

from sqlalchemy import delete, func, select, text
from sqlalchemy.orm import Session

from app.auth.security import hash_password
from app.config import Settings, get_settings
from app.database import SessionLocal
from app.models import (
    AfterSale,
    CartItem,
    InventoryMovement,
    Order,
    OrderItem,
    Product,
    SeedVersion,
    Shipment,
    SKU,
    User,
)

SEED_LOCK_KEY = 2026122701
RESET_ALLOWED_ENVS = {"demo", "test"}


class SeedFailure(RuntimeError):
    pass


def _parse_time(value: str) -> datetime:
    parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    if parsed.tzinfo is None:
        parsed = parsed.replace(tzinfo=timezone.utc)
    return parsed.astimezone(timezone.utc)


def load_seed(dataset_dir: Path) -> tuple[Path, dict[str, Any]]:
    seed_file = dataset_dir / "seed.json"
    if not dataset_dir.is_dir() or not seed_file.is_file():
        raise SeedFailure(f"种子数据目录或 seed.json 不存在：{dataset_dir}")
    try:
        data = json.loads(seed_file.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise SeedFailure(f"无法读取种子数据：{exc}") from exc
    required = {
        "version",
        "users",
        "products",
        "skus",
        "orders",
        "order_items",
        "shipments",
        "after_sales",
    }
    missing = sorted(required - set(data))
    if missing:
        raise SeedFailure(f"种子数据缺少字段：{', '.join(missing)}")
    return seed_file, data


def _reset_known_business_tables(db: Session) -> None:
    """Delete only tables owned by this application; never runs DDL."""
    for model in (
        InventoryMovement,
        AfterSale,
        CartItem,
        Shipment,
        OrderItem,
        Order,
        SKU,
        Product,
        SeedVersion,
        User,
    ):
        db.execute(delete(model))
    db.flush()


def import_dataset(db: Session, data: dict[str, Any]) -> None:
    now = datetime.now(timezone.utc)
    db.add(
        SeedVersion(
            id=str(uuid4()),
            version=str(data["version"]),
            imported_at=now,
        )
    )

    for raw in data["users"]:
        db.add(
            User(
                id=raw["id"],
                username=raw["username"],
                password_hash=hash_password(raw["password"]),
                role=raw["role"],
                display_name=raw["display_name"],
            )
        )
    db.flush()

    for raw in data["products"]:
        db.add(
            Product(
                id=raw["id"],
                name=raw["name"],
                category=raw["category"],
                description=raw["description"],
                image_url=raw["image_url"],
                status=raw["status"],
            )
        )
    db.flush()

    for raw in data["skus"]:
        db.add(
            SKU(
                id=raw["id"],
                product_id=raw["product_id"],
                name=raw["name"],
                attributes=raw["attributes"],
                price_cents=int(raw["price_cents"]),
                stock=int(raw["stock"]),
            )
        )
    db.flush()

    for raw in data["orders"]:
        db.add(
            Order(
                id=raw["id"],
                user_id=raw["user_id"],
                status=raw["status"],
                total_cents=int(raw["total_cents"]),
                created_at=_parse_time(raw["created_at"]),
            )
        )
    db.flush()

    for raw in data["order_items"]:
        db.add(
            OrderItem(
                id=raw["id"],
                order_id=raw["order_id"],
                sku_id=raw["sku_id"],
                product_name=raw["product_name"],
                sku_name=raw["sku_name"],
                unit_price_cents=int(raw["unit_price_cents"]),
                quantity=int(raw["quantity"]),
            )
        )
    db.flush()

    for raw in data["shipments"]:
        db.add(
            Shipment(
                id=raw["id"],
                order_id=raw["order_id"],
                carrier=raw["carrier"],
                tracking_no=raw["tracking_no"],
                shipped_at=_parse_time(raw["shipped_at"]),
                delivered_at=(
                    _parse_time(raw["delivered_at"]) if raw.get("delivered_at") else None
                ),
            )
        )
    db.flush()

    for raw in data["after_sales"]:
        db.add(
            AfterSale(
                id=raw["id"],
                order_id=raw["order_id"],
                user_id=raw["user_id"],
                reason=raw["reason"],
                status=raw["status"],
                decision_reason=raw.get("decision_reason"),
                reviewer_id=raw.get("reviewer_id"),
                created_at=_parse_time(raw["created_at"]),
                reviewed_at=(
                    _parse_time(raw["reviewed_at"]) if raw.get("reviewed_at") else None
                ),
            )
        )
    db.flush()


def run_seed(
    dataset_dir: Path,
    *,
    reset: bool = False,
    confirm_demo_reset: bool = False,
    settings: Settings | None = None,
) -> tuple[int, str]:
    settings = settings or get_settings()
    if confirm_demo_reset and not reset:
        return 2, "REFUSED: --confirm-demo-reset 只能与 --reset 一起使用。"
    if reset:
        if settings.app_env not in RESET_ALLOWED_ENVS:
            return 2, "REFUSED: 数据重置仅允许 APP_ENV=demo 或 test。"
        if not confirm_demo_reset:
            return 2, "REFUSED: 重置必须同时提供 --confirm-demo-reset。"

    _, data = load_seed(dataset_dir)
    version = str(data["version"])
    with SessionLocal() as db:
        try:
            # Serialize concurrent seed invocations on the same database.
            db.execute(text("SELECT pg_advisory_xact_lock(:key)"), {"key": SEED_LOCK_KEY})

            if reset:
                _reset_known_business_tables(db)
            else:
                versions = list(db.scalars(select(SeedVersion.version).order_by(SeedVersion.version)))
                if versions:
                    db.rollback()
                    return (
                        0,
                        f"SKIPPED: 种子已导入（{', '.join(versions)}），保留现有业务数据。",
                    )
                existing_users = int(
                    db.scalar(select(func.count()).select_from(User)) or 0
                )
                if existing_users:
                    db.rollback()
                    return (
                        3,
                        "REFUSED: 数据库已有业务数据但没有种子版本记录；"
                        "请确认目标环境后使用 --reset --confirm-demo-reset。",
                    )

            import_dataset(db, data)
            db.commit()
        except Exception:
            db.rollback()
            raise

    return (
        0,
        f"IMPORTED: {version}（用户 {len(data['users'])}、商品 {len(data['products'])}、"
        f"SKU {len(data['skus'])}、订单 {len(data['orders'])}、"
        f"售后 {len(data['after_sales'])}）。",
    )


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Import the packaged base-commerce seed into the configured database."
    )
    parser.add_argument(
        "--dataset",
        required=True,
        type=Path,
        help="Directory containing seed.json (e.g. /app/datasets/base-commerce).",
    )
    parser.add_argument(
        "--reset",
        action="store_true",
        help="Delete only known business tables before importing. demo/test only.",
    )
    parser.add_argument(
        "--confirm-demo-reset",
        action="store_true",
        help="Explicitly confirm the demo/test reset target.",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    args = _build_parser().parse_args(argv)
    try:
        code, message = run_seed(
            args.dataset,
            reset=args.reset,
            confirm_demo_reset=args.confirm_demo_reset,
        )
    except SeedFailure as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1
    stream = sys.stdout if code == 0 else sys.stderr
    print(message, file=stream)
    return code


if __name__ == "__main__":
    raise SystemExit(main())
