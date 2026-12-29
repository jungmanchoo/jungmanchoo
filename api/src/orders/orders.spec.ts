import { afterAll, beforeAll, expect, test } from "vitest";
import { join, startApp, type TestApp } from "../testing.js";

let app: TestApp;
let repairShopId: string;
beforeAll(async () => {
  app = await startApp();
  repairShopId = (await app.db.repairShop.create({ data: { name: "고운수선", stars: 4, days: 1, extraPrice: 2000 } })).id;
});
afterAll(() => app?.close());

const receiver = { name: "연습", phone: "010-0000-0000", address: "연습시 연습로 1", addressDetail: "", memo: "" };
const add = (cookie: string, productId: string, hemCutCm = 0) => app.ask("POST", "/cart/items", { cookie, body: { productId, size: "M", colorName: "검정", hemCutCm } });
const quote = (cookie: string, body: object = {}) => app.ask("POST", "/orders/quote", { cookie, body: { couponId: null, repairShopId: null, ...body } });
const order = (cookie: string, expectedTotal: number, body: object = {}, key: string = crypto.randomUUID()) =>
  app.ask("POST", "/orders", { cookie, headers: { "Idempotency-Key": key }, body: { couponId: null, repairShopId: null, receiver, payWay: "card", expectedTotal, ...body } });
const cancel = (cookie: string, id: string) => app.ask("POST", `/orders/${id}/cancel`, { cookie });
const left = async (productId: string) => (await app.db.productVariant.findFirstOrThrow({ where: { productId } })).stock;
const cartCount = async (cookie: string) => (await app.ask("GET", "/cart", { cookie })).body.total;
const coupon = async (userId: string, data: { minus: number; over?: number; needsHem?: boolean }) => {
  const { id } = await app.db.coupon.create({ data: { name: "쿠폰", ...data } });
  await app.db.userCoupon.create({ data: { userId, couponId: id } });
  return id;
};

test("두 브랜드의 옷을 주문하면 배송이 둘로 나뉘고, 재고가 줄고, 주문한 옷만 장바구니에서 빠진다", async () => {
  const [pants, later] = await app.shop("바지가게", [{ name: "슬랙스", kind: "pants", price: 39000 }, {}]);
  const [coat] = await app.shop("코트가게", [{ name: "코트", kind: "outer", price: 59000, salePrice: 53100 }]);
  for (const { id } of [pants, later, coat]) await app.stock(id, 5);
  const { id: userId, cookie } = await join(app);
  await add(cookie, pants.id, 4);
  await add(cookie, pants.id, 4);
  await add(cookie, coat.id);
  const { items } = (await add(cookie, later.id)).body;
  await app.ask("PATCH", `/cart/items/${items[2].id}`, { cookie, body: { checked: false } });
  const couponId = await coupon(userId, { minus: 5000, over: 30000 });

  // 옷 39,000원 두 벌과 53,100원, 수선 3,000원 두 벌과 수선집 2,000원, 쿠폰 5,000원
  const money = { goods: 131100, hems: 8000, discount: 5000, shipping: 0, total: 134100 };
  expect((await quote(cookie, { couponId, repairShopId })).body).toMatchObject({ ...money, items: [{ quantity: 2 }, { quantity: 1 }], coupons: [{ id: couponId, brand: null, usable: true, state: "available" }] });
  const made = await order(cookie, 134100, { couponId, repairShopId });
  expect(made.status).toBe(201);
  expect(made.body).toMatchObject({
    ...money, orderNumber: expect.stringMatching(/^\d{8}-\d{4,}$/), canceledAt: null, receiver, payWay: "card",
    items: [{ name: "슬랙스", size: "M", color: { name: "검정", hex: "#000000" }, hemCutCm: 4, quantity: 2, price: 39000, reviewed: false }, { name: "코트", quantity: 1, price: 53100 }],
    shipments: [{ brand: "바지가게", status: "paid" }, { brand: "코트가게", status: "paid" }],
  });
  expect(made.body.shipments.flatMap(({ itemIds }: { itemIds: string[] }) => itemIds)).toEqual(made.body.items.map(({ id }: { id: string }) => id));
  expect([await left(pants.id), await left(coat.id), await left(later.id)]).toEqual([3, 4, 5]);
  expect((await app.ask("GET", "/cart", { cookie })).body.items).toMatchObject([{ product: { id: later.id } }]);

  // 나중에 값이 바뀌어도 주문한 때의 값이 남는다.
  await app.db.product.update({ where: { id: pants.id }, data: { name: "새 이름", price: 1, salePrice: 1 } });
  expect((await app.ask("GET", `/orders/${made.body.id}`, { cookie })).body).toMatchObject({ ...money, items: [{ name: "슬랙스", price: 39000 }, {}] });
});

