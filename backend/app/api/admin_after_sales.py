from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.api.mappers import after_sale_page
from app.auth.dependencies import StaffUser
from app.database import get_db
from app.schemas import AfterSaleOut, AfterSalePage, AfterSaleStatus, ReviewInput
from app.services.after_sales import AfterSaleService

router = APIRouter(tags=["admin-after-sales"])


@router.get("/admin/after-sales", response_model=AfterSalePage, summary="售后工作台")
def list_admin_after_sales(
    _: StaffUser,
    db: Annotated[Session, Depends(get_db)],
    status: Annotated[AfterSaleStatus | None, Query()] = None,
    page: Annotated[int, Query(ge=1)] = 1,
    page_size: Annotated[int, Query(ge=1, le=100)] = 20,
) -> AfterSalePage:
    items, total = AfterSaleService(db).list_admin_after_sales(
        status=status, page=page, page_size=page_size
    )
    return after_sale_page(items, total, page, page_size)


@router.get("/admin/after-sales/{case_id}", response_model=AfterSaleOut, summary="后台售后详情")
def get_admin_after_sale(
    case_id: str,
    _: StaffUser,
    db: Annotated[Session, Depends(get_db)],
) -> AfterSaleOut:
    return AfterSaleOut.model_validate(
        AfterSaleService(db).get_admin_after_sale(case_id)
    )


@router.post(
    "/admin/after-sales/{case_id}/review",
    response_model=AfterSaleOut,
    summary="审核并模拟退款",
)
def review_after_sale(
    case_id: str,
    payload: ReviewInput,
    staff: StaffUser,
    db: Annotated[Session, Depends(get_db)],
) -> AfterSaleOut:
    return AfterSaleOut.model_validate(
        AfterSaleService(db).review(staff, case_id, payload)
    )
