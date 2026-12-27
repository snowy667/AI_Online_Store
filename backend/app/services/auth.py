from __future__ import annotations

from sqlalchemy.orm import Session

from app.auth.security import create_access_token, hash_password, verify_password
from app.config import Settings
from app.errors import AppError
from app.models import User
from app.repositories.users import UserRepository
from app.schemas import Login

_DUMMY_HASH = hash_password("xiaoman-dummy-password-for-timing-only")


class AuthService:
    def __init__(self, db: Session, settings: Settings) -> None:
        self.db = db
        self.settings = settings
        self.users = UserRepository(db)

    def login(self, data: Login, *, portal: str) -> tuple[str, User]:
        user = self.users.get_by_username(data.username)
        if user is None:
            # Perform a hash verification even for unknown users to reduce the
            # timing difference between unknown account and wrong password.
            verify_password(_DUMMY_HASH, data.password)
            raise AppError(401, "UNAUTHORIZED", "用户名或密码错误")
        if not verify_password(user.password_hash, data.password):
            raise AppError(401, "UNAUTHORIZED", "用户名或密码错误")
        allowed = {"CUSTOMER"} if portal == "customer" else {"ADMIN", "SUPPORT"}
        if user.role not in allowed:
            raise AppError(403, "FORBIDDEN", "该账号无权登录此入口")
        token = create_access_token(user.id, user.role, self.settings)
        return token, user
