export type Role = "CUSTOMER" | "ADMIN" | "SUPPORT";
export type ProductStatus = "ACTIVE" | "INACTIVE";
export type OrderStatus =
  | "PENDING_PAYMENT"
  | "PAID"
  | "SHIPPED"
  | "DELIVERED"
  | "CANCELLED"
  | "REFUNDED";
export type AfterSaleStatus = "PENDING" | "APPROVED" | "REJECTED";
export type ReviewDecision = "APPROVED" | "REJECTED";

export interface User {
  id: string;
  username: string;
  display_name: string;
  role: Role;
}

export interface AuthResponse {
  access_token: string;
  token_type: "bearer";
  user: User;
}

export interface SKU {
  id: string;
  product_id: string;
  name: string;
  attributes: Record<string, string>;
  price_cents: number;
  stock: number;
}

export interface Product {
  id: string;
  name: string;
  category: string;
  description: string;
  image_url: string;
  status: ProductStatus;
  skus: SKU[];
}

export interface ProductInput {
  name: string;
  category: string;
  description: string;
  image_url: string;
  status: ProductStatus;
}

export interface SKUInput {
  name: string;
  attributes: Record<string, string>;
  price_cents: number;
  stock: number;
}

export interface SKUEditInput {
  name: string;
  attributes: Record<string, string>;
  price_cents: number;
}

export interface OrderItem {
  id: string;
  order_id: string;
  sku_id: string;
  product_name: string;
  sku_name: string;
  unit_price_cents: number;
  quantity: number;
}

export interface Shipment {
  carrier: string;
  tracking_no: string;
  shipped_at: string;
  delivered_at: string | null;
}

export interface Order {
  id: string;
  user_id: string;
  status: OrderStatus;
  total_cents: number;
  created_at: string;
  items: OrderItem[];
  shipment: Shipment | null;
}

export interface AfterSale {
  id: string;
  order_id: string;
  user_id: string;
  reason: string;
  status: AfterSaleStatus;
  decision_reason: string | null;
  reviewer_id: string | null;
  created_at: string;
  reviewed_at: string | null;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
}

export interface StockResponse {
  sku_id: string;
  stock: number;
}
