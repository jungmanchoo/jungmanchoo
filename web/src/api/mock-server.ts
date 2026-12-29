import type { Product, Size } from "@/features/catalog/catalog-types";
import { familyOfColor } from "@/features/catalog/color-family";
import { kindWords, sorted } from "@/features/catalog/listing";
import { allProducts, findProduct, reviewsOf } from "@/features/catalog/products";
import { hemArrived, repairReviewRefusal, type RepairState, reviewsOfShop, sampleRepairReviews, shopView } from "@/features/care/repair-rules";
import { hasWord, joinedPattern, unfinishedPattern } from "@/features/catalog/search-words";
import { coupons, HEM_PRICE, repairShops, sellerCouponOf } from "@/features/checkout/order-rules";
import { bestFit } from "@/features/fit/fit-rules";
import { stockLeftOf } from "@/features/seller/stock";
import { reasonOf } from "@/features/seller/seller-types";
import { useWork } from "@/features/seller/work-store";
import { fakeNumber, reviewFitNames, reviewKey, shipKey, useLife, type WrittenReview } from "@/features/shell/life-store";
import { type CartLine, exampleGuest, type Order, slotOf, useShop } from "@/features/shell/shop-store";
import type { ApiErrorBody, BodyModel, CartItem, CartItemChange, Coupon, NewCartItem, NewMemory, NewRepairReview, NewReturn, NewReview, OrderRequest, OrderView, Page, ProductDetail, ProductModel, Quote, QuoteRequest, RepairReview, ReturnView, ReviewFit, ReviewView, Shipment } from "./contract";

/* NEXT_PUBLIC_API_URL이 비어 있을 때 쇼핑몰 서버와 같은 주소, 같은 모양으로 답하는 연습 서버. 값은 이 브라우저에만 저장한다. */

const DELAY_MS = 180;
const PAY_DELAY_MS = 700;
type Reply = { status: number; data?: unknown };
class Refusal extends Error { constructor(readonly status: number, readonly body: ApiErrorBody) { super(body.message); } }
const refuse = (status: number, code: string, message: string, details?: unknown): never => { throw new Refusal(status, { code, message, details }); };
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const slot = (product: Product) => slotOf(product.kind);
const fitsMember = (product: Product) => {
  const { member } = useShop.getState();
  return !!member && bestFit(member.body, product, member.preference).wearable;
};

function listProducts(params: URLSearchParams): Page<Product> {
  const text = (key: string) => params.get(key) ?? "";
  const words = text("q").normalize("NFC").split(/\s+/).filter(Boolean);
  const brands = params.getAll("brand");
  const colors = params.getAll("color");
  const { member } = useShop.getState();
  const base = findProduct(text("similarTo") || text("boughtWith"));
  let found = allProducts().filter((product) => {
    const about = `${product.brand} ${product.name} ${product.note} ${kindWords[product.kind]} ${product.colors.map(({ name }) => name).join(" ")}`.toLowerCase();
    return words.every((word) => hasWord(about, product.kind, word) || new RegExp(joinedPattern(word)).test(`${product.brand} ${product.name}`.toLowerCase()))
      && (!text("kind") || product.kind === text("kind"))
      && (brands.length === 0 || brands.includes(product.brand))
      && (!text("minPrice") || product.salePrice >= Number(text("minPrice"))) && (!text("maxPrice") || product.salePrice <= Number(text("maxPrice")))
      && (colors.length === 0 || product.colors.some((color) => colors.includes(familyOfColor(color))))
      && (!text("onSale") || product.salePercent > 0)
      && (text("fit") !== "only" || !member || fitsMember(product))
      && (!text("similarTo") || (!!base && product.id !== base.id && slot(product) === slot(base)))
      && (!text("boughtWith") || (!!base && slot(product) !== slot(base)));
  });
  if (text("boughtWith")) {
    const age = Math.floor((member?.info.age ?? 27) / 10) * 10;
    const count = (product: Product) => fakeNumber(product.id + age, 0, 99) + product.soldCount;
    found.sort((a, b) => count(b) - count(a));
  } else if (!text("similarTo")) found = sorted(found, (text("sort") || "popular") as Parameters<typeof sorted>[1]);
  if (text("fit") === "first" && member) found.sort((a, b) => Number(fitsMember(b)) - Number(fitsMember(a)));
  const start = Number(text("cursor") || 0);
  const end = start + Number(text("limit") || 12);
  return { items: found.slice(start, end), nextCursor: end < found.length ? String(end) : null, total: found.length };
}

