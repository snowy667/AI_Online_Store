from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.mappers import after_sale_page
from app.auth.dependencies import CustomerUser
from app.database import get_db
from app.schemas import AfterSaleInput, AfterSaleOut, AfterSalePage, AfterSaleStatus
from app.services.after_sales import AfterSaleService

router = APIRouter(tags=["after-sales"])


@router.post("/after-sales", response_model=AfterSaleOut, status_code=201, summary="申请整单售后")
def apply_after_sale(
    payload: AfterSaleInput,
    user: CustomerUser,
    db: Annotated[Session, Depends(get_db)],
) -> AfterSaleOut:
    return AfterSaleOut.model_validate(AfterSaleService(db).apply(user, payload))


@router.get("/after-sales", response_model=AfterSalePage, summary="我的售后")
def list_after_sales(
    user: CustomerUser,
    db: Annotated[Session, Depends(get_db)],
    status: Annotated[AfterSaleStatus | None, Query()] = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 20,
) -> AfterSalePage:
    items, total = AfterSaleService(db).list_customer_after_sales(
        user, status=status, page=page, page_size=page_size
    )
    return after_sale_page(items, total, page, page_size)


@router.get("/after-sales/{case_id}", response_model=AfterSaleOut, summary="我的售后详情")
def get_after_sale(
    case_id: str,
    user: CustomerUser,
    db: Annotated[Session, Depends(get_db)],
) -> AfterSaleOut:
    return AfterSaleOut.model_validate(
        AfterSaleService(db).get_customer_after_sale(user, case_id)
    )
