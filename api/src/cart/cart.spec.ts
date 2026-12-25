import { afterAll, beforeAll, expect, test, vi } from "vitest";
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

test("로그인한 손님이 담을 때마다 기록이 한 줄 남고, 담지 못하거나 로그인하지 않았으면 남지 않는다", async () => {
  const [shirt, soldOut] = await app.shop("담은기록가게", [{}, {}]);
  await app.stock(shirt.id, 5);
  await app.stock(soldOut.id, 0);
  const { id: userId, cookie } = await join(app);
  await add(cookie, shirt.id);
  await add(cookie, shirt.id);
  expect((await add(cookie, soldOut.id)).status).toBe(409);
  expect((await add("", shirt.id)).status).toBe(201);
  const actions = await app.db.productAction.findMany({ where: { productId: { in: [shirt.id, soldOut.id] } } });
  expect(actions).toMatchObject(Array(2).fill({ userId, productId: shirt.id, action: "cart", orderItemId: null }));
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
  for (const change of [{ size: "XL" }, { colorName: "흰색" }, { hemCutCm: 2 }, { hemCutCm: 7 }, { hemCutCm: -1 }, { hemCutCm: 1.5 }, { productId: "x" }, { size: "\u0000" }, { colorName: "\u0000" }]) {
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
  // 체크를 풀어 둔 옷을 다시 담으면 체크가 켜진다.
  await patch(cookie, plain.id, { quantity: 2 });
  expect((await add(cookie, pants.id)).body.items[0]).toMatchObject({ quantity: 3, checked: true });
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

test("남의 장바구니는 고치거나 지울 수 없다", async () => {
  const [shirt] = await app.shop("남의가게", [{}]);
  await app.stock(shirt.id, 5);
  const [mine, other] = [await join(app), await join(app)];
  const [{ id }] = (await add(mine.cookie, shirt.id)).body.items;
  expect((await patch(other.cookie, id, { quantity: 9 })).status).toBe(404);
  expect((await app.ask("DELETE", `/cart/items/${id}`, { cookie: other.cookie })).body.total).toBe(0);
  expect((await app.ask("GET", "/cart", { cookie: mine.cookie })).body.items).toMatchObject([{ id, quantity: 1 }]);
  for (let i = 0; i < 2; i++) expect(await app.ask("DELETE", `/cart/items/${id}`, { cookie: mine.cookie })).toMatchObject({ status: 200, body: { items: [], total: 0 } });
  expect((await patch(mine.cookie, "없는번호", {})).status).toBe(404);
});

const cartOf = async (cookie: string) => (await app.ask("GET", "/cart", { cookie })).body;

test("로그인하지 않아도 담고 고치고, 보기만 하면 쿠키를 주지 않는다", async () => {
  const [pants] = await app.shop("손님가게", [{ kind: "pants" }]);
  await app.stock(pants.id, 5);
  for (const cookie of ["", "guest=made-up"]) expect(await app.ask("GET", "/cart", { cookie })).toEqual({ status: 200, body: { items: [], nextCursor: null, total: 0 }, cookie: "" });

  const first = await add("", pants.id);
  expect(first).toMatchObject({ status: 201, cookie: expect.stringMatching(/^guest=.{40,}$/) });
  const { cookie } = first;
  const second = await add(cookie, pants.id, { hemCutCm: 4 });
  // 다시 담으면 같은 쿠키를 기간만 늘려서 준다.
  expect(second.cookie).toBe(cookie);
  const [plain, cut] = second.body.items;
  expect((await patch(cookie, plain.id, { quantity: 3 })).body.items[0].quantity).toBe(3);
  expect((await app.ask("DELETE", `/cart/items/${cut.id}`, { cookie })).body.total).toBe(1);
  // 다른 손님은 볼 수도 고칠 수도 없다.
  const other = (await add("", pants.id)).cookie;
  expect(await cartOf(other)).toMatchObject({ total: 1, items: [{ quantity: 1 }] });
  expect((await patch(other, plain.id, { quantity: 9 })).status).toBe(404);
  expect((await patch("", plain.id, { quantity: 9 })).status).toBe(404);
  // 주문은 로그인해야 한다.
  expect((await app.ask("POST", "/orders/quote", { cookie, body: { couponId: null, repairShopId: null } })).status).toBe(401);
});

test("로그인하면 담아 둔 옷을 회원의 장바구니에 한 번만 합친다", async () => {
  const [shirt, coat] = await app.shop("합치기가게", [{}, {}]);
  for (const { id } of [shirt, coat]) await app.stock(id, 5);
  const person = { email: "merge@example.com", password: "correct horse", name: "민준" };
  const member = (await app.ask("POST", "/auth/signup", { body: person })).cookie;
  await add(member, shirt.id);

  const guest = (await add("", shirt.id)).cookie;
  await add(guest, shirt.id);
  await add(guest, coat.id);
  const logins = await Promise.all([1, 2].map(() => app.ask("POST", "/auth/login", { cookie: guest, body: person })));
  expect(logins.map(({ status }) => status)).toEqual([200, 200]);
  expect(logins[0].cookie).toMatch(/guest=(;|$)/);
  expect((await cartOf(member)).items).toMatchObject([{ product: { id: shirt.id }, quantity: 3 }, { product: { id: coat.id }, quantity: 1 }]);
  // 옮긴 뒤에는 옛 쿠키로 아무것도 볼 수 없다.
  expect((await cartOf(guest)).total).toBe(0);
});

test("가입해도 담아 둔 옷이 남고, 틀린 비밀번호로는 옮기지 않는다", async () => {
  const [shirt] = await app.shop("가입합치기가게", [{}]);
  await app.stock(shirt.id, 5);
  const guest = (await add("", shirt.id)).cookie;
  expect((await app.ask("POST", "/auth/login", { cookie: guest, body: { email: "merge@example.com", password: "wrong password" } })).status).toBe(401);
  expect((await cartOf(guest)).total).toBe(1);
  const joined = await app.ask("POST", "/auth/signup", { cookie: guest, body: { email: "keep@example.com", password: "correct horse", name: "하린" } });
  expect((await cartOf(joined.cookie)).items).toMatchObject([{ product: { id: shirt.id }, quantity: 1 }]);
});

test("담지 못하면 손님도 쿠키도 만들지 않는다", async () => {
  const [soldOut] = await app.shop("못담는손님가게", [{}]);
  await app.stock(soldOut.id, 0);
  const before = await app.db.guest.count();
  expect(await add("", soldOut.id)).toMatchObject({ status: 409, cookie: "" });
  expect(await add("", "00000000-0000-7000-8000-00000000ffff")).toMatchObject({ status: 404, cookie: "" });
  expect(await app.db.guest.count()).toBe(before);
});

test("담기와 로그인이 겹쳐도 오류가 없고 담은 옷을 잃지 않는다", async () => {
  const [shirt] = await app.shop("겹치는가게", [{}]);
  await app.stock(shirt.id, 5);
  const person = { email: "overlap@example.com", password: "correct horse", name: "민준" };
  const member = (await app.ask("POST", "/auth/signup", { body: person })).cookie;
  const { cookie } = await add("", shirt.id);
  const login = app.ask("POST", "/auth/login", { cookie, body: person });
  let done = false;
  void login.finally(() => { done = true; });
  // 비밀번호를 확인하는 동안과 옮기는 동안에 계속 담는다.
  const adding: ReturnType<typeof add>[] = [];
  while (!done && adding.length < 90) {
    adding.push(add(cookie, shirt.id));
    await new Promise((resolve) => setTimeout(resolve, 3));
  }
  // 로그인이 손님을 지운 뒤에 담는 것도 늘 한 번은 있게 한다.
  await login;
  adding.push(add(cookie, shirt.id));
  const added = await Promise.all(adding);
  const statuses = added.map(({ status }) => status);
  expect((await login).status).toBe(200);
  expect(new Set(statuses)).toEqual(new Set([201]));
  // 옮긴 뒤에 담긴 옷은 손님의 장바구니에 남고, 다음 로그인 때 합쳐진다. 로그인이 손님을 지운 뒤였으면 새 손님이 되어 새 쿠키를 받는다.
  const guests = [...new Set([cookie, ...added.map((each) => each.cookie)])];
  const count = async (who: string) => (await cartOf(who)).items.reduce((sum: number, { quantity }: { quantity: number }) => sum + quantity, 0);
  const counts = await Promise.all([member, ...guests].map(count));
  expect(counts.reduce((sum, each) => sum + each, 0)).toBe(statuses.length + 1);
});

test("30일이 지난 손님은 잊고, 새 손님이 담을 때 지운다", async () => {
  const [shirt] = await app.shop("기간가게", [{}]);
  await app.stock(shirt.id, 5);
  const { cookie, body } = await add("", shirt.id);
  const { guestId } = await app.db.cartItem.findUniqueOrThrow({ where: { id: body.items[0].id } });
  await app.db.guest.update({ where: { id: guestId! }, data: { expiresAt: new Date(Date.now() - 1000) } });
  expect((await cartOf(cookie)).total).toBe(0);
  const again = await add(cookie, shirt.id);
  expect(again.cookie).not.toBe(cookie);
  expect(again.body.items).toMatchObject([{ quantity: 1 }]);
  expect(await app.db.cartItem.count({ where: { id: body.items[0].id } })).toBe(0);
});

test("오래된 손님을 지우지 못해도 담은 옷을 답한다", async () => {
  const [shirt] = await app.shop("못지운가게", [{}]);
  await app.stock(shirt.id, 5);
  const broken = vi.spyOn(app.db.guest, "deleteMany").mockRejectedValue(new Error("시험으로 낸 오류"));
  const added = await add("", shirt.id);
  expect(broken).toHaveBeenCalledOnce();
  broken.mockRestore();
  expect(added).toMatchObject({ status: 201, body: { total: 1 } });
  expect((await cartOf(added.cookie)).total).toBe(1);
});