/** 적은 말로 시작하는 이름, 적은 말이 든 이름, 뜻이 같은 말이 든 이름 순서로 보여 주고, 없으면 이어질 수 있는 이름을 보여 준다. 쇼핑몰 서버(api/src/products/product-query.ts)와 같게 둔다. */
function suggest(q: string) {
  const word = q.trim().toLowerCase();
  if (!word) return { brands: [], names: [] };
  const words = word.split(/\s+/);
  const joined = new RegExp(joinedPattern(word));
  const products = sorted(allProducts(), "popular");
  const pick = (hasName: (name: string, kind: Product["kind"]) => boolean, hasBrand: (name: string) => boolean) => {
    const brands = [...new Set(products.map(({ brand }) => brand))].filter((brand) => hasBrand(brand.toLowerCase())).slice(0, 2);
    const names = [...new Set(products.filter(({ name, kind }) => hasName(name.toLowerCase(), kind)).map(({ name }) => name))];
    return { brands, names: names.sort((a, b) => order(a) - order(b)).slice(0, 6 - brands.length) };
  };
  const has = (name: string) => name.includes(word) || joined.test(name);
  const order = (name: string) => { const text = name.toLowerCase(); return !has(text) ? 2 : text.startsWith(word) || text.search(joined) === 0 ? 0 : 1; };
  const found = pick((name, kind) => has(name) || words.every((each) => hasWord(name, kind, each)), has);
  const pattern = found.brands.length + found.names.length === 0 && unfinishedPattern(word);
  if (!pattern) return found;
  const unfinished = new RegExp(pattern);
  // 이름에서 떨어져 있는 두 낱말을 적을 때는 마지막 낱말만 덜 적은 것으로 본다.
  const before = words.slice(0, -1);
  const last = new RegExp(unfinishedPattern(words[words.length - 1])!);
  return pick((name, kind) => unfinished.test(name) || (before.every((each) => hasWord(name, kind, each)) && last.test(name)), (name) => unfinished.test(name));
}

/** 최근에 본 옷과, 두 벌 넘게 본 종류에서 고른 비슷한 옷 */
function recent() {
  const { recent: ids, member, personalized } = useShop.getState();
  const seen = ids.flatMap((id) => findProduct(id) ?? []);
  const alike = member && personalized && seen.length > 1 ? allProducts().filter((item) => !ids.includes(item.id) && seen.some((one) => slot(one) === slot(item) && one.detail === item.detail)).slice(0, 8) : [];
  return { seen, alike };
}

const cartItem = ({ id, productId, size, colorName, hemCutCm, quantity, checked }: CartLine): CartItem[] => {
  const product = findProduct(productId);
  return product ? [{ id, product, size, colorName, hemCutCm, quantity, checked, left: stockLeftOf(productId, size, colorName) }] : [];
};
const cart = () => useShop.getState().cart.flatMap(cartItem);
const pageOf = <T>(items: T[]): Page<T> => ({ items, nextCursor: null, total: items.length });

/** 같은 옷을 색과 수선만 다르게 여러 줄 담아도 남은 재고와 견줄 수 있게 합쳐서 센다. */
const shortOf = (items: CartItem[]) => items.filter((item) => {
  const asked = items.filter((other) => other.product.id === item.product.id && other.size === item.size && other.colorName === item.colorName).reduce((sum, { quantity }) => sum + quantity, 0);
  return item.left !== null && asked > item.left;
});

