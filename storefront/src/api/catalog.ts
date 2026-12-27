import { apiRequest, queryString } from "./client";
import type { AfterSale, Order, Page, Product } from "./types";

async function collectAll<T>(
  path: string,
  signal?: AbortSignal,
): Promise<T[]> {
  const items: T[] = [];
  let page = 1;
  while (page <= 100) {
    const response = await apiRequest<Page<T>>(
      `${path}${queryString({ page, page_size: 100 })}`,
      { signal },
    );
    items.push(...response.items);
    if (items.length >= response.total || response.items.length === 0) break;
    page += 1;
  }
  return items;
}

export function fetchAllPublicProducts(signal?: AbortSignal): Promise<Product[]> {
  return collectAll<Product>("/products", signal);
}

export function fetchAllCustomerOrders(signal?: AbortSignal): Promise<Order[]> {
  return collectAll<Order>("/orders", signal);
}

export function fetchAllCustomerAfterSales(
  signal?: AbortSignal,
): Promise<AfterSale[]> {
  return collectAll<AfterSale>("/after-sales", signal);
}
