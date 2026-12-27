from __future__ import annotations

from datetime import datetime, timezone
from typing import Annotated, Any, Literal

from pydantic import (
    AfterValidator,
    BaseModel,
    ConfigDict,
    Field,
    PlainSerializer,
    StringConstraints,
)

Role = Literal["CUSTOMER", "ADMIN", "SUPPORT"]
ProductStatus = Literal["ACTIVE", "INACTIVE"]
OrderStatus = Literal[
    "PENDING_PAYMENT", "PAID", "SHIPPED", "DELIVERED", "CANCELLED", "REFUNDED"
]
AfterSaleStatus = Literal["PENDING", "APPROVED", "REJECTED"]
ReviewDecision = Literal["APPROVED", "REJECTED"]

MAX_INT = 2_147_483_647


def _utc_iso(value: datetime) -> str:
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc).isoformat().replace("+00:00", "Z")


UTCDateTime = Annotated[
    datetime,
    PlainSerializer(_utc_iso, return_type=str, when_used="json"),
]


def _text(max_length: int) -> Any:
    return Annotated[
        str,
        StringConstraints(
            strict=True,
            strip_whitespace=True,
            min_length=1,
            max_length=max_length,
        ),
    ]


Username = _text(100)
Password = Annotated[str, StringConstraints(strict=True, min_length=1, max_length=256)]
NameText = _text(200)
CategoryText = _text(100)
DescriptionText = _text(5000)
ImageUrlText = _text(1000)
ReasonText = _text(2000)
ShortReasonText = _text(500)
CarrierText = _text(100)
TrackingText = _text(200)
Identifier = _text(64)
QuantityInt = Annotated[int, Field(strict=True, ge=1, le=99)]
NonNegativeInt = Annotated[int, Field(strict=True, ge=0, le=MAX_INT)]


def _validate_attributes(value: dict[str, str]) -> dict[str, str]:
    cleaned: dict[str, str] = {}
    for raw_key, raw_value in value.items():
        key = raw_key.strip()
        val = raw_value.strip()
        if not key or not val:
            raise ValueError("规格属性名和值不能为空")
        if len(key) > 100 or len(val) > 500:
            raise ValueError("规格属性名或值过长")
        cleaned[key] = val
    if len(cleaned) > 30:
        raise ValueError("规格属性数量不能超过 30")
    return cleaned


Attributes = Annotated[dict[str, str], AfterValidator(_validate_attributes)]


class InputModel(BaseModel):
    model_config = ConfigDict(extra="ignore", strict=True)


class OutputModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class Login(InputModel):
    username: Username
    password: Password


class UserOut(OutputModel):
    id: str
    username: str
    display_name: str
    role: Role


class AuthOut(OutputModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    user: UserOut


class SKUOut(OutputModel):
    id: str
    product_id: str
    name: str
    attributes: dict[str, str]
    price_cents: int
    stock: int


class ProductOut(OutputModel):
    id: str
    name: str
    category: str
    description: str
    image_url: str
    status: ProductStatus
    skus: list[SKUOut]


class StockOut(OutputModel):
    sku_id: str
    stock: int


class CartItemOut(OutputModel):
    sku_id: str
    quantity: int
    unit_price_cents: int
    line_total_cents: int


class CartOut(OutputModel):
    items: list[CartItemOut]
    total_cents: int


class QuantityInput(InputModel):
    quantity: QuantityInt


class OrderLineInput(InputModel):
    sku_id: Identifier
    quantity: QuantityInt


class CreateOrderInput(InputModel):
    items: list[OrderLineInput] = Field(min_length=1, max_length=50)


class OrderItemOut(OutputModel):
    id: str
    order_id: str
    sku_id: str
    product_name: str
    sku_name: str
    unit_price_cents: int
    quantity: int


class ShipmentOut(OutputModel):
    carrier: str
    tracking_no: str
    shipped_at: UTCDateTime
    delivered_at: UTCDateTime | None


class OrderOut(OutputModel):
    id: str
    user_id: str
    status: OrderStatus
    total_cents: int
    created_at: UTCDateTime
    items: list[OrderItemOut]
    shipment: ShipmentOut | None


class AfterSaleInput(InputModel):
    order_id: Identifier
    reason: ReasonText


class AfterSaleOut(OutputModel):
    id: str
    order_id: str
    user_id: str
    reason: str
    status: AfterSaleStatus
    decision_reason: str | None
    reviewer_id: str | None
    created_at: UTCDateTime
    reviewed_at: UTCDateTime | None


class ReviewInput(InputModel):
    decision: ReviewDecision
    reason: ReasonText


class ShipInput(InputModel):
    carrier: CarrierText
    tracking_no: TrackingText


class StockInput(InputModel):
    stock: NonNegativeInt
    reason: ShortReasonText


class ProductInput(InputModel):
    name: NameText
    category: CategoryText
    description: DescriptionText
    image_url: ImageUrlText
    status: ProductStatus


class SKUInput(InputModel):
    name: NameText
    attributes: Attributes
    price_cents: NonNegativeInt
    stock: NonNegativeInt


class SKUEditInput(InputModel):
    name: NameText
    attributes: Attributes
    price_cents: NonNegativeInt


class HealthOut(OutputModel):
    status: Literal["ok"]


class ProductPage(OutputModel):
    items: list[ProductOut]
    total: int
    page: int
    page_size: int


class OrderPage(OutputModel):
    items: list[OrderOut]
    total: int
    page: int
    page_size: int


class AfterSalePage(OutputModel):
    items: list[AfterSaleOut]
    total: int
    page: int
    page_size: int


class SKUPage(OutputModel):
    items: list[SKUOut]
    total: int
    page: int
    page_size: int