function quote({ couponId, repairShopId }: QuoteRequest): Quote {
  const items = cart().filter(({ checked }) => checked);
  const { marks } = useLife.getState();
  const goods = items.reduce((sum, { product, quantity }) => sum + product.salePrice * quantity, 0);
  const hemItems = items.filter(({ hemCutCm }) => hemCutCm > 0);
  const extra = repairShops.find(({ id }) => id === repairShopId)?.extra ?? 0;
  const hems = hemItems.length ? hemItems.reduce((sum, { quantity }) => sum + HEM_PRICE * quantity, 0) + extra : 0;
  const sent = marks.gotSellerCoupon ? sellerCouponOf(marks) : null;
  const brandGoods = items.filter(({ product }) => product.brand === sent?.brand).reduce((sum, { product, quantity }) => sum + product.salePrice * quantity, 0);
  const owned: Coupon[] = [
    ...coupons.map((coupon) => ({ ...coupon, brand: null, state: "available" as const, usable: goods >= coupon.over && (coupon.id !== "hem" || hems > 0) })),
    ...(sent ? [{ ...sent, state: "available" as const, usable: brandGoods >= sent.over }] : []),
  ].filter(({ id }) => !marks[`usedCoupon:${id}`]);
  const discount = Math.min(goods + hems, owned.find(({ id, usable }) => usable && id === couponId)?.minus ?? 0);
  return { items, goods, hems, discount, shipping: 0, total: goods + hems - discount, coupons: owned.sort((a, b) => Number(b.usable) - Number(a.usable)) };
}

function detailOf(product: Product): ProductDetail {
  const { body, preference } = useShop.getState().member ?? exampleGuest;
  const total = fakeNumber(product.id, 18, 60);
  return {
    product, viewerCount: fakeNumber(product.id, 4, 38), similarBodies: { total, count: Math.round(total * 0.78), size: bestFit(body, product, preference).garment.size },
    stock: product.sizes.flatMap(({ size }) => product.colors.map((color) => ({ size, colorName: color.name, left: stockLeftOf(product.id, size, color.name) }))),
  };
}

/** 임시: 3D 자리를 켜 보려고 도형으로 만든 일자 슬랙스(차콜)뿐이다. 진짜 3D 파일을 주는 서버가 생기면 public/practice-3d와 함께 지운다. */
function modelOf(product: Product, params: URLSearchParams): ProductModel {
  const size = params.get("size");
  if (product.id !== "slacks" || params.get("colorName") !== "차콜") refuse(404, "MODEL_NOT_FOUND", "아직 3D로 만들지 않은 옷이에요.");
  return {
    status: "ready", reason: null, presetId: "practice", presetBody: exampleGuest.body,
    files: { bodyUrl: "/practice-3d/body.glb", garmentUrl: `/practice-3d/slacks-${size}.glb`, pressureUrl: null },
  };
}

/** 임시: 3D 자리를 켜 보려고 도형으로 만든 몸뿐이다. 진짜 3D 파일을 주는 서버가 생기면 public/practice-3d와 함께 지운다. */
function bodyModelOf(): BodyModel {
  return { presetId: "practice", presetBody: exampleGuest.body, bodyUrl: "/practice-3d/body.glb" };
}

const statuses = ["paid", "preparing", "shipped", "delivered"] as const;
/** 내 가게의 옷은 판매자가 누른 단계를, 다른 가게의 옷은 주문하고 지난 시간으로 단계를 정한다. */
function statusOf(order: Order, brand: string): Shipment["status"] {
  const sent = useLife.getState().marks[shipKey(order.id, brand)];
  return statuses[sent ? Number(sent) : useWork.getState().shop?.name === brand ? 0 : Math.min(2, Math.floor((Date.now() - Date.parse(order.orderedAt)) / 60000))];
}
const myOrders = () => useShop.getState().orders.filter((order) => !order.isSample);
/** 진짜 서버처럼 한국 날짜 뒤에 이어지는 번호를 붙인다. */
const orderNumberOf = (order: Order) => `${new Date(Date.parse(order.orderedAt) + 9 * 3600_000).toISOString().slice(0, 10).replaceAll("-", "")}-${String(myOrders().length - myOrders().findIndex(({ id }) => id === order.id)).padStart(4, "0")}`;

