import type { ApiErrorBody, BodyModel, BodyProfile, BodyProfileInput, CartItem, CartItemChange, ListingCheck, ListingInput, ListingStatus, LoginInput, Me, MeChange, Memory, NewCartItem, NewMemory, NewRepairReview, NewReturn, NewReview, OrderRequest, OrderView, Page, ProductDetail, ProductModel, ProductQuery, Quote, QuoteRequest, RepairReview, RepairShop, ReturnDecision, ReturnView, ReviewView, SellerShipment, SellerShop, ServerListing, Settlement, ShipmentTab, ShopStatus, SignupInput, Stock, Suggestions } from "./contract";
import type { Product, Size } from "@/features/catalog/catalog-types";
import { findProduct, keepProducts } from "@/features/catalog/products";
import { bestFit } from "@/features/fit/fit-rules";
import { useShop } from "@/features/shell/shop-store";
import { answer } from "./mock-server";
import { SERVER } from "./server";
import { leave } from "./session";

export class ApiError extends Error {
  constructor(readonly status: number, readonly body: ApiErrorBody) { super(body.message); }
}

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
type Send = <T>(method: Method, path: string, body?: unknown, headers?: Record<string, string>) => Promise<T>;

function read<T>(status: number, data: unknown): T {
  if (status >= 200 && status < 300) return data as T;
  throw new ApiError(status, (data as ApiErrorBody | null) ?? { code: "UNKNOWN", message: "잠시 뒤에 다시 해 주세요." });
}

const askServer: Send = async (method, path, body, headers = {}) => {
  const { accountId, account, returnTo } = useShop.getState();
  // 서버는 보낼 값이 없는 요청도 JSON이라고 적어야 받는다.
  const response = await fetch(SERVER + path, {
    method, credentials: "include", headers: { ...(method !== "GET" && { "Content-Type": "application/json" }), ...headers }, body: body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => { throw new ApiError(0, { code: "NETWORK", message: "인터넷 연결을 확인해 주세요." }); });
  const data = response.status === 204 ? undefined : await response.json().catch(() => null);
  // 로그인이 끝났으면 화면도 로그아웃한다. 기다리는 사이에 새로 로그인했으면 그대로 둔다.
  if (response.status === 401 && data?.code === "UNAUTHENTICATED" && account && useShop.getState().accountId === accountId) leave(returnTo);
  return read(response.status, data);
};
const askPractice: Send = async (method, path, body, headers = {}) => {
  const { status, data } = await answer(method, path, body, headers);
  return read(status, data);
};
const request = SERVER ? askServer : askPractice;

function queryOf(query: Record<string, unknown>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === false || value === "") continue;
    for (const item of Array.isArray(value) ? value : [value]) params.append(key, String(item));
  }
  const text = params.toString();
  return text && `?${text}`;
}

/** 받은 답 속의 상품을 기억해 둔다. */
async function keeping<T>(reply: Promise<T>, productsOf: (data: T) => Product[]): Promise<T> {
  const data = await reply;
  if (SERVER) keepProducts(productsOf(data));
  return data;
}
const inCart = (reply: Promise<Page<CartItem>>) => keeping(reply, ({ items }) => items.map(({ product }) => product));
const inOrder = (reply: Promise<OrderView>) => keeping(reply, ({ items }) => items.map(({ product }) => product));

/** 나누어 주는 목록을 끝까지 받는다. */
async function everyItem<T>(path: string, query: Record<string, unknown> = {}): Promise<T[]> {
  const items: T[] = [];
  let cursor: string | null = null;
  do {
    const page: Page<T> = await request<Page<T>>("GET", `${path}${queryOf({ ...query, limit: 50, cursor: cursor ?? undefined })}`);
    items.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor);
  return items;
}

/** 몸에 맞는 옷, 비슷한 옷, 함께 산 옷은 서버가 아직 찾지 못한다(docs/api.md 3번). 몸에 맞는 옷은 조건에 맞는 옷을 모두 받아 여기서 고르고, 비슷한 옷은 같은 종류의 옷으로 대신한다. */
async function serverProducts({ fit, similarTo, boughtWith, sort, ...query }: ProductQuery): Promise<Page<Product>> {
  if (boughtWith) return { items: [], nextCursor: null, total: 0 };
  const limit = query.limit ?? 12;
  const { member } = useShop.getState();
  const fits = (product: Product) => Number(bestFit(member!.body, product, member!.preference).wearable);
  if (fit && member && !similarTo) {
    // 나누어 받으면 몇 벌이 맞는지 셀 수 없어서 모두 받는다. 옷이 수백 벌로 늘면 서버가 골라야 한다.
    const all = await everyItem<Product>("/products", { ...query, sort: sort === "fitting" ? undefined : sort });
    const items = fit === "only" ? all.filter(fits) : all.sort((a, b) => fits(b) - fits(a));
    return { items: items.slice(0, query.limit), nextCursor: null, total: items.length };
  }
  // 비슷한 옷은 한 번에 받을 수 있는 만큼 받아서, 맞는 옷을 앞에 둔다.
  const picksFit = !!similarTo && fit === "first" && !!member;
  const page = await request<Page<Product>>("GET", `/products${queryOf({ ...query, sort: sort === "fitting" ? undefined : sort, ...(similarTo && { kind: findProduct(similarTo)?.kind, limit: picksFit ? 50 : limit + 1 }) })}`);
  if (!similarTo) return page;
  const others = page.items.filter(({ id }) => id !== similarTo);
  if (picksFit) others.sort((a, b) => fits(b) - fits(a));
  return { ...page, items: others.slice(0, limit) };
}

