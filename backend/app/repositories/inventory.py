from __future__ import annotations

from datetime import datetime, timezone
from uuid import uuid4

from sqlalchemy.orm import Session

from app.models import InventoryMovement


class InventoryRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def add_movement(
        self,
        *,
        sku_id: str,
        delta: int,
        reason: str,
        actor_id: str,
        order_id: str | None = None,
        created_at: datetime | None = None,
    ) -> InventoryMovement:
        movement = InventoryMovement(
            id=str(uuid4()),
            sku_id=sku_id,
            delta=delta,
            reason=reason,
            actor_id=actor_id,
            order_id=order_id,
            created_at=created_at or datetime.now(timezone.utc),
        )
        self.db.add(movement)
        return movement