/** 취소하면 쓴 쿠폰을 돌려주고, 맡긴 수선과 반품 신청도 없앤다. */
function cancelOrder(order: Order) {
  if (order.canceled) return;
  if (shipmentsOf(order).some(({ status, canceledAt }) => !canceledAt && status !== "paid")) refuse(409, "ALREADY_PREPARING", "판매자가 준비를 시작해서 취소할 수 없어요.");
  const ids = order.lines.map(({ id }) => id);
  const { mark, put, repairs } = useLife.getState();
  const { returns, cancelReturn } = useWork.getState();
  useShop.getState().cancelOrder(order.id);
  if (order.couponId) mark(`usedCoupon:${order.couponId}`);
  put({ repairs: repairs.filter(({ id }) => !ids.includes(id)) });
  returns.filter(({ line }) => ids.includes(line.id)).forEach(({ id }) => cancelReturn(id));
}

function shipmentsOf(order: Order): Shipment[] {
  const brandOf = (line: CartLine) => findProduct(line.productId)?.brand;
  const brands = [...new Set(order.lines.flatMap((line) => brandOf(line) ?? []))];
  return brands.map((brand) => {
    const refused = order.refused?.find((one) => one.brand === brand);
    return { id: `${order.id}:${brand}`, brand, itemIds: order.lines.filter((line) => brandOf(line) === brand).map(({ id }) => id), status: statusOf(order, brand), carrier: null, trackingNumber: null, canceledAt: refused?.at ?? null, cancelReason: refused?.reason ?? null };
  });
}

const repairReviewsOn = (shopId: string) => reviewsOfShop([...useLife.getState().repairReviews, ...sampleRepairReviews], shopId, myName());
/** 후기 기능 전에 한 주문에는 수선집이 적혀 있지 않아서, 수선을 맡기지 않은 것으로 본다. */
const repairShopOf = (order: Order) => (order.lines.some(({ hemCutCm }) => hemCutCm > 0) ? repairShops.find(({ id }) => id === order.repairShopId) : undefined);
const repairState = (order: Order): RepairState => ({
  repaired: !!repairShopOf(order),
  arrived: !order.canceled && hemArrived(shipmentsOf(order), order.lines.filter(({ hemCutCm }) => hemCutCm > 0).map(({ id }) => id)),
  reviewed: useLife.getState().repairReviews.some(({ orderId }) => orderId === order.id),
});
function repairShopView(order: Order): OrderView["repairShop"] {
  const shop = repairShopOf(order);
  if (!shop) return null;
  const { arrived, reviewed } = repairState(order);
  return { id: shop.id, name: shop.name, canReview: arrived && !reviewed };
}
function listRepairReviews(shopId: string, params: URLSearchParams): Page<RepairReview> {
  if (!repairShops.some(({ id }) => id === shopId)) refuse(404, "REPAIR_SHOP_NOT_FOUND", "없는 수선집이에요.");
  const found = repairReviewsOn(shopId);
  const start = Number(params.get("cursor") || 0);
  const end = start + Math.min(Number(params.get("limit") || 20), 50);
  return { items: found.slice(start, end), nextCursor: end < found.length ? String(end) : null, total: found.length };
}
function writeRepairReview(input: NewRepairReview): RepairReview {
  const order = myOrders().find(({ id }) => id === input.orderId);
  const refusal = repairReviewRefusal(input, order && repairState(order));
  if (refusal) refuse(...refusal);
  const { id, repairShopId } = order!;
  const { repairReviews, put } = useLife.getState();
  put({ repairReviews: [{ orderId: id, shopId: repairShopId!, name: myName() ?? "손님", stars: input.stars, text: input.text.trim(), createdAt: new Date().toISOString() }, ...repairReviews] });
  return repairReviewsOn(repairShopId!).find((review) => review.id === id)!;
}