type Recent = { seen: Product[]; alike: Product[] };
/** 서버가 누구인지 아는 손님 */
const isKnown = () => !!SERVER && !!useShop.getState().account;

export const api = {
  me: () => request<Me>("GET", "/me"),
  changeMe: (change: MeChange) => request<Me>("PATCH", "/me", change),
  saveBody: (body: BodyProfileInput) => request<BodyProfile>("PUT", "/me/body", body),
  measureBody: ({ front, side }: { front: string; side: string }) => request<BodyProfile>("POST", "/me/body/photos", { front, side }),
  signup: (body: SignupInput) => request<Me>("POST", "/auth/signup", body),
  login: (body: LoginInput) => request<Me>("POST", "/auth/login", body),
  logout: () => request<void>("POST", "/auth/logout"),
  products: (query: ProductQuery) => keeping(SERVER ? serverProducts(query) : request<Page<Product>>("GET", `/products${queryOf(query)}`), ({ items }) => items),
  /** 파는 옷 모두. 비율처럼 하나도 빠지면 안 되는 계산에 쓴다. */
  everyProduct: () => keeping(everyItem<Product>("/products"), (products) => products),
  product: (id: string) => keeping(request<ProductDetail>("GET", `/products/${encodeURIComponent(id)}`), ({ product }) => [product]),
  suggestions: (q: string) => request<Suggestions>("GET", `/products/suggestions${queryOf({ q })}`),
  productModel: (id: string, size: Size, colorName: string) => request<ProductModel>("GET", `/products/${encodeURIComponent(id)}/model${queryOf({ size, colorName })}`),
  bodyModel: () => request<BodyModel>("GET", "/me/body/model"),
  wishes: () => keeping(everyItem<Product>("/me/wishes"), (products) => products),
  wish: (id: string, on: boolean) => request<void>(on ? "PUT" : "DELETE", `/me/wishes/${encodeURIComponent(id)}`),
  cart: () => inCart(request("GET", "/cart")),
  addToCart: (item: NewCartItem) => inCart(request("POST", "/cart/items", item)),
  changeCartItem: (id: string, change: CartItemChange) => inCart(request("PATCH", `/cart/items/${id}`, change)),
  removeCartItem: (id: string) => inCart(request("DELETE", `/cart/items/${id}`)),
  repairShops: () => request<Page<RepairShop>>("GET", "/repair-shops"),
  repairReviews: (shopId: string, cursor?: string) => request<Page<RepairReview>>("GET", `/repair-shops/${encodeURIComponent(shopId)}/reviews${queryOf({ limit: 10, cursor })}`),
  writeRepairReview: (review: NewRepairReview) => request<RepairReview>("POST", "/repair-reviews", review),
  quote: (body: QuoteRequest) => request<Quote>("POST", "/orders/quote", body),
  order: (body: OrderRequest, key: string) => inOrder(request("POST", "/orders", body, { "Idempotency-Key": key })),
  orders: () => keeping(everyItem<OrderView>("/orders"), (orders) => orders.flatMap(({ items }) => items.map(({ product }) => product))),
  orderById: (id: string) => inOrder(request("GET", `/orders/${encodeURIComponent(id)}`)),
  cancelOrder: (id: string) => inOrder(request("POST", `/orders/${encodeURIComponent(id)}/cancel`)),
  received: (shipmentId: string) => inOrder(request("POST", `/shipments/${encodeURIComponent(shipmentId)}/received`)),
  reviews: (productId: string) => everyItem<ReviewView>(`/products/${encodeURIComponent(productId)}/reviews`),
  myReviews: () => everyItem<ReviewView>("/me/reviews"),
  writeReview: (review: NewReview) => request<ReviewView>("POST", "/reviews", review),
  removeReview: (id: string) => request<void>("DELETE", `/reviews/${encodeURIComponent(id)}`),
  returns: () => request<Page<ReturnView>>("GET", "/returns"),
  askReturn: (body: NewReturn) => request<ReturnView>("POST", "/returns", body),
  answerReturn: (id: string, answer: string) => request<ReturnView>("PATCH", `/returns/${id}`, { answer }),
  disputeReturn: (id: string, dispute: string) => request<ReturnView>("POST", `/returns/${id}/dispute`, { dispute }),
  cancelReturn: (id: string) => request<void>("DELETE", `/returns/${id}`),
  memories: () => request<Page<Memory>>("GET", "/me/memories"),
  remember: (memory: NewMemory) => request<Memory>("POST", "/me/memories", memory),
  forget: (id: string) => request<void>("DELETE", `/me/memories/${encodeURIComponent(id)}`),

  /* 판매자와 운영자. 연습 모드의 화면은 부르지 않고 work-store.ts를 쓴다. */
  shop: () => request<SellerShop>("GET", "/seller/shop"),
  /** isAgain은 고쳐서 다시 신청하는 것 */
  applyShop: ({ name, isAgain }: { name: string; isAgain: boolean }) => request<SellerShop>(isAgain ? "PUT" : "POST", "/seller/shop", { name }),
  myListings: () => everyItem<ServerListing>("/seller/products"),
  /** 이미 있던 사이즈와 색의 재고는 PUT으로 바뀌지 않는다. 판매자가 고친 재고만 따로 보내야, 고치는 사이에 팔린 옷이 되살아나지 않는다. */
  saveListing: async ({ id, input, changedStock = [] }: { id?: string; input: ListingInput; changedStock?: Stock[] }) => {
    if (id) {
      let saved = await request<ServerListing>("PUT", `/seller/products/${id}`, input);
      for (const stock of changedStock) saved = await api.changeStock({ id, ...stock });
      return saved;
    }
    return (await request<Page<ServerListing>>("POST", "/seller/products", { items: [input] })).items[0];
  },
  writeNote: async (check: ListingCheck) => (await request<{ note: string | null }>("POST", "/seller/products/check", check)).note,
  changeStock: ({ id, ...stock }: Stock & { id: string }) => request<ServerListing>("PATCH", `/seller/products/${id}/stock`, stock),
  shipments: (tab: ShipmentTab) => everyItem<SellerShipment>("/seller/shipments", { tab }),
  prepareShipment: (id: string) => request<SellerShipment>("POST", `/seller/shipments/${id}/prepare`),
  /** 이미 보낸 주문이면 송장 번호를 고친다. */
  sendShipment: ({ id, ...parcel }: { id: string; carrier: string; trackingNumber: string }) => request<SellerShipment>("POST", `/seller/shipments/${id}/send`, parcel),
  /** 보내지 못하는 우리 가게 옷만 취소한다. */
  refuseShipment: ({ id, reason }: { id: string; reason: string }) => request<SellerShipment>("POST", `/seller/shipments/${id}/cancel`, { reason }),
  sellerReturns: () => request<Page<ReturnView>>("GET", "/seller/returns"),
  decideReturn: ({ id, ...decision }: { id: string } & ReturnDecision) => request<ReturnView>("PATCH", `/seller/returns/${id}`, decision),
  waitingShops: () => everyItem<SellerShop>("/ops/shops", { status: "review" }),
  /** 운영자가 보지 못한 이름을 정하지 않도록 본 이름을 함께 보낸다. */
  decideShop: ({ id, ...body }: { id: string; name: string; status: ShopStatus; requestNote?: string }) => request<SellerShop>("PATCH", `/ops/shops/${id}`, body),
  waitingListings: () => everyItem<ServerListing>("/ops/products", { status: "review" }),
  /** 운영자가 본 뒤에 바뀐 옷은 서버가 승인하지 않도록 본 때의 updatedAt을 함께 보낸다. */
  decideListings: ({ listings, ...choice }: { listings: ServerListing[]; status: ListingStatus; requestNote?: string }) =>
    request<Page<ServerListing>>("PATCH", "/ops/products", { items: listings.map(({ id, updatedAt }) => ({ id, updatedAt })), ...choice }),
  disputes: () => request<Page<ReturnView>>("GET", "/ops/returns"),
  settleReturn: ({ id, status }: { id: string; status: Settlement }) => request<ReturnView>("PATCH", `/ops/returns/${id}`, { status }),

  /* 아래는 서버에 아직 없다. 서버에 연결해도 이 브라우저에 저장하거나 비워 둔다. */
  brands: () => (SERVER ? Promise.resolve([]) : askPractice<string[]>("GET", "/brands")),
  /** 서버에 연결하지 않으면 모은 검색어가 없어서 순위도 없다. */
  popularSearches: () => (SERVER ? request<Page<string>>("GET", "/searches/popular") : Promise.resolve({ items: [], nextCursor: null, total: 0 })),
  countSearch: (q: string) => (SERVER ? request<void>("POST", "/searches", { q }) : Promise.resolve()),

  /* 본 옷과 입어 본 옷. 로그인하지 않은 손님의 것은 이 브라우저에만 둔다. */
  recentProducts: () => (isKnown() ? keeping(request<Recent>("GET", "/products/recent"), ({ seen, alike }) => [...seen, ...alike]) : askPractice<Recent>("GET", "/products/recent")),
  viewProduct: async (id: string) => {
    // 옷장의 "최근 본 옷"은 브라우저에 적힌 것을 쓴다. 여기 적으면 홈이 추천을 새로 받으므로 서버에 먼저 알린다.
    try { if (isKnown()) await request<void>("POST", `/products/${encodeURIComponent(id)}/views`); } finally { await askPractice<void>("POST", `/products/${encodeURIComponent(id)}/views`); }
  },
  tryProduct: async ({ productId, ...tried }: NewCartItem) => { if (isKnown()) await request<void>("POST", `/products/${encodeURIComponent(productId)}/tries`, tried); },
};