test("결제하기를 두 번 눌러 같은 키가 와도 주문은 하나다", async () => {
  const [shirt] = await app.shop("두번가게", [{}]);
  await app.stock(shirt.id, 5);
  const { cookie } = await join(app);
  await add(cookie, shirt.id);
  const made = await Promise.all([1, 2, 3].map(() => order(cookie, 10000, {}, "same-key")));
  expect(made.map(({ status }) => status)).toEqual([201, 201, 201]);
  expect(new Set(made.map(({ body }) => body.id)).size).toBe(1);
  expect(await left(shirt.id)).toBe(4);
  // 다른 키로 또 오면 장바구니가 비어 있어서 거절한다.
  expect(await order(cookie, 10000)).toMatchObject({ status: 400, body: { code: "EMPTY_CART" } });
});

test("주문하면 산 옷마다 기록이 한 줄 남고, 거절하거나 다시 보낸 주문은 더 남기지 않는다", async () => {
  const [shirt] = await app.shop("산기록가게", [{}]);
  const [pants] = await app.shop("산기록바지", [{ kind: "pants" }]);
  for (const { id } of [shirt, pants]) await app.stock(id, 5);
  const { id: userId, cookie } = await join(app);
  for (const { id } of [shirt, shirt, pants]) await add(cookie, id);
  const actions = () => app.db.productAction.findMany({ where: { userId, action: "buy" }, select: { productId: true, orderItemId: true } });
  expect((await order(cookie, 1)).status).toBe(409);
  expect(await actions()).toEqual([]);
  const made = await order(cookie, 30000, {}, "bought-once");
  await order(cookie, 30000, {}, "bought-once");
  const bought = made.body.items.map(({ id, productId }: { id: string; productId: string }) => ({ productId, orderItemId: id }));
  expect(bought).toHaveLength(2);
  expect(await actions()).toEqual(expect.arrayContaining(bought));
  expect(await actions()).toHaveLength(2);
});

test("마지막 두 벌을 여러 명이 동시에 주문해도 두 명만 산다", async () => {
  const [shirt] = await app.shop("마지막가게", [{}]);
  await app.stock(shirt.id, 2);
  const people = await Promise.all(Array.from({ length: 6 }, () => join(app)));
  for (const { cookie } of people) await add(cookie, shirt.id);
  const made = await Promise.all(people.map(({ cookie }) => order(cookie, 10000)));
  expect(made.map(({ status }) => status).sort()).toEqual([201, 201, 409, 409, 409, 409]);
  expect(await left(shirt.id)).toBe(0);
  expect(await app.db.orderItem.count({ where: { productId: shirt.id } })).toBe(2);
});

test("같은 옷의 두 사이즈를 사는 주문과 한 사이즈만 사는 주문이 겹쳐도 멈추지 않는다", async () => {
  const [shirt] = await app.shop("두사이즈가게", [{}]);
  await app.stock(shirt.id, 100);
  const medium = await app.db.productVariant.findFirstOrThrow({ where: { productId: shirt.id } });
  const small = await app.db.productSize.create({ data: { productId: shirt.id, label: "S", sortOrder: 9 } });
  await app.db.productVariant.create({ data: { id: "00000000-0000-7000-8000-000000000001", productId: shirt.id, colorId: medium.colorId, sizeId: small.id, stock: 100 } });
  const people = await Promise.all(Array.from({ length: 8 }, () => join(app)));
  for (let round = 0; round < 4; round++) {
    await Promise.all(people.map(async ({ cookie }, index) => {
      if (index % 2) await app.ask("POST", "/cart/items", { cookie, body: { productId: shirt.id, size: "S", colorName: "검정", hemCutCm: 0 } });
      await add(cookie, shirt.id);
    }));
    const made = await Promise.all(people.map(({ cookie }, index) => order(cookie, index % 2 ? 20000 : 10000)));
    expect(made.map(({ status }) => status)).toEqual(people.map(() => 201));
  }
}, 20_000);

