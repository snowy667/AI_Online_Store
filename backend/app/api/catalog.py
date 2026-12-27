from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.mappers import product_page
from app.database import get_db
from app.schemas import ProductOut, ProductPage, StockOut
from app.services.catalog import CatalogService

router = APIRouter(tags=["catalog"])


@router.get("/products", response_model=ProductPage, summary="公开商品分页")
def list_products(
    db: Annotated[Session, Depends(get_db)],
    q: Annotated[str | None, Query(max_length=100)] = None,
    category: Annotated[str | None, Query(max_length=100)] = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 20,
) -> ProductPage:
    items, total = CatalogService(db).list_public_products(
        q=q, category=category, page=page, page_size=page_size
    )
    return product_page(items, total, page, page_size)


@router.get("/products/{product_id}", response_model=ProductOut, summary="公开商品详情")
def get_product(
    product_id: str,
    db: Annotated[Session, Depends(get_db)],
) -> ProductOut:
    return ProductOut.model_validate(CatalogService(db).get_public_product(product_id))


@router.get("/skus/{sku_id}/stock", response_model=StockOut, summary="实时可售库存，仅上架商品")
def get_sku_stock(
    sku_id: str,
    db: Annotated[Session, Depends(get_db)],
) -> StockOut:
    sku = CatalogService(db).get_public_sku(sku_id)
    return StockOut(sku_id=sku.id, stock=sku.stock)
