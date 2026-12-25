import { afterAll, beforeAll, expect, test } from "vitest";
import { join, startApp, type TestApp } from "../testing.js";

let app: TestApp;
beforeAll(async () => {
  app = await startApp();
});
afterAll(() => app?.close());

const add = (cookie: string, productId: string, change: object = {}) => app.ask("POST", "/cart/items", { cookie, body: { productId, size: "M", colorName: "검정", hemCutCm: 0, ...change } });
const patch = (cookie: string, id: string, body: object) => app.ask("PATCH", `/cart/items/${id}`, { cookie, body });

test("같은 옷을 또 담으면 수량이 늘고, 수선 길이가 다르면 줄이 따로 생긴다", async () => {
  const [pants] = await app.shop("담기가게", [{ kind: "pants", price: 39000 }]);
  await app.stock(pants.id, 5);
  const { cookie } = await join(app);
  const first = await add(cookie, pants.id);
  expect(first).toMatchObject({ status: 201, body: { nextCursor: null, total: 1 } });
  expect(first.body.items).toEqual([{ id: expect.any(String), product: expect.objectContaining({ id: pants.id, salePrice: 39000 }), size: "M", colorName: "검정", hemCutCm: 0, quantity: 1, checked: true, left: 5 }]);
  // 동시에 눌러도 하나도 잃지 않는다.
  await Promise.all([1, 2, 3].map(() => add(cookie, pants.id)));
  await add(cookie, pants.id, { hemCutCm: 4 });
  const { items } = (await app.ask("GET", "/cart", { cookie })).body;
  expect(items.map(({ hemCutCm, quantity }: { hemCutCm: number; quantity: number }) => [hemCutCm, quantity])).toEqual([[0, 4], [4, 1]]);
});

test("담을 수 없는 옷은 까닭을 답하고 장바구니를 그대로 둔다", async () => {
  const [shirt, soldOut, unknown, review] = await app.shop("못담는가게", [{}, {}, {}, { status: "review", listedAt: null }]);
  await app.stock(shirt.id, 5);
  await app.stock(soldOut.id, 0);
  await app.stock(unknown.id, null);
  await app.stock(review.id, 5);
  const { cookie } = await join(app);
  expect(await add(cookie, soldOut.id)).toMatchObject({ status: 409, body: { code: "OUT_OF_STOCK" } });
  expect(await add(cookie, review.id)).toMatchObject({ status: 404, body: { code: "PRODUCT_NOT_FOUND" } });
  for (const change of [{ size: "XL" }, { colorName: "흰색" }, { hemCutCm: 2 }, { hemCutCm: 7 }, { hemCutCm: -1 }, { hemCutCm: 1.5 }, { productId: "x" }]) {
    expect(await add(cookie, shirt.id, change)).toMatchObject({ status: 400, body: { code: "BAD_REQUEST" } });
  }
  expect((await app.ask("GET", "/cart", { cookie })).body.total).toBe(0);
  // 재고를 모르는 옷은 품절이 아니다.
  expect((await add(cookie, unknown.id)).body.items[0].left).toBeNull();
});

test("고친 칸만 바뀌고, 수선 길이가 같아진 두 줄은 하나로 합친다", async () => {
  const [pants] = await app.shop("고치기가게", [{ kind: "pants" }]);
  await app.stock(pants.id, 5);
  const { cookie } = await join(app);
  await add(cookie, pants.id);
  const [plain, cut] = (await add(cookie, pants.id, { hemCutCm: 4 })).body.items;
  expect((await patch(cookie, plain.id, { quantity: 3 })).body.items[0]).toMatchObject({ quantity: 3, checked: true, hemCutCm: 0 });
  expect((await patch(cookie, plain.id, { checked: false })).body.items[0]).toMatchObject({ quantity: 3, checked: false });
  expect((await patch(cookie, cut.id, { hemCutCm: 0 })).body.items).toMatchObject([{ id: cut.id, hemCutCm: 0, quantity: 4 }]);
  for (const body of [{ quantity: 0 }, { quantity: 100 }, { quantity: 1.5 }, { checked: "yes" }]) expect((await patch(cookie, cut.id, body)).status).toBe(400);
});

test("담아 둔 뒤 그만 팔면 남은 수가 0이 된다", async () => {
  const [shirt] = await app.shop("그만파는가게", [{}]);
  await app.stock(shirt.id, 5);
  const { cookie } = await join(app);
  await add(cookie, shirt.id);
  await app.db.product.update({ where: { id: shirt.id }, data: { status: "fix" } });
  expect((await app.ask("GET", "/cart", { cookie })).body.items[0].left).toBe(0);
});

test("남의 장바구니는 고치거나 지울 수 없고, 로그인하지 않으면 401이다", async () => {
  const [shirt] = await app.shop("남의가게", [{}]);
  await app.stock(shirt.id, 5);
  const [mine, other] = [await join(app), await join(app)];
  const [{ id }] = (await add(mine.cookie, shirt.id)).body.items;
  expect((await patch(other.cookie, id, { quantity: 9 })).status).toBe(404);
  expect((await app.ask("DELETE", `/cart/items/${id}`, { cookie: other.cookie })).body.total).toBe(0);
  expect((await app.ask("GET", "/cart", { cookie: mine.cookie })).body.items).toMatchObject([{ id, quantity: 1 }]);
  for (let i = 0; i < 2; i++) expect(await app.ask("DELETE", `/cart/items/${id}`, { cookie: mine.cookie })).toMatchObject({ status: 200, body: { items: [], total: 0 } });
  expect((await patch(mine.cookie, "없는번호", {})).status).toBe(404);
  expect((await app.ask("GET", "/cart")).status).toBe(401);
});