test("같은 옷들을 반대 순서로 담은 주문이 겹쳐도 멈추지 않는다", async () => {
  const made = await app.shop("순서반대가게", [{}, {}, {}]);
  for (const { id } of made) await app.stock(id, 100);
  const people = await Promise.all(Array.from({ length: 8 }, () => join(app)));
  for (const [index, { cookie }] of people.entries()) for (const { id } of index % 2 ? made : [...made].reverse()) await add(cookie, id);
  const orders = await Promise.all(people.map(({ cookie }) => order(cookie, 30000)));
  expect(orders.map(({ status }) => status)).toEqual(Array(8).fill(201));
  for (const { id } of made) expect(await left(id)).toBe(92);
});

test("거절한 주문은 아무것도 바꾸지 않고, 같은 키로 다시 보낼 수 있다", async () => {
  const [pants, few, stopped] = await app.shop("거절가게", [{ kind: "pants" }, {}, {}]);
  await app.stock(pants.id, 3);
  await app.stock(few.id, 1);
  await app.stock(stopped.id, null);
  const { cookie } = await join(app);
  // 수선 길이만 다른 두 줄을 합치면 재고보다 많다.
  await add(cookie, pants.id);
  const { items } = (await add(cookie, pants.id, 2)).body;
  for (const { id } of items) await app.ask("PATCH", `/cart/items/${id}`, { cookie, body: { quantity: 2 } });
  await add(cookie, few.id);
  const fourth = (await add(cookie, stopped.id)).body.items[3].id;
  await app.db.product.update({ where: { id: stopped.id }, data: { status: "fix" } });

  expect(await order(cookie, 66000)).toMatchObject({ status: 400, body: { details: ["repairShopId: 밑단을 줄일 수선집을 골라 주세요."] } });
  const refused = await order(cookie, 68000, { repairShopId }, "again");
  expect(refused).toMatchObject({ status: 409, body: { code: "OUT_OF_STOCK", details: { itemIds: [...items.map(({ id }: { id: string }) => id), fourth] } } });
  await app.ask("PATCH", `/cart/items/${items[0].id}`, { cookie, body: { quantity: 1 } });
  await app.ask("DELETE", `/cart/items/${fourth}`, { cookie });
  expect(await order(cookie, 47999, { repairShopId }, "again")).toMatchObject({ status: 409, body: { code: "PRICE_CHANGED" } });
  expect([await left(pants.id), await left(few.id), await cartCount(cookie)]).toEqual([3, 1, 3]);
  expect(await order(cookie, 48000, { repairShopId }, "again")).toMatchObject({ status: 201, body: { total: 48000, hems: 8000 } });
  expect([await left(pants.id), await left(few.id), await cartCount(cookie)]).toEqual([0, 0, 0]);
});

test("쿠폰은 조건이 맞을 때만, 한 번만 쓰고, 옷값보다 많이 깎지 않는다", async () => {
  const [shirt] = await app.shop("쿠폰가게", [{ price: 4000 }]);
  await app.stock(shirt.id, null);
  const { id: userId, cookie } = await join(app);
  const [big, far, hem] = [await coupon(userId, { minus: 5000 }), await coupon(userId, { minus: 1000, over: 30000 }), await coupon(userId, { minus: 3000, needsHem: true })];
  await add(cookie, shirt.id);
  const { body } = await quote(cookie, { couponId: far });
  expect(body).toMatchObject({ discount: 0, total: 4000 });
  expect(body.coupons.map(({ id, usable }: { id: string; usable: boolean }) => [id, usable])).toEqual([[big, true], [far, false], [hem, false]]);
  expect((await quote(cookie, { couponId: big })).body).toMatchObject({ discount: 4000, total: 0 });
  const first = await order(cookie, 0, { couponId: big });
  expect(first.status).toBe(201);
  // 재고를 모르는 옷은 팔려도 모르는 채로 둔다.
  expect(await left(shirt.id)).toBeNull();

  await add(cookie, shirt.id);
  expect(await order(cookie, 0, { couponId: big })).toMatchObject({ status: 409, body: { code: "PRICE_CHANGED" } });
  await cancel(cookie, first.body.id);
  expect((await quote(cookie, { couponId: big })).body.discount).toBe(4000);
  // 남의 쿠폰 번호를 보내도 깎아 주지 않는다.
  const other = await join(app);
  await add(other.cookie, shirt.id);
  expect((await quote(other.cookie, { couponId: big })).body).toMatchObject({ discount: 0, coupons: [] });
});

