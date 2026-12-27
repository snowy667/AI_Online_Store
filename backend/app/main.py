from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from starlette.responses import JSONResponse

from app.config import get_settings
from app.database import SessionLocal

settings = get_settings()

app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    description="小满商城基础业务 API。支付与物流均为模拟实现。",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept"],
)


@app.get("/health", tags=["system"], summary="数据库可用才返回 ok")
def health() -> JSONResponse:
    try:
        with SessionLocal() as db:
            db.execute(text("SELECT 1"))
    except SQLAlchemyError:
        return JSONResponse(
            status_code=500,
            content={"code": "INTERNAL_ERROR", "message": "数据库暂不可用"},
        )
    return JSONResponse(status_code=200, content={"status": "ok"})
