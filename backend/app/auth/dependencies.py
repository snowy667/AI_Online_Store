from __future__ import annotations

from collections.abc import Callable
from typing import Annotated

from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.auth.security import decode_access_token
from app.config import Settings, get_settings
from app.database import get_db
from app.errors import AppError
from app.models import User
from app.repositories.users import UserRepository

bearer_scheme = HTTPBearer(auto_error=False)


def get_current_user(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer_scheme)],
    db: Annotated[Session, Depends(get_db)],
    settings: Annotated[Settings, Depends(get_settings)],
) -> User:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise AppError(401, "UNAUTHORIZED", "请先登录")
    payload = decode_access_token(credentials.credentials, settings)
    user = UserRepository(db).get_by_id(str(payload["sub"]))
    if user is None or user.role != payload.get("role"):
        raise AppError(401, "UNAUTHORIZED", "登录状态无效或已过期")
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]


def require_roles(*roles: str) -> Callable[[User], User]:
    def dependency(user: CurrentUser) -> User:
        if user.role not in roles:
            raise AppError(403, "FORBIDDEN", "当前账号无权执行该操作")
        return user

    return dependency


AdminUser = Annotated[User, Depends(require_roles("ADMIN"))]
StaffUser = Annotated[User, Depends(require_roles("ADMIN", "SUPPORT"))]
CustomerUser = Annotated[User, Depends(require_roles("CUSTOMER"))]
