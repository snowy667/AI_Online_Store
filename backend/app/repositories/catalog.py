from __future__ import annotations

from collections.abc import Sequence

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.models import Product, SKU


def like_pattern(value: str) -> str:
    escaped = value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return f"%{escaped}%"


class CatalogRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def _product_conditions(
        self,
        *,
        active_only: bool,
        q: str | None,
        category: str | None,
        status: str | None,
    ) -> list[object]:
        conditions: list[object] = []
        if active_only:
            conditions.append(Product.status == "ACTIVE")
        elif status is not None:
            conditions.append(Product.status == status)
        if q:
            pattern = like_pattern(q)
            conditions.append(
                or_(
                    Product.name.ilike(pattern, escape="\\"),
                    Product.description.ilike(pattern, escape="\\"),
                )
            )
        if category:
            conditions.append(Product.category == category)
        return conditions

    def list_products(
        self,
        *,
        active_only: bool,
        q: str | None,
        category: str | None,
        status: str | None,
        offset: int,
        limit: int,
    ) -> tuple[list[Product], int]:
        conditions = self._product_conditions(
            active_only=active_only, q=q, category=category, status=status
        )
        total = int(
            self.db.scalar(select(func.count()).select_from(Product).where(*conditions)) or 0
        )
        statement = (
            select(Product)
            .where(*conditions)
            .options(selectinload(Product.skus))
            .order_by(Product.id.asc())
            .offset(offset)
            .limit(limit)
        )
        rows = list(self.db.scalars(statement).all())
        return rows, total

    def get_product(
        self, product_id: str, *, active_only: bool = False, for_update: bool = False
    ) -> Product | None:
        statement = select(Product).where(Product.id == product_id)
        if active_only:
            statement = statement.where(Product.status == "ACTIVE")
        if for_update:
            statement = statement.with_for_update()
        return self.db.scalar(statement)

    def get_products_by_ids(
        self, product_ids: Sequence[str], *, for_update: bool = False
    ) -> list[Product]:
        if not product_ids:
            return []
        statement = (
            select(Product)
            .where(Product.id.in_(list(product_ids)))
            .order_by(Product.id.asc())
        )
        if for_update:
            statement = statement.with_for_update()
        return list(self.db.scalars(statement).all())

    def get_sku(self, sku_id: str, *, for_update: bool = False) -> SKU | None:
        statement = select(SKU).where(SKU.id == sku_id)
        if for_update:
            statement = statement.with_for_update()
        return self.db.scalar(statement)

    def get_skus_by_ids(
        self, sku_ids: Sequence[str], *, for_update: bool = False
    ) -> list[SKU]:
        if not sku_ids:
            return []
        statement = select(SKU).where(SKU.id.in_(list(sku_ids))).order_by(SKU.id.asc())
        if for_update:
            statement = statement.with_for_update()
        return list(self.db.scalars(statement).all())

    def list_skus(
        self, *, q: str | None, offset: int, limit: int
    ) -> tuple[list[SKU], int]:
        conditions: list[object] = []
        if q:
            pattern = like_pattern(q)
            conditions.append(
                or_(
                    SKU.id.ilike(pattern, escape="\\"),
                    SKU.name.ilike(pattern, escape="\\"),
                )
            )
        total = int(
            self.db.scalar(select(func.count()).select_from(SKU).where(*conditions)) or 0
        )
        statement = (
            select(SKU)
            .where(*conditions)
            .order_by(SKU.id.asc())
            .offset(offset)
            .limit(limit)
        )
        return list(self.db.scalars(statement).all()), total

    def add_product(self, product: Product) -> Product:
        self.db.add(product)
        return product

    def add_sku(self, sku: SKU) -> SKU:
        self.db.add(sku)
        return sku