function orderView(order: Order): OrderView {
  const written = new Set(myReviews().map(({ product }) => product.id));
  const items = order.lines.flatMap((line) => {
    const product = findProduct(line.productId);
    if (!product) return [];
    const { id, size, hemCutCm, quantity } = line;
    return [{ id, productId: product.id, name: product.name, color: product.colors.find(({ name }) => name === line.colorName) ?? product.colors[0], size, hemCutCm, quantity, price: line.paidPrice ?? product.salePrice, product, reviewed: written.has(product.id) }];
  });
  const goods = items.reduce((sum, { price, quantity }) => sum + price * quantity, 0);
  const { hems = 0, discount = 0, receiver = null, payWay = "card" } = order;
  return { id: order.id, orderNumber: orderNumberOf(order), orderedAt: order.orderedAt, canceledAt: order.canceledAt ?? (order.canceled ? order.orderedAt : null), items, shipments: shipmentsOf(order), receiver, goods, hems, discount, shipping: 0, total: order.total, payWay, repairShop: repairShopView(order) };
}

/** 이 손님의 반품 신청. 판매자 화면과 같은 저장소를 쓴다. */
function myReturns(): ReturnView[] {
  const orders = myOrders().map(orderView);
  return useWork.getState().returns.flatMap((request) => {
    const { id, line, buyerName, misfit, triedFit, status, question, answer } = request;
    const order = orders.find(({ items }) => items.some((item) => item.id === line.id));
    const item = order?.items.find((one) => one.id === line.id);
    return order && item ? [{ id, item, quantity: line.quantity, buyerName, reason: reasonOf(request), misfit, triedFit, status, question: question || null, answer: answer || null, refusal: request.refusal || null, dispute: request.dispute ?? null, settledAt: request.settledAt ?? null, createdAt: order.orderedAt }] : [];
  });
}
function askReturn({ orderItemId, quantity, reason, misfit, triedFit }: NewReturn): ReturnView {
  const order = myOrders().find(({ lines }) => lines.some(({ id }) => id === orderItemId)) ?? refuse(404, "ORDER_ITEM_NOT_FOUND", "주문한 옷이 아니에요.");
  const { productId, size, colorName, hemCutCm, quantity: bought } = order.lines.find(({ id }) => id === orderItemId)!;
  if (order.canceled) refuse(409, "NOT_RETURNABLE", "취소한 주문이에요.");
  if (!shipmentsOf(order).some(({ itemIds, status }) => itemIds.includes(orderItemId) && (status === "shipped" || status === "delivered"))) refuse(409, "NOT_RETURNABLE", "판매자가 옷을 보낸 뒤에 신청할 수 있어요.");
  if (hemCutCm > 0) refuse(409, "NOT_RETURNABLE", "수선한 옷은 반품할 수 없어요.");
  if (myReturns().filter(({ item }) => item.id === orderItemId).reduce((sum, one) => sum + one.quantity, quantity) > bought) refuse(409, "ALREADY_REQUESTED", "이미 반품을 신청한 옷이에요.");
  const { account, member } = useShop.getState();
  const id = crypto.randomUUID();
  useWork.getState().askReturn({ id, line: { id: orderItemId, productId, size, colorName, quantity }, buyerName: member?.name ?? account ?? "손님", reason, misfit, triedFit, status: "asked", question: "", answer: "" });
  return myReturns().find((one) => one.id === id)!;
}

