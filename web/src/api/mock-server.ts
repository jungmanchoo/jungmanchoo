import type { Product, Size } from "@/features/catalog/catalog-types";
import { familyOf } from "@/features/catalog/color-family";
import { kindNames, sorted } from "@/features/catalog/listing";
import { allProducts, findProduct } from "@/features/catalog/products";
import { salePrice } from "@/features/catalog/sample-products";
import { coupons, HEM_PRICE, repairShops, sellerCouponOf } from "@/features/checkout/order-rules";
import { bestFit } from "@/features/fit/fit-rules";
import { stockLeftOf } from "@/features/seller/stock";
import { fakeNumber, useLife } from "@/features/shell/life-store";
import { type CartLine, type Order, slotOf, useShop } from "@/features/shell/shop-store";
import type { ApiErrorBody, CartItem, CartItemChange, Coupon, NewCartItem, NewMemory, OrderRequest, OrderView, Page, Quote, QuoteRequest } from "./contract";

/* NestJS 서버가 생기기 전까지 같은 주소와 같은 모양으로 답하는 연습 서버. 값은 이 브라우저에만 저장한다. 서버가 붙으면 이 파일을 지운다. */

const DELAY_MS = 180;
const PAY_DELAY_MS = 700;
type Reply = { status: number; data?: unknown };
class Refusal extends Error { constructor(readonly status: number, readonly body: ApiErrorBody) { super(body.message); } }
const refuse = (status: number, code: string, message: string, details?: unknown): never => { throw new Refusal(status, { code, message, details }); };
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const slot = (product: Product) => slotOf(product.sizes[0].kind);
const fitsMember = (product: Product) => {
  const { member } = useShop.getState();
  return !!member && bestFit(member.body, product, member.preference).wearable;
};

