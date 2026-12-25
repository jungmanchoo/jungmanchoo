import type { ApiErrorBody, CartItem, CartItemChange, Memory, NewCartItem, NewMemory, OrderRequest, OrderView, Page, ProductDetail, ProductQuery, Quote, QuoteRequest, Suggestions } from "./contract";
import type { Product } from "@/features/catalog/catalog-types";
import { answer } from "./mock-server";

/** 쇼핑몰 서버의 주소. 비어 있으면 브라우저 안의 연습 서버가 답한다. */
const SERVER = process.env.NEXT_PUBLIC_API_URL ?? "";

export class ApiError extends Error {
  constructor(readonly status: number, readonly body: ApiErrorBody) { super(body.message); }
}

type Method = "GET" | "POST" | "PATCH" | "DELETE";
async function request<T>(method: Method, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> {
  let status: number;
  let data: unknown;
  if (SERVER) {
    const response = await fetch(SERVER + path, {
      method, credentials: "include", headers: { ...(body === undefined ? {} : { "Content-Type": "application/json" }), ...headers }, body: body === undefined ? undefined : JSON.stringify(body),
    }).catch(() => { throw new ApiError(0, { code: "NETWORK", message: "인터넷 연결을 확인해 주세요." }); });
    status = response.status;
    data = status === 204 ? undefined : await response.json().catch(() => null);
  } else ({ status, data } = await answer(method, path, body, headers));
  if (status >= 200 && status < 300) return data as T;
  throw new ApiError(status, (data as ApiErrorBody | null) ?? { code: "UNKNOWN", message: "잠시 뒤에 다시 해 주세요." });
}

function queryOf(query: Record<string, unknown>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === false || value === "") continue;
    for (const item of Array.isArray(value) ? value : [value]) params.append(key, String(item));
  }
  const text = params.toString();
  return text && `?${text}`;
}

export const api = {
  products: (query: ProductQuery) => request<Page<Product>>("GET", `/products${queryOf(query)}`),
  brands: () => request<string[]>("GET", "/brands"),
  suggestions: (q: string) => request<Suggestions>("GET", `/products/suggestions${queryOf({ q })}`),
  recentProducts: () => request<{ seen: Product[]; alike: Product[] }>("GET", "/products/recent"),
  product: (id: string) => request<ProductDetail>("GET", `/products/${encodeURIComponent(id)}`),
  viewProduct: (id: string) => request<void>("POST", `/products/${encodeURIComponent(id)}/views`),
  cart: () => request<CartItem[]>("GET", "/cart"),
  addToCart: (item: NewCartItem) => request<CartItem[]>("POST", "/cart/items", item),
  changeCartItem: (id: string, change: CartItemChange) => request<CartItem[]>("PATCH", `/cart/items/${id}`, change),
  removeCartItem: (id: string) => request<CartItem[]>("DELETE", `/cart/items/${id}`),
  quote: (body: QuoteRequest) => request<Quote>("POST", "/orders/quote", body),
  order: (body: OrderRequest, key: string) => request<OrderView>("POST", "/orders", body, { "Idempotency-Key": key }),
  memories: () => request<Page<Memory>>("GET", "/me/memories"),
  remember: (memory: NewMemory) => request<Memory>("POST", "/me/memories", memory),
  forget: (id: string) => request<void>("DELETE", `/me/memories/${encodeURIComponent(id)}`),
  orderById: (id: string) => request<OrderView>("GET", `/orders/${encodeURIComponent(id)}`),
};
