from __future__ import annotations

import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

logger = logging.getLogger("xiaoman")


class AppError(Exception):
    """Domain/API error with a stable error envelope."""

    def __init__(self, status_code: int, code: str, message: str) -> None:
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message


def error_body(code: str, message: str) -> dict[str, str]:
    return {"code": code, "message": message}


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def handle_app_error(_: Request, exc: AppError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content=error_body(exc.code, exc.message),
        )

    @app.exception_handler(RequestValidationError)
    async def handle_validation(_: Request, exc: RequestValidationError) -> JSONResponse:
        errors = exc.errors()
        message = "请求参数不合法"
        if errors:
            first = errors[0]
            location = ".".join(
                str(part)
                for part in first.get("loc", ())
                if part not in ("body", "query", "path")
            )
            detail = str(first.get("msg", ""))
            message = f"请求参数不合法：{location + ' ' if location else ''}{detail}"[:300]
        return JSONResponse(
            status_code=422,
            content=error_body("VALIDATION_ERROR", message),
        )

    @app.exception_handler(StarletteHTTPException)
    async def handle_http(_: Request, exc: StarletteHTTPException) -> JSONResponse:
        mapping = {
            401: ("UNAUTHORIZED", "登录状态无效或已过期"),
            403: ("FORBIDDEN", "无权执行该操作"),
            404: ("NOT_FOUND", "资源不存在"),
            405: ("METHOD_NOT_ALLOWED", "请求方法不被允许"),
        }
        code, message = mapping.get(exc.status_code, ("HTTP_ERROR", "请求处理失败"))
        return JSONResponse(status_code=exc.status_code, content=error_body(code, message))

    @app.exception_handler(Exception)
    async def handle_unexpected(_: Request, exc: Exception) -> JSONResponse:
        logger.exception("unhandled server error: %s", type(exc).__name__)
        return JSONResponse(
            status_code=500,
            content=error_body("INTERNAL_ERROR", "服务器处理请求失败，请稍后重试"),
        )
