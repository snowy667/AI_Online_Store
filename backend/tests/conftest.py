from __future__ import annotations

import json
import os
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from uuid import uuid4

import psycopg
import pytest
from alembic import command
from alembic.config import Config
from psycopg.conninfo import make_conninfo
from sqlalchemy import delete
from sqlalchemy.engine import make_url
from sqlalchemy.orm import Session

BACKEND_DIR = Path(__file__).resolve().parents[1]
APP_DIR = Path(__file__).resolve().parents[1]
DATASET_DIR = Path(os.environ.get("SEED_DATASET_DIR", "/app/datasets/base-commerce"))

TEST_DATABASE_URL = os.environ.get("TEST_DATABASE_URL", "")
if not TEST_DATABASE_URL:
    raise RuntimeError("TEST_DATABASE_URL is required for backend tests.")

_url = make_url(TEST_DATABASE_URL)
TEST_DB_NAME = _url.database or ""
if not re.fullmatch(r"[A-Za-z0-9_]+_test", TEST_DB_NAME):
    raise RuntimeError(
        "Refusing to run tests: TEST_DATABASE_URL database name must end with '_test'."
    )

os.environ["DATABASE_URL"] = TEST_DATABASE_URL
os.environ["APP_ENV"] = "test"
os.environ.setdefault(
    "JWT_SECRET", "test-only-jwt-secret-that-is-at-least-32-characters-long"
)


def _ensure_test_database_exists() -> None:
    admin_conninfo = make_conninfo(
        host=_url.host or "localhost",
        port=_url.port or 5432,
        user=_url.username or "",
        password=_url.password or "",
        dbname="postgres",
        connect_timeout=5,
    )
    with psycopg.connect(admin_conninfo, autocommit=True) as conn:
        conn.execute("SELECT pg_advisory_lock(2026122702)")
        try:
            exists = conn.execute(
                "SELECT 1 FROM pg_database WHERE datname = %s", (TEST_DB_NAME,)
            ).fetchone()
            if exists is None:
                conn.execute(f'CREATE DATABASE "{TEST_DB_NAME}"')
        finally:
            conn.execute("SELECT pg_advisory_unlock(2026122702)")


_ensure_test_database_exists()

_alembic_config = Config(str(BACKEND_DIR / "alembic.ini"))
_alembic_config.set_main_option("script_location", str(BACKEND_DIR / "alembic"))
command.upgrade(_alembic_config, "head")

from app.auth.security import hash_password  # noqa: E402
from app.database import SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.models import (  # noqa: E402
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
from fastapi.testclient import TestClient  # noqa: E402

RAW_SEED: dict[str, Any] = json.loads(
    (DATASET_DIR / "seed.json").read_text(encoding="utf-8")
)
_FIXTURE_PASSWORD_HASH = hash_password("DemoOnly123!")


def _parse_time(value: str) -> datetime:
    return datetime.fromisoformat(value.replace("Z", "+00:00")).astimezone(timezone.utc)


def reset_and_seed_base() -> None:
    """Reset only this application's known tables in the *_test database."""
    with SessionLocal() as db:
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

        data = RAW_SEED
        db.add(
            SeedVersion(
                id=str(uuid4()),
                version=data["version"],
                imported_at=datetime.now(timezone.utc),
            )
        )
        for raw in data["users"]:
            db.add(
                User(
                    id=raw["id"],
                    username=raw["username"],
                    password_hash=_FIXTURE_PASSWORD_HASH,
                    role=raw["role"],
                    display_name=raw["display_name"],
                )
            )
        db.flush()
        for raw in data["products"]:
            db.add(Product(**raw))
        db.flush()
        for raw in data["skus"]:
            db.add(SKU(**raw))
        db.flush()
        for raw in data["orders"]:
            db.add(
                Order(
                    id=raw["id"],
                    user_id=raw["user_id"],
                    status=raw["status"],
                    total_cents=raw["total_cents"],
                    created_at=_parse_time(raw["created_at"]),
                )
            )
        db.flush()
        for raw in data["order_items"]:
            db.add(OrderItem(**raw))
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
                        _parse_time(raw["delivered_at"])
                        if raw.get("delivered_at")
                        else None
                    ),
                )
            )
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
                        _parse_time(raw["reviewed_at"])
                        if raw.get("reviewed_at")
                        else None
                    ),
                )
            )
        db.commit()


@pytest.fixture(scope="session")
def client() -> TestClient:
    return TestClient(app)


@pytest.fixture(autouse=True)
def _fresh_database() -> None:
    reset_and_seed_base()