test("취소하면 재고가 한 번만 돌아오고, 한 곳이라도 준비를 시작했으면 취소할 수 없다", async () => {
  const [shirt] = await app.shop("취소가게", [{}]);
  const [coat] = await app.shop("취소가게둘", [{}]);
  for (const { id } of [shirt, coat]) await app.stock(id, 5);
  const { cookie } = await join(app);
  const buy = async () => {
    for (const { id } of [shirt, coat]) await add(cookie, id);
    return (await order(cookie, 20000)).body;
  };
  const first = await buy();
  const canceled = await Promise.all([1, 2].map(() => cancel(cookie, first.id)));
  for (const { status, body } of canceled) expect([status, body.canceledAt]).toEqual([200, expect.any(String)]);
  expect([await left(shirt.id), await left(coat.id)]).toEqual([5, 5]);

  const second = await buy();
  await app.db.shipment.update({ where: { id: second.shipments[1].id }, data: { status: "preparing" } });
  expect(await cancel(cookie, second.id)).toMatchObject({ status: 409, body: { code: "ALREADY_PREPARING" } });
  expect([await left(shirt.id), await left(coat.id)]).toEqual([4, 4]);
});

test("재고를 모를 때 판 옷은 판매자가 재고를 적은 뒤에 취소해도 재고가 늘지 않는다", async () => {
  const [shirt] = await app.shop("모르는재고가게", [{}]);
  await app.stock(shirt.id, null);
  const { cookie } = await join(app);
  await add(cookie, shirt.id);
  const { body } = await order(cookie, 10000);
  await app.db.productVariant.updateMany({ where: { productId: shirt.id }, data: { stock: 7 } });
  expect((await cancel(cookie, body.id)).status).toBe(200);
  expect(await left(shirt.id)).toBe(7);
});

test("내 주문만 최근 것부터 나오고, 남의 주문은 404다", async () => {
  const [shirt] = await app.shop("목록가게", [{}]);
  await app.stock(shirt.id, 10);
  const [mine, other] = [await join(app), await join(app)];
  const ids: string[] = [];
  for (let i = 0; i < 3; i++) {
    await add(mine.cookie, shirt.id);
    ids.unshift((await order(mine.cookie, 10000)).body.id);
  }
  const first = (await app.ask("GET", "/orders?limit=2", { cookie: mine.cookie })).body;
  const second = (await app.ask("GET", `/orders?limit=2&cursor=${first.nextCursor}`, { cookie: mine.cookie })).body;
  expect([...first.items, ...second.items].map(({ id }) => id)).toEqual(ids);
  expect([first.total, second.nextCursor]).toEqual([3, null]);
  expect((await app.ask("GET", "/orders", { cookie: other.cookie })).body).toEqual({ items: [], nextCursor: null, total: 0 });
  for (const id of [ids[0], "없는번호"]) {
    expect(await app.ask("GET", `/orders/${id}`, { cookie: other.cookie })).toMatchObject({ status: 404, body: { code: "ORDER_NOT_FOUND" } });
    expect((await cancel(other.cookie, id)).status).toBe(404);
  }
  expect(await left(shirt.id)).toBe(7);
});

test("로그인, 키, 받는 사람이 빠지면 주문하지 않는다", async () => {
  const { cookie } = await join(app);
  expect((await order("", 0)).status).toBe(401);
  expect((await quote("")).status).toBe(401);
  expect(await order(cookie, 0, {}, "")).toMatchObject({ status: 400, body: { details: [expect.stringContaining("Idempotency-Key")] } });
  expect(await order(cookie, 0, { receiver: { ...receiver, name: " " } })).toMatchObject({ status: 400, body: { details: ["receiver.name: 이름: 꼭 적어 주세요."] } });
});

test("수선집은 로그인하지 않아도 본다", async () => {
  expect((await app.ask("GET", "/repair-shops")).body.items).toContainEqual({ id: repairShopId, name: "고운수선", starAverage: null, reviewCount: 0, days: 1, extra: 2000 });
});
