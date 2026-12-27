from __future__ import annotations

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api import (
    admin_after_sales,
    admin_catalog,
    admin_orders,
    after_sales,
    auth,
    cart,
    catalog,
    orders,
    system,
)
from app.config import get_settings
from app.errors import register_exception_handlers
from app.middleware import BodyLimitMiddleware

settings = get_settings()

app = FastAPI(
    title=settings.app_name,
    version="1.0.0",
    description=(
        "小满商城基础业务 API。支付与物流均为模拟实现。"
        "详细字段见 contracts/api.openapi.json，业务补充约定见 docs/CONTRACTS.md。"
    ),
)

# Middleware added later wraps earlier layers. Register the body limit first so
# the CORS layer stays outermost and can decorate 413 responses as well.
app.add_middleware(BodyLimitMiddleware, max_bytes=settings.max_body_bytes)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept"],
)

register_exception_handlers(app)

app.include_router(system.router)
app.include_router(auth.router)
app.include_router(catalog.router)
app.include_router(cart.router)
app.include_router(orders.router)
app.include_router(after_sales.router)
app.include_router(admin_catalog.router)
app.include_router(admin_orders.router)
app.include_router(admin_after_sales.router)