const myName = () => { const { account, member } = useShop.getState(); return member?.name ?? account; };
/** 연습 상품에 미리 달린 후기에는 사이즈가 어땠는지가 없다. 쓴 때도 없어서 createdAt에는 지금을 적고, 화면에는 보여 주지 않는다. */
function reviewView(productId: string, { name, heightCm, size, stars, text, fit }: Omit<WrittenReview, "productId" | "fit"> & { fit?: string }): ReviewView {
  const id = reviewKey(productId, name);
  return {
    id, product: { id: productId, name: findProduct(productId)?.name ?? "" }, name: `${[...name][0]}**`, heightCm: heightCm || null, size, stars, text,
    fit: (Object.keys(reviewFitNames) as ReviewFit[]).find((key) => reviewFitNames[key] === fit) ?? null,
    answer: useLife.getState().marks[`answer:${id}`] || null, mine: name === myName(), createdAt: new Date().toISOString(),
  };
}
/** 운영자가 숨긴 후기는 뺀다. */
const reviewsOn = (productId: string) => {
  const { reviews, marks } = useLife.getState();
  return [...reviews.filter((review) => review.productId === productId), ...reviewsOf(productId)].map((review) => reviewView(productId, review)).filter(({ id }) => !marks[`hide:${id}`]);
};
const myReviews = () => useLife.getState().reviews.map((review) => reviewView(review.productId, review)).filter(({ mine }) => mine);
/** 연습 서버는 후기를 상품과 이름으로 구분해서, 같은 상품에는 한 번만 쓴다. 한 사람이 손님과 판매자를 모두 해 보므로 내 가게의 옷에도 쓸 수 있다. */
function writeReview({ orderItemId, stars, fit, text, showHeight }: NewReview): ReviewView {
  const order = myOrders().find(({ lines }) => lines.some(({ id }) => id === orderItemId)) ?? refuse(404, "ORDER_ITEM_NOT_FOUND", "주문한 옷이 아니에요.");
  if (!shipmentsOf(order).some(({ itemIds, status }) => itemIds.includes(orderItemId) && status === "delivered")) refuse(409, "NOT_DELIVERED", "옷을 받은 뒤에 후기를 쓸 수 있어요.");
  const { productId, size } = order.lines.find(({ id }) => id === orderItemId)!;
  if (myReviews().some(({ product }) => product.id === productId)) refuse(409, "ALREADY_REVIEWED", "이미 후기를 쓴 옷이에요.");
  const written: WrittenReview = { productId, name: myName() ?? "손님", heightCm: (showHeight && useShop.getState().member?.info.heightCm) || 0, size, stars, fit: reviewFitNames[fit], text };
  useLife.getState().put({ reviews: [written, ...useLife.getState().reviews] });
  return reviewView(productId, written);
}

/** 같은 열쇠로 두 번 온 주문에는 처음 만든 주문을 그대로 돌려준다. */
const orderKeys = new Map<string, Promise<OrderView>>();
async function placeOrder(body: OrderRequest): Promise<OrderView> {
  await wait(PAY_DELAY_MS);
  const now = quote(body);
  if (now.items.length === 0) refuse(400, "EMPTY_CART", "주문할 옷이 없어요.");
  const short = shortOf(now.items);
  if (short.length > 0) refuse(409, "OUT_OF_STOCK", "그사이 다 팔린 옷이 있어요.", { itemIds: short.map(({ id }) => id) });
  if (now.total !== body.expectedTotal) refuse(409, "PRICE_CHANGED", "그사이 금액이 바뀌었어요. 새 금액을 확인하고 다시 눌러 주세요.");
  const { mark, put, repairs } = useLife.getState();
  mark("address", body.receiver.address);
  if (now.discount > 0) mark(`usedCoupon:${body.couponId}`, "yes");
  const shop = repairShops.find(({ id }) => id === body.repairShopId) ?? repairShops[0];
  const hemItems = now.items.filter(({ hemCutCm }) => hemCutCm > 0);
  if (hemItems.length) put({ repairs: [...hemItems.map((item) => ({ id: item.id, title: item.product.name, detail: `밑단 ${item.hemCutCm}cm 줄이기`, shop: shop.name, price: HEM_PRICE * item.quantity })), ...repairs] });
  const order: Order = {
    id: crypto.randomUUID(), orderedAt: new Date().toISOString(), total: now.total, hems: now.hems, discount: now.discount, receiver: body.receiver, payWay: body.payWay, couponId: now.discount > 0 ? (body.couponId ?? undefined) : undefined, repairShopId: hemItems.length ? shop.id : undefined,
    lines: now.items.map(({ id, product, size, colorName, hemCutCm, quantity }) => ({ id, productId: product.id, size, colorName, hemCutCm, quantity, checked: true, paidPrice: product.salePrice })),
  };
  useShop.getState().addOrder(order);
  return orderView(order);
}

