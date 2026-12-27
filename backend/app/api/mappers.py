from __future__ import annotations

from typing import Sequence

from app.models import AfterSale, Order, Product, SKU
from app.schemas import (
    AfterSaleOut,
    AfterSalePage,
    OrderOut,
    OrderPage,
    ProductOut,
    ProductPage,
    SKUOut,
    SKUPage,
)


def product_page(items: Sequence[Product], total: int, page: int, page_size: int) -> ProductPage:
    return ProductPage(
        items=[ProductOut.model_validate(item) for item in items],
        total=total,
        page=page,
        page_size=page_size,
    )


def sku_page(items: Sequence[SKU], total: int, page: int, page_size: int) -> SKUPage:
    return SKUPage(
        items=[SKUOut.model_validate(item) for item in items],
        total=total,
        page=page,
        page_size=page_size,
    )


def order_page(items: Sequence[Order], total: int, page: int, page_size: int) -> OrderPage:
    return OrderPage(
        items=[OrderOut.model_validate(item) for item in items],
        total=total,
        page=page,
        page_size=page_size,
    )


def after_sale_page(
    items: Sequence[AfterSale], total: int, page: int, page_size: int
) -> AfterSalePage:
    return AfterSalePage(
        items=[AfterSaleOut.model_validate(item) for item in items],
        total=total,
        page=page,
        page_size=page_size,
    )
