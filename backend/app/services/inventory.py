from __future__ import annotations

from sqlalchemy.orm import Session

from app.errors import AppError
from app.models import SKU, User
from app.repositories.catalog import CatalogRepository
from app.repositories.inventory import InventoryRepository
from app.schemas import StockInput


class InventoryService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.catalog = CatalogRepository(db)
        self.movements = InventoryRepository(db)

    def list_inventory(
        self, *, q: str | None, page: int, page_size: int
    ) -> tuple[list[SKU], int]:
        cleaned = q.strip() if q and q.strip() else None
        return self.catalog.list_skus(
            q=cleaned, offset=(page - 1) * page_size, limit=page_size
        )

    def adjust_stock(self, sku_id: str, data: StockInput, actor: User) -> SKU:
        sku = self.catalog.get_sku(sku_id, for_update=True)
        if sku is None:
            raise AppError(404, "NOT_FOUND", "SKU 不存在")
        previous = sku.stock
        sku.stock = data.stock
        self.movements.add_movement(
            sku_id=sku.id,
            delta=data.stock - previous,
            reason=data.reason,
            actor_id=actor.id,
        )
        self.db.commit()
        return sku
