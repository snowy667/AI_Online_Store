from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.mappers import product_page, sku_page
from app.auth.dependencies import AdminUser
from app.database import get_db
from app.schemas import (
    ProductInput,
    ProductOut,
    ProductPage,
    ProductStatus,
    SKUEditInput,
    SKUInput,
    SKUOut,
    SKUPage,
    StockInput,
    StockOut,
)
from app.services.catalog import CatalogService
from app.services.inventory import InventoryService

router = APIRouter(tags=["admin-catalog"])


@router.get("/admin/products", response_model=ProductPage, summary="管理端商品分页含下架")
def list_admin_products(
    _: AdminUser,
    db: Annotated[Session, Depends(get_db)],
    q: Annotated[str | None, Query(max_length=100)] = None,
    category: Annotated[str | None, Query(max_length=100)] = None,
    status: Annotated[ProductStatus | None, Query()] = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 20,
) -> ProductPage:
    items, total = CatalogService(db).list_admin_products(
        q=q, category=category, status=status, page=page, page_size=page_size
    )
    return product_page(items, total, page, page_size)


@router.post("/admin/products", response_model=ProductOut, status_code=201, summary="创建 SPU")
def create_product(
    payload: ProductInput,
    _: AdminUser,
    db: Annotated[Session, Depends(get_db)],
) -> ProductOut:
    return ProductOut.model_validate(CatalogService(db).create_product(payload))


@router.put("/admin/products/{product_id}", response_model=ProductOut, summary="编辑或上下架")
def update_product(
    product_id: str,
    payload: ProductInput,
    _: AdminUser,
    db: Annotated[Session, Depends(get_db)],
) -> ProductOut:
    return ProductOut.model_validate(
        CatalogService(db).update_product(product_id, payload)
    )


@router.post(
    "/admin/products/{product_id}/skus",
    response_model=SKUOut,
    status_code=201,
    summary="创建 SKU",
)
def create_sku(
    product_id: str,
    payload: SKUInput,
    admin: AdminUser,
    db: Annotated[Session, Depends(get_db)],
) -> SKUOut:
    return SKUOut.model_validate(CatalogService(db).create_sku(product_id, payload, admin))


@router.put("/admin/skus/{sku_id}", response_model=SKUOut, summary="编辑规格价格，不修改库存")
def update_sku(
    sku_id: str,
    payload: SKUEditInput,
    _: AdminUser,
    db: Annotated[Session, Depends(get_db)],
) -> SKUOut:
    return SKUOut.model_validate(CatalogService(db).update_sku(sku_id, payload))


@router.get("/admin/inventory", response_model=SKUPage, summary="查询库存")
def list_inventory(
    _: AdminUser,
    db: Annotated[Session, Depends(get_db)],
    q: Annotated[str | None, Query(max_length=100)] = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 20,
) -> SKUPage:
    items, total = InventoryService(db).list_inventory(q=q, page=page, page_size=page_size)
    return sku_page(items, total, page, page_size)


@router.put("/admin/skus/{sku_id}/stock", response_model=StockOut, summary="调整可售库存")
def adjust_stock(
    sku_id: str,
    payload: StockInput,
    admin: AdminUser,
    db: Annotated[Session, Depends(get_db)],
) -> StockOut:
    sku = InventoryService(db).adjust_stock(sku_id, payload, admin)
    return StockOut(sku_id=sku.id, stock=sku.stock)