async function route(method: string, path: string, body: unknown, headers: Record<string, string>): Promise<Reply> {
  const { pathname, searchParams } = new URL(path, "http://mock");
  const [name, id, child] = pathname.slice(1).split("/").map(decodeURIComponent);
  const shop = useShop.getState();
  const known = (productId: string) => findProduct(productId) ?? refuse(404, "PRODUCT_NOT_FOUND", "없는 상품이에요.");
  const orderOf = (orderId: string) => myOrders().find((order) => order.id === orderId) ?? refuse(404, "ORDER_NOT_FOUND", "없는 주문이에요.");
  switch (`${method} ${name}`) {
    case "GET brands": return { status: 200, data: [...new Set(allProducts().map(({ brand }) => brand))] };
    case "GET products": {
      if (!id) return { status: 200, data: listProducts(searchParams) };
      if (id === "suggestions") return { status: 200, data: suggest(searchParams.get("q") ?? "") };
      if (id === "recent") return { status: 200, data: recent() };
      if (child === "reviews") return { status: 200, data: pageOf(reviewsOn(known(id).id)) };
      if (child === "model") return { status: 200, data: modelOf(known(id), searchParams) };
      return { status: 200, data: detailOf(known(id)) };
    }
    case "POST products": known(id); if (child === "views") shop.view(id); return { status: 204 };
    case "GET repair-shops":
      if (child === "reviews") return { status: 200, data: listRepairReviews(id, searchParams) };
      return { status: 200, data: pageOf(repairShops.map((one) => shopView(one, repairReviewsOn(one.id)))) };
    case "POST repair-reviews":
      if (!shop.account && !shop.member) return refuse(401, "UNAUTHENTICATED", "로그인하고 다시 해 주세요.");
      return { status: 201, data: writeRepairReview(body as NewRepairReview) };
    case "GET cart": return { status: 200, data: pageOf(cart()) };
    case "POST cart": {
      const item = body as NewCartItem;
      known(item.productId);
      if (stockLeftOf(item.productId, item.size as Size, item.colorName) === 0) refuse(409, "OUT_OF_STOCK", "방금 다 팔렸어요.");
      shop.addToCart(item);
      return { status: 201, data: pageOf(cart()) };
    }
    case "PATCH cart": shop.updateLine(child, body as CartItemChange); return { status: 200, data: pageOf(cart()) };
    case "DELETE cart": shop.removeLine(child); return { status: 200, data: pageOf(cart()) };
    case "POST orders": {
      if (id === "quote") return { status: 200, data: quote(body as QuoteRequest) };
      if (child === "cancel") { cancelOrder(orderOf(id)); return { status: 200, data: orderView(orderOf(id)) }; }
      const key = headers["Idempotency-Key"];
      if (!orderKeys.has(key)) {
        const made = placeOrder(body as OrderRequest);
        orderKeys.set(key, made);
        // 거절된 주문은 고쳐서 다시 보낼 수 있어야 한다.
        made.catch(() => orderKeys.delete(key));
      }
      return { status: 201, data: await orderKeys.get(key) };
    }
    case "GET orders": {
      return { status: 200, data: id ? orderView(orderOf(id)) : pageOf(myOrders().map(orderView)) };
    }
    case "GET returns": return { status: 200, data: pageOf(myReturns()) };
    case "POST returns":
      if (child === "dispute") {
        const refused = myReturns().find((one) => one.id === id) ?? refuse(404, "RETURN_NOT_FOUND", "없는 반품 신청이에요.");
        if (refused.status !== "refused" || refused.settledAt) refuse(409, "NOT_REFUSED", "판매자가 거절한 반품만 운영자에게 부탁할 수 있어요.");
        useWork.getState().updateReturn(id, { status: "disputed", dispute: (body as { dispute: string }).dispute });
        return { status: 200, data: myReturns().find((one) => one.id === id) };
      }
      return { status: 201, data: askReturn(body as NewReturn) };
    case "POST reviews": return { status: 201, data: writeReview(body as NewReview) };
    case "DELETE reviews": {
      const { reviews, put } = useLife.getState();
      if (!myReviews().some((review) => review.id === id)) refuse(404, "REVIEW_NOT_FOUND", "없는 후기예요.");
      put({ reviews: reviews.filter((review) => reviewKey(review.productId, review.name) !== id) });
      return { status: 204 };
    }
    case "PATCH returns": case "DELETE returns": {
      const found = myReturns().find((one) => one.id === id) ?? refuse(404, "RETURN_NOT_FOUND", "없는 반품 신청이에요.");
      const { cancelReturn, updateReturn } = useWork.getState();
      if (method === "DELETE") {
        if (found.status === "accepted") refuse(409, "ALREADY_ACCEPTED", "판매자가 반품을 받기로 해서 취소할 수 없어요.");
        if (found.status === "refused" || found.status === "disputed") refuse(409, "ALREADY_REFUSED", "판매자가 거절한 신청이라 취소할 수 없어요.");
        cancelReturn(id);
        return { status: 204 };
      }
      if (found.status !== "question") refuse(409, "NOT_ASKED", "판매자가 물어본 것이 없어요.");
      updateReturn(id, { status: "asked", answer: (body as { answer: string }).answer });
      return { status: 200, data: myReturns().find((one) => one.id === id) };
    }
    case "POST shipments": {
      const [orderId, brand] = id.split(/:(.*)/);
      const order = orderOf(orderId);
      useLife.getState().mark(shipKey(orderId, brand), "3");
      return { status: 200, data: orderView(order) };
    }
    case "GET me": case "POST me": case "PUT me": case "DELETE me": {
      if (method === "POST" && id === "body" && child === "photos") refuse(503, "BODY_SERVER_UNAVAILABLE", "연습 화면에서는 사진을 잴 수 없어요. 쇼핑몰 서버와 이으면 잴 수 있어요.");
      if (method === "GET" && id === "body" && child === "model") return { status: 200, data: bodyModelOf() };
      if (id === "wishes") {
        if (method === "GET") return { status: 200, data: pageOf(shop.wishes.flatMap((wished) => findProduct(wished) ?? [])) };
        shop.wish(known(child).id, method === "PUT");
        return { status: 204 };
      }
      if (id === "reviews") return { status: 200, data: pageOf(myReviews()) };
      if (id !== "memories") return refuse(404, "NOT_FOUND", "없는 주소예요.");
      if (!shop.account && !shop.member) return refuse(401, "UNAUTHENTICATED", "로그인하고 다시 해 주세요.");
      if (method === "GET") return { status: 200, data: pageOf(shop.memories) };
      if (method === "DELETE") { shop.forget(child); return { status: 204 }; }
      return { status: 201, data: shop.remember(body as NewMemory) };
    }
    default: return refuse(404, "NOT_FOUND", "없는 주소예요.");
  }
}

export async function answer(method: string, path: string, body: unknown, headers: Record<string, string>): Promise<Reply> {
  await wait(DELAY_MS);
  if (!navigator.onLine) return { status: 0, data: { code: "NETWORK", message: "인터넷 연결을 확인해 주세요." } };
  try {
    return await route(method, path, body, headers);
  } catch (error) {
    if (error instanceof Refusal) return { status: error.status, data: error.body };
    throw error;
  }
}
