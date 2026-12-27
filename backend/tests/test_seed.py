from __future__ import annotations

from pathlib import Path

from sqlalchemy import func, select

from app.config import get_settings
from app.database import SessionLocal
from app.models import (
    AfterSale,
    InventoryMovement,
    Order,
    OrderItem,
    Product,
    SeedVersion,
    Shipment,
    SKU,
    User,
)
from app.seed import run_seed
from tests.conftest import DATASET_DIR


def _counts() -> dict[str, int]:
    with SessionLocal() as db:
        return {
            "users": int(db.scalar(select(func.count()).select_from(User)) or 0),
            "products": int(db.scalar(select(func.count()).select_from(Product)) or 0),
            "skus": int(db.scalar(select(func.count()).select_from(SKU)) or 0),
            "orders": int(db.scalar(select(func.count()).select_from(Order)) or 0),
            "order_items": int(
                db.scalar(select(func.count()).select_from(OrderItem)) or 0
            ),
            "shipments": int(db.scalar(select(func.count()).select_from(Shipment)) or 0),
            "after_sales": int(
                db.scalar(select(func.count()).select_from(AfterSale)) or 0
            ),
            "seed_versions": int(
                db.scalar(select(func.count()).select_from(SeedVersion)) or 0
            ),
        }


def test_real_seed_command_imports_hashed_data_and_is_idempotent():
    code, message = run_seed(
        Path(DATASET_DIR), reset=True, confirm_demo_reset=True, settings=get_settings()
    )
    assert code == 0, message
    assert message.startswith("IMPORTED: base-commerce-v1")
    assert _counts() == {
        "users": 12,
        "products": 6,
        "skus": 18,
        "orders": 20,
        "order_items": 20,
        "shipments": 10,
        "after_sales": 0,
        "seed_versions": 1,
    }

    with SessionLocal() as db:
        users = list(db.scalars(select(User)).all())
        assert all(user.password_hash.startswith("$argon2id$") for user in users)
        assert all(user.password_hash != "DemoOnly123!" for user in users)
        assert len({user.password_hash for user in users}) == 12
        sku = db.get(SKU, "S001-1")
        assert sku is not None and sku.stock == 36 and sku.price_cents == 7900
        assert (
            db.scalar(select(func.count()).select_from(InventoryMovement)) == 0
        )

        # Business changes must survive a repeated import.
        sku.stock = 41
        db.commit()

    code, message = run_seed(Path(DATASET_DIR), settings=get_settings())
    assert code == 0
    assert message.startswith("SKIPPED:")
    assert _counts()["users"] == 12
    with SessionLocal() as db:
        sku = db.get(SKU, "S001-1")
        assert sku is not None and sku.stock == 41


def test_reset_is_guarded_by_environment_and_confirmation():
    settings = get_settings()
    before = _counts()

    code, message = run_seed(Path(DATASET_DIR), settings=settings)
    assert code == 0 and message.startswith("SKIPPED:")

    code, message = run_seed(
        Path(DATASET_DIR), reset=True, confirm_demo_reset=False, settings=settings
    )
    assert code == 2 and "REFUSED" in message
    assert _counts() == before

    production = settings.model_copy(update={"app_env": "production"})
    code, message = run_seed(
        Path(DATASET_DIR), reset=True, confirm_demo_reset=True, settings=production
    )
    assert code == 2 and "REFUSED" in message
    assert _counts() == before

    code, message = run_seed(
        Path(DATASET_DIR), reset=False, confirm_demo_reset=True, settings=settings
    )
    assert code == 2
    assert _counts() == before

    code, message = run_seed(
        Path(DATASET_DIR), reset=True, confirm_demo_reset=True, settings=settings
    )
    assert code == 0 and message.startswith("IMPORTED:")
    assert _counts()["orders"] == 20
