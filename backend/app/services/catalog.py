from __future__ import annotations

from uuid import uuid4

from sqlalchemy.orm import Session

from app.errors import AppError
from app.models import Product, SKU, User
from app.repositories.catalog import CatalogRepository
from app.repositories.inventory import InventoryRepository
from app.schemas import ProductInput, SKUEditInput, SKUInput


def _optional_text(value: str | None) -> str | None:
    if value is None:
        return None
    stripped = value.strip()
    return stripped or None


class CatalogService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.catalog = CatalogRepository(db)

    def list_public_products(
        self,
        *,
        q: str | None,
        category: str | None,
        page: int,
        page_size: int,
    ) -> tuple[list[Product], int]:
        return self.catalog.list_products(
            active_only=True,
            q=_optional_text(q),
            category=_optional_text(category),
            status=None,
            offset=(page - 1) * page_size,
            limit=page_size,
        )

    def get_public_product(self, product_id: str) -> Product:
        product = self.catalog.get_product(product_id, active_only=True)
        if product is None:
            raise AppError(404, "NOT_FOUND", "商品不存在或已下架")
        return product

    def get_public_sku(self, sku_id: str) -> SKU:
        sku = self.catalog.get_sku(sku_id)
        if sku is None or self.catalog.get_product(sku.product_id, active_only=True) is None:
            raise AppError(404, "NOT_FOUND", "商品不存在或已下架")
        return sku

    def list_admin_products(
        self,
        *,
        q: str | None,
        category: str | None,
        status: str | None,
        page: int,
        page_size: int,
    ) -> tuple[list[Product], int]:
        return self.catalog.list_products(
            active_only=False,
            q=_optional_text(q),
            category=_optional_text(category),
            status=status,
            offset=(page - 1) * page_size,
            limit=page_size,
        )

    def create_product(self, data: ProductInput) -> Product:
        product = Product(id=str(uuid4()), **data.model_dump())
        self.catalog.add_product(product)
        self.db.commit()
        created = self.catalog.get_product(product.id)
        if created is None:  # pragma: no cover - defensive invariant
            raise AppError(500, "INTERNAL_ERROR", "商品创建后读取失败")
        return created

    def update_product(self, product_id: str, data: ProductInput) -> Product:
        product = self.catalog.get_product(product_id)
        if product is None:
            raise AppError(404, "NOT_FOUND", "商品不存在")
        for field, value in data.model_dump().items():
            setattr(product, field, value)
        self.db.commit()
        return product

    def create_sku(self, product_id: str, data: SKUInput, actor: User) -> SKU:
        product = self.catalog.get_product(product_id)
        if product is None:
            raise AppError(404, "NOT_FOUND", "商品不存在")
        sku = SKU(
            id=str(uuid4()),
            product_id=product_id,
            name=data.name,
            attributes=dict(data.attributes),
            price_cents=data.price_cents,
            stock=data.stock,
        )
        self.catalog.add_sku(sku)
        # Make the parent SKU row visible before inserting its audit movement.
        self.db.flush()
        InventoryRepository(self.db).add_movement(
            sku_id=sku.id,
            delta=data.stock,
            reason="新建 SKU 初始库存",
            actor_id=actor.id,
        )
        self.db.commit()
        return sku

    def update_sku(self, sku_id: str, data: SKUEditInput) -> SKU:
        sku = self.catalog.get_sku(sku_id)
        if sku is None:
            raise AppError(404, "NOT_FOUND", "SKU 不存在")
        sku.name = data.name
        sku.attributes = dict(data.attributes)
        sku.price_cents = data.price_cents
        self.db.commit()
        return sku
