"""ORM models are registered here so Alembic can discover their metadata."""

from app.models.entities import (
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

__all__ = [
    "AfterSale",
    "CartItem",
    "InventoryMovement",
    "Order",
    "OrderItem",
    "Product",
    "SeedVersion",
    "Shipment",
    "SKU",
    "User",
]