function listProducts(params: URLSearchParams): Page<Product> {
  const text = (key: string) => params.get(key) ?? "";
  const words = text("q").split(/\s+/).filter(Boolean);
  const brands = params.getAll("brand");
  const colors = params.getAll("color");
  const { member } = useShop.getState();
  const base = findProduct(text("similarTo") || text("boughtWith"));
  let found = allProducts().filter((product) => {
    const about = `${product.brand} ${product.name} ${product.note} ${kindNames[product.sizes[0].kind]} ${product.colors.map(({ name }) => name).join(" ")}`;
    return words.every((word) => about.includes(word))
      && (!text("kind") || product.sizes[0].kind === text("kind"))
      && (brands.length === 0 || brands.includes(product.brand))
      && (!text("minPrice") || salePrice(product) >= Number(text("minPrice"))) && (!text("maxPrice") || salePrice(product) <= Number(text("maxPrice")))
      && (colors.length === 0 || product.colors.some(({ hex }) => colors.includes(familyOf(hex))))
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

function suggest(q: string) {
  const plain = q.replaceAll(" ", "");
  const products = allProducts();
  const brands = [...new Set(products.map(({ brand }) => brand))].filter((brand) => plain && brand.includes(plain)).slice(0, 2);
  return { brands, names: [...new Set(products.map(({ name }) => name))].filter((name) => plain && name.replaceAll(" ", "").includes(plain)).slice(0, 6 - brands.length) };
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

/** 같은 옷을 색과 수선만 다르게 여러 줄 담아도 남은 재고와 견줄 수 있게 합쳐서 센다. */
const shortOf = (items: CartItem[]) => items.filter((item) => {
  const asked = items.filter((other) => other.product.id === item.product.id && other.size === item.size && other.colorName === item.colorName).reduce((sum, { quantity }) => sum + quantity, 0);
  return item.left !== null && asked > item.left;
});

function quote({ couponId, repairShopId }: QuoteRequest): Quote {
  const items = cart().filter(({ checked }) => checked);
  const { marks } = useLife.getState();
  const goods = items.reduce((sum, { product, quantity }) => sum + salePrice(product) * quantity, 0);
  const hemItems = items.filter(({ hemCutCm }) => hemCutCm > 0);
  const extra = repairShops.find(({ id }) => id === repairShopId)?.extra ?? 0;
  const hems = hemItems.length ? hemItems.reduce((sum, { quantity }) => sum + HEM_PRICE * quantity, 0) + extra : 0;
  const sent = marks.gotSellerCoupon ? sellerCouponOf(marks) : null;
  const brandGoods = items.filter(({ product }) => product.brand === sent?.brand).reduce((sum, { product, quantity }) => sum + salePrice(product) * quantity, 0);
  const owned: Coupon[] = [
    ...coupons.map((coupon) => ({ ...coupon, usable: goods >= coupon.over && (coupon.id !== "hem" || hems > 0) })),
    ...(sent ? [{ ...sent, usable: brandGoods >= sent.over }] : []),
  ].filter(({ id }) => !marks[`usedCoupon:${id}`]);
  const discount = Math.min(goods + hems, owned.find(({ id, usable }) => usable && id === couponId)?.minus ?? 0);
  return { items, goods, hems, discount, shipping: 0, total: goods + hems - discount, coupons: owned.sort((a, b) => Number(b.usable) - Number(a.usable)) };
}

function orderView(order: Order): OrderView {
  const items = order.lines.flatMap((line) => {
    const product = findProduct(line.productId);
    if (!product) return [];
    const { id, size, hemCutCm, quantity } = line;
    return [{ id, productId: product.id, name: product.name, color: product.colors.find(({ name }) => name === line.colorName) ?? product.colors[0], size, hemCutCm, quantity, price: line.paidPrice ?? salePrice(product), product }];
  });
  const goods = items.reduce((sum, { price, quantity }) => sum + price * quantity, 0);
  const { hems = 0, discount = 0, receiver = null, payWay = "card" } = order;
  return { id: order.id, orderedAt: order.orderedAt, items, receiver, goods, hems, discount, shipping: 0, total: order.total, payWay };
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
    id: crypto.randomUUID(), orderedAt: new Date().toISOString(), total: now.total, hems: now.hems, discount: now.discount, receiver: body.receiver, payWay: body.payWay, couponId: now.discount > 0 ? (body.couponId ?? undefined) : undefined,
    lines: now.items.map(({ id, product, size, colorName, hemCutCm, quantity }) => ({ id, productId: product.id, size, colorName, hemCutCm, quantity, checked: true, paidPrice: salePrice(product) })),
  };
  useShop.getState().addOrder(order);
  return orderView(order);
}

async function route(method: string, path: string, body: unknown, headers: Record<string, string>): Promise<Reply> {
  const { pathname, searchParams } = new URL(path, "http://mock");
  const [name, id, child] = pathname.slice(1).split("/").map(decodeURIComponent);
  const shop = useShop.getState();
  const known = (productId: string) => findProduct(productId) ?? refuse(404, "PRODUCT_NOT_FOUND", "없는 상품이에요.");
  switch (`${method} ${name}`) {
    case "GET brands": return { status: 200, data: [...new Set(allProducts().map(({ brand }) => brand))] };
    case "GET products": {
      if (!id) return { status: 200, data: listProducts(searchParams) };
      if (id === "suggestions") return { status: 200, data: suggest(searchParams.get("q") ?? "") };
      if (id === "recent") return { status: 200, data: recent() };
      const product = known(id);
      return { status: 200, data: { product, stock: product.sizes.flatMap(({ size }) => product.colors.map((color) => ({ size, colorName: color.name, left: stockLeftOf(id, size, color.name) }))) } };
    }
    case "POST products": known(id); if (child === "views") shop.view(id); return { status: 204 };
    case "GET cart": return { status: 200, data: cart() };
    case "POST cart": {
      const item = body as NewCartItem;
      known(item.productId);
      if (stockLeftOf(item.productId, item.size as Size, item.colorName) === 0) refuse(409, "OUT_OF_STOCK", "방금 다 팔렸어요.");
      shop.addToCart(item);
      return { status: 201, data: cart() };
    }
    case "PATCH cart": shop.updateLine(child, body as CartItemChange); return { status: 200, data: cart() };
    case "DELETE cart": shop.removeLine(child); return { status: 200, data: cart() };
    case "POST orders": {
      if (id === "quote") return { status: 200, data: quote(body as QuoteRequest) };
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
      const order = shop.orders.find((item) => item.id === id && !item.isSample);
      return { status: 200, data: orderView(order ?? refuse(404, "ORDER_NOT_FOUND", "없는 주문이에요.")) };
    }
    case "GET me": case "POST me": case "DELETE me": {
      if (id !== "memories") return refuse(404, "NOT_FOUND", "없는 주소예요.");
      if (!shop.account && !shop.member) return refuse(401, "UNAUTHENTICATED", "로그인하고 다시 해 주세요.");
      if (method === "GET") return { status: 200, data: { items: shop.memories, nextCursor: null, total: shop.memories.length } };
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
