from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.auth.dependencies import CurrentUser
from app.config import Settings, get_settings
from app.database import get_db
from app.schemas import AuthOut, Login, UserOut
from app.services.auth import AuthService

router = APIRouter(tags=["auth"])


@router.post("/auth/login", response_model=AuthOut, summary="消费者登录")
def customer_login(
    payload: Login,
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> AuthOut:
    token, user = AuthService(db, settings).login(payload, portal="customer")
    return AuthOut(access_token=token, token_type="bearer", user=UserOut.model_validate(user))


@router.post("/admin/auth/login", response_model=AuthOut, summary="员工登录")
def staff_login(
    payload: Login,
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> AuthOut:
    token, user = AuthService(db, settings).login(payload, portal="admin")
    return AuthOut(access_token=token, token_type="bearer", user=UserOut.model_validate(user))


@router.get("/auth/me", response_model=UserOut, summary="当前身份")
def me(user: CurrentUser) -> UserOut:
    return UserOut.model_validate(user)
