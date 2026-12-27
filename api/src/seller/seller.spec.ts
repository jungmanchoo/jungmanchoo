import { afterAll, beforeAll, expect, test } from "vitest";
import { join, startApp, type TestApp } from "../testing.js";

let app: TestApp;
beforeAll(async () => { app = await startApp(); });
afterAll(() => app.close());

type Person = Awaited<ReturnType<typeof join>>;
const call = ({ cookie }: Person, method: string, path: string, body?: unknown) => app.ask(method, path, { cookie, body });

async function operator() {
  const person = await join(app);
  await app.db.user.update({ where: { id: person.id }, data: { role: "operator" } });
  return person;
}
async function seller(name: string) {
  const person = await join(app);
  const { body } = await call(person, "POST", "/seller/shop", { name });
  await app.db.brand.update({ where: { id: body.id }, data: { status: "approved" } });
  return person;
}

const size = (label: string, waistFlatCm: number) => ({ size: label, estimated: ["thighFlatCm"], waistFlatCm, hipFlatCm: 51.5, thighFlatCm: 30, hemFlatCm: null, frontRiseCm: null, backRiseCm: null, inseamCm: null, lengthCm: 100 });
const pants = {
  name: "일자 면바지", kind: "pants", gender: "unisex", price: 39000, fabric: "면 100%", note: "곧게 떨어져요.\n편해요.", detail: "plain", imageUrls: [] as string[],
  colors: [{ name: "검정", hex: "#3A3A3E" }, { name: "베이지", hex: "#cdb797" }],
  sizes: [size("S", 35), size("M", 37)],
  stock: ["S", "M"].flatMap((size) => ["검정", "베이지"].map((colorName) => ({ size, colorName, left: 10 }))),
};
/** 운영자가 지금의 옷을 보고 정한다. */
async function decide(ops: Person, ids: string[], choice: { status: string; requestNote?: string }) {
  const rows = await app.db.product.findMany({ where: { id: { in: ids } } });
  return call(ops, "PATCH", "/ops/products", { items: rows.map(({ id, updatedAt }) => ({ id, updatedAt })), ...choice });
}
const upload = (person: Person, ...items: unknown[]) => call(person, "POST", "/seller/products", { items });

test("색 이름과 값이 다른 옷은 이름의 색으로 찾는다", async () => {
  const [me, ops] = [await seller("하루 색"), await operator()];
  const colors = [{ name: "그레이", hex: "#7e8260" }, { name: "모르는 색", hex: "#cdb797" }];
  const stock = pants.sizes.flatMap(({ size }) => colors.map(({ name }) => ({ size, colorName: name, left: 1 })));
  const made = await upload(me, { ...pants, colors, stock });
  const { id } = made.body.items[0];
  await decide(ops, [id], { status: "selling" });
  const found = async (color: string) => (await app.ask("GET", `/products?brand=${encodeURIComponent("하루 색")}&color=${color}`)).body.total;
  expect([await found("gray"), await found("khaki"), await found("beige")]).toEqual([1, 0, 1]);
});

test("입점을 신청하고 승인받아 올린 옷이 운영자가 확인한 뒤에 손님에게 보인다", async () => {
  const [me, ops] = [await join(app), await operator()];
  expect(await call(me, "GET", "/seller/shop")).toMatchObject({ status: 404, body: { code: "SHOP_NOT_FOUND" } });
  const applied = await call(me, "POST", "/seller/shop", { name: "  하루  바지 " });
  expect(applied).toMatchObject({ status: 201, body: { name: "하루 바지", status: "review", requestNote: null } });
  const shop = { id: applied.body.id, name: "하루 바지", status: "review" };
  expect((await call(me, "GET", "/me")).body).toMatchObject({ role: "member", shop });
  for (const [method, path] of [["GET", ""], ["POST", ""], ["PUT", `/${shop.id}`], ["PATCH", `/${shop.id}/stock`]]) {
    expect(await call(me, method, `/seller/products${path}`, method === "GET" ? undefined : {})).toMatchObject({ status: 403, body: { code: "SHOP_NOT_APPROVED" } });
  }

  expect((await call(ops, "GET", "/ops/shops?status=review&limit=50")).body.items).toContainEqual({ ...shop, requestNote: null, canReapply: false });
  expect((await call(ops, "PATCH", `/ops/shops/${shop.id}`, { status: "approved", name: shop.name })).body).toMatchObject({ status: "approved" });
  expect((await call(me, "GET", "/me")).body.shop.status).toBe("approved");

  const made = await upload(me, pants);
  expect(made).toMatchObject({ status: 201, body: { total: 1, nextCursor: null } });
  const [listing] = made.body.items;
  expect(listing).toMatchObject({ shopName: "하루 바지", status: "review", risk: null, stock: pants.stock, product: { price: 39000, salePrice: 39000, gender: "unisex", colors: [{ name: "검정", hex: "#3a3a3e" }, { name: "베이지" }] } });
  // 모르는 치수는 null이고, 추정한 치수는 추정했다고 적힌다.
  expect(listing.product.sizes[0]).toMatchObject({ size: "S", waistFlatCm: 35, inseamCm: null, thighFlatCm: 30, estimated: ["thighFlatCm"] });
  const inShop = async () => (await app.ask("GET", `/products?brand=${encodeURIComponent("하루 바지")}&color=beige`)).body.items.map(({ id }: { id: string }) => id);
  expect(await inShop()).toEqual([]);

  expect((await call(ops, "GET", "/ops/products?status=review&limit=50")).body.items.map(({ id }: { id: string }) => id)).toContain(listing.id);
  expect(await decide(ops, [listing.id], { status: "selling" })).toMatchObject({ status: 200, body: { items: [{ id: listing.id, status: "selling" }] } });
  expect(await inShop()).toEqual([listing.id]);

  // 되돌렸다가 다시 승인해도 판매를 시작한 시각은 그대로다.
  const { listedAt } = await app.db.product.findUniqueOrThrow({ where: { id: listing.id } });
  await decide(ops, [listing.id], { status: "review" });
  expect(await inShop()).toEqual([]);
  await decide(ops, [listing.id], { status: "selling" });
  expect((await app.db.product.findUniqueOrThrow({ where: { id: listing.id } })).listedAt).toEqual(listedAt);
});

test("가게 이름은 겹칠 수 없고, 고쳐 달라는 말을 받으면 다시 신청한다", async () => {
  await app.shop("Moon 옷방", []);
  const [me, other, ops] = [await join(app), await join(app), await operator()];
  expect(await call(me, "PUT", "/seller/shop", { name: "별가게" })).toMatchObject({ status: 404 });
  for (const name of ["Moon 옷방", "moon옷방"]) expect(await call(me, "POST", "/seller/shop", { name })).toMatchObject({ status: 409, body: { code: "SHOP_NAME_TAKEN" } });
  for (const name of [" ", "가".repeat(17), "\u200b"]) expect((await call(me, "POST", "/seller/shop", { name })).status).toBe(400);
  // 두 사람이 같은 이름을 동시에 보내거나, 한 사람이 두 번 눌러도 하나만 된다.
  const both = await Promise.all([me, other].map((person) => call(person, "POST", "/seller/shop", { name: "별가게" })));
  expect(both.map(({ status }) => status).sort()).toEqual([201, 409]);
  // 대소문자만 다른 이름을 동시에 보내도 하나만 된다.
  const people = await Promise.all(Array.from({ length: 6 }, () => join(app)));
  const similar = await Promise.all(people.map((person, index) => call(person, "POST", "/seller/shop", { name: index % 2 ? "Same Shop" : "sameshop" })));
  expect(similar.filter(({ status }) => status === 201)).toHaveLength(1);
  const [mine, late] = both[0].status === 201 ? [me, other] : [other, me];
  expect((await Promise.all([1, 2].map(() => call(late, "POST", "/seller/shop", { name: "달가게" })))).map(({ status }) => status).sort()).toEqual([201, 409]);
  expect(await call(mine, "POST", "/seller/shop", { name: "새 이름" })).toMatchObject({ status: 409, body: { code: "ALREADY_APPLIED" } });

  const { id } = (await call(mine, "GET", "/seller/shop")).body;
  expect((await call(ops, "PATCH", `/ops/shops/${id}`, { status: "needsInfo", name: "별가게" })).status).toBe(400);
  await call(ops, "PATCH", `/ops/shops/${id}`, { status: "needsInfo", name: "별가게", requestNote: "이름을 더 길게 적어 주세요." });
  expect((await call(mine, "GET", "/seller/shop")).body).toMatchObject({ status: "needsInfo", requestNote: "이름을 더 길게 적어 주세요.", canReapply: false });
  expect((await call(mine, "PUT", "/seller/shop", { name: "별 가게" })).body).toMatchObject({ name: "별 가게", status: "review", requestNote: null });
  await call(ops, "PATCH", `/ops/shops/${id}`, { status: "approved", name: "별 가게" });
  expect(await call(mine, "PUT", "/seller/shop", { name: "딴 이름" })).toMatchObject({ status: 409, body: { code: "ALREADY_APPROVED" } });
});

test("운영자가 이유를 적어 입점을 거절하면 판매자는 한 번만 다시 신청한다", async () => {
  const [me, ops] = [await join(app), await operator()];
  const { id } = (await call(me, "POST", "/seller/shop", { name: "거절가게" })).body;
  const decideShop = (body: object) => call(ops, "PATCH", `/ops/shops/${id}`, body);
  const refusal = { status: "refused", name: "거절가게", requestNote: "팔 수 없는 물건이에요." };

  for (const requestNote of [undefined, " "]) expect((await decideShop({ ...refusal, requestNote })).body).toMatchObject({ code: "BAD_REQUEST" });
  expect(await decideShop(refusal)).toMatchObject({ status: 200, body: { status: "refused", requestNote: refusal.requestNote, canReapply: true } });
  expect((await call(ops, "GET", "/ops/shops?status=review&limit=50")).body.items.map((shop: { id: string }) => shop.id)).not.toContain(id);
  expect(await upload(me, pants)).toMatchObject({ status: 403, body: { code: "SHOP_NOT_APPROVED" } });
  // 확인을 기다리는 가게만 거절한다.
  expect(await decideShop(refusal)).toMatchObject({ status: 409, body: { code: "SHOP_CHANGED" } });

  // 운영자가 되돌린 것은 다시 신청한 것으로 세지 않는다.
  expect((await decideShop({ status: "review" })).body).toMatchObject({ status: "review", requestNote: null, canReapply: false });
  await decideShop(refusal);
  // 단추를 두 번 눌러도 다시 신청한 것은 한 번이다.
  const again = await Promise.all([1, 2].map(() => call(me, "PUT", "/seller/shop", { name: "고친가게" })));
  for (const { body } of again) expect(body).toMatchObject({ name: "고친가게", status: "review", requestNote: null, canReapply: false });

  expect((await decideShop({ ...refusal, name: "고친가게" })).body).toMatchObject({ status: "refused", canReapply: false });
  expect(await call(me, "PUT", "/seller/shop", { name: "또고친가게" })).toMatchObject({ status: 409, body: { code: "SHOP_REFUSED" } });
  expect((await call(me, "GET", "/seller/shop")).body).toMatchObject({ name: "고친가게", status: "refused", requestNote: refusal.requestNote });
});

test("운영자가 보지 못한 가게 이름은 정하지 못한다", async () => {
  const [me, ops] = [await join(app), await operator()];
  const { id } = (await call(me, "POST", "/seller/shop", { name: "처음이름" })).body;
  const decideShop = (body: object) => call(ops, "PATCH", `/ops/shops/${id}`, { requestNote: "이유예요.", ...body });
  await call(me, "PUT", "/seller/shop", { name: "바꾼이름" });
  for (const status of ["approved", "needsInfo", "refused"]) {
    expect((await decideShop({ status })).status).toBe(400);
    expect(await decideShop({ status, name: "처음이름" })).toMatchObject({ status: 409, body: { code: "SHOP_CHANGED" } });
  }
  expect((await call(me, "GET", "/seller/shop")).body).toMatchObject({ name: "바꾼이름", status: "review", requestNote: null });
  // 승인할 때 함께 보낸 말은 남기지 않는다.
  expect((await decideShop({ status: "approved", name: "바꾼이름" })).body).toMatchObject({ status: "approved", requestNote: null });
});

test("운영자 주소는 운영자만 부르고, 주인 없는 브랜드는 나오지 않는다", async () => {
  const [me, ops] = [await seller("평범한가게"), await operator()];
  const [crawled] = await app.shop("주인없는가게", [{ status: "review", listedAt: null }]);
  for (const [method, path] of [["GET", "shops"], ["PATCH", `shops/${crawled.brandId}`], ["GET", "products"], ["PATCH", "products"]]) {
    expect(await call(me, method, `/ops/${path}`, method === "GET" ? undefined : {})).toMatchObject({ status: 403, body: { code: "FORBIDDEN" } });
    expect((await app.ask(method, `/ops/${path}`, { body: method === "GET" ? undefined : {} })).status).toBe(401);
  }
  expect((await call(ops, "GET", "/me")).body.role).toBe("operator");
  const [listing] = (await upload(me, pants)).body.items;
  expect((await call(ops, "GET", "/ops/products?limit=50")).body.items.map(({ id }: { id: string }) => id)).not.toContain(crawled.id);
  // 한 벌이라도 확인할 수 없는 옷이면 나머지도 그대로 둔다.
  expect(await decide(ops, [listing.id, crawled.id], { status: "selling" })).toMatchObject({ status: 404 });
  expect((await call(me, "GET", "/seller/products")).body.items[0].status).toBe("review");
  expect((await call(ops, "PATCH", `/ops/shops/${crawled.brandId}`, { status: "review" })).status).toBe(404);
});

test("판매자는 자기 가게의 옷만 보고 고친다", async () => {
  const [me, other] = [await seller("내가게"), await seller("옆가게")];
  const made = (await upload(me, pants, { ...pants, name: "넓은 면바지" }, { ...pants, name: "긴 치마바지" })).body.items;
  expect((await call(other, "GET", "/seller/products")).body).toEqual({ items: [], nextCursor: null, total: 0 });
  const [{ id }] = made;
  for (const wrong of [id, "없는번호"]) {
    expect(await call(other, "PUT", `/seller/products/${wrong}`, pants)).toMatchObject({ status: 404, body: { code: "PRODUCT_NOT_FOUND" } });
    expect((await call(other, "PATCH", `/seller/products/${wrong}/stock`, { size: "S", colorName: "검정", left: 1 })).status).toBe(404);
  }

  const first = (await call(me, "GET", "/seller/products?limit=2")).body;
  const second = (await call(me, "GET", `/seller/products?limit=2&cursor=${first.nextCursor}`)).body;
  expect([...first.items, ...second.items].map((item) => item.id)).toEqual(made.map((item: { id: string }) => item.id).reverse());
  expect([first.total, second.nextCursor]).toEqual([3, null]);
  expect((await call(me, "GET", `/seller/products?q=${encodeURIComponent("면바지")}&status=review`)).body.total).toBe(2);
  expect((await call(me, "GET", "/seller/products?status=selling")).body.total).toBe(0);
});

test("고친 옷은 다시 확인받고, 재고만 고치면 계속 팔린다", async () => {
  const [me, ops, buyer] = [await seller("고치는가게"), await operator(), await join(app)];
  const [{ id }] = (await upload(me, pants)).body.items;
  await decide(ops, [id], { status: "selling" });
  expect((await call(buyer, "POST", "/cart/items", { productId: id, size: "M", colorName: "검정", hemCutCm: 0 })).status).toBe(201);

  const changed = await call(me, "PATCH", `/seller/products/${id}/stock`, { size: "M", colorName: "검정", left: 3 });
  expect(changed.body).toMatchObject({ status: "selling" });
  expect(changed.body.stock).toContainEqual({ size: "M", colorName: "검정", left: 3 });
  expect((await call(me, "PATCH", `/seller/products/${id}/stock`, { size: "XL", colorName: "검정", left: 3 })).status).toBe(400);
  expect((await call(me, "PATCH", `/seller/products/${id}/stock`, { size: "M", colorName: "검정", left: -1 })).status).toBe(400);

  // 고쳐 달라고 할 때는 무엇을 고칠지 꼭 적고, 고쳐서 다시 보내면 그 말은 지워진다.
  expect((await decide(ops, [id], { status: "fix" })).status).toBe(400);
  await decide(ops, [id], { status: "fix", requestNote: "총장을 다시 재 주세요." });
  expect((await call(me, "GET", "/seller/products")).body.items[0]).toMatchObject({ status: "fix", requestNote: "총장을 다시 재 주세요." });

  // 사이즈 순서를 바꾸고 L을 더하고 베이지를 뺀다. 담아 둔 검정 M은 장바구니에 남고, 재고도 지금 값 그대로다.
  const next = { ...pants, price: 42000, colors: [pants.colors[0]], sizes: [size("L", 39), size("M", 38)], stock: ["L", "M"].map((size) => ({ size, colorName: "검정", left: 5 })) };
  expect((await call(me, "PUT", `/seller/products/${id}`, next)).body).toMatchObject({ id, status: "review", requestNote: null, stock: [next.stock[0], { size: "M", colorName: "검정", left: 3 }], product: { price: 42000, salePrice: 42000, colors: [{ name: "검정" }], sizes: [{ size: "L" }, { size: "M", waistFlatCm: 38 }] } });
  expect((await call(buyer, "GET", "/cart")).body.items).toMatchObject([{ size: "M", left: 0 }]);

  await decide(ops, [id], { status: "selling" });
  const receiver = { name: "민준", phone: "010-0000-0000", address: "가짜 주소", addressDetail: "", memo: "" };
  const bought = await app.ask("POST", "/orders", { cookie: buyer.cookie, headers: { "Idempotency-Key": "a" }, body: { couponId: null, repairShopId: null, receiver, payWay: "card", expectedTotal: 42000 } });
  expect(bought.status).toBe(201);
  const without = { ...next, sizes: [next.sizes[0]], stock: [next.stock[0]] };
  expect(await call(me, "PUT", `/seller/products/${id}`, without)).toMatchObject({ status: 409, body: { code: "ALREADY_SOLD" } });
  // 거절하면 아무것도 바뀌지 않는다.
  expect((await call(me, "GET", "/seller/products")).body.items[0]).toMatchObject({ status: "selling", stock: [{ size: "L", left: 5 }, { size: "M", left: 2 }] });
});

test("운영자가 본 뒤에 바뀐 옷은 판매를 시작하지 않는다", async () => {
  const [me, ops] = [await seller("바꾸는가게"), await operator()];
  const [seen, other] = (await upload(me, pants, { ...pants, name: "다른 바지" })).body.items;
  await call(me, "PUT", `/seller/products/${seen.id}`, { ...pants, price: 990000 });
  const items = [seen, other].map(({ id, updatedAt }) => ({ id, updatedAt }));
  expect(await call(ops, "PATCH", "/ops/products", { items, status: "selling" })).toMatchObject({ status: 409, body: { code: "LISTING_CHANGED" } });
  const now = (await call(me, "GET", "/seller/products")).body.items;
  expect(now.map(({ status }: { status: string }) => status)).toEqual(["review", "review"]);
  expect((await call(ops, "PATCH", "/ops/products", { items: now.map(({ id, updatedAt }: typeof seen) => ({ id, updatedAt })), status: "selling" })).status).toBe(200);
  // 파는 동안 재고가 바뀌어도 판매를 멈추는 것은 바로 된다.
  await call(me, "PATCH", `/seller/products/${seen.id}/stock`, { size: "M", colorName: "검정", left: 3 });
  expect((await call(ops, "PATCH", "/ops/products", { items, status: "review" })).status).toBe(200);
});

test("가게의 승인을 되돌리면 옷도 멈추고, 다시 승인하면 그대로 팔린다", async () => {
  const [me, ops, buyer] = [await seller("멈추는가게"), await operator(), await join(app)];
  const [{ id }, { id: alikeId }] = (await upload(me, pants, { ...pants, name: "넓은 면바지" })).body.items;
  await decide(ops, [id, alikeId], { status: "selling" });
  const item = { productId: id, size: "M", colorName: "검정", hemCutCm: 0 };
  await call(buyer, "POST", "/cart/items", item);
  await call(buyer, "PUT", `/me/wishes/${id}`);
  await call(buyer, "POST", `/products/${id}/views`);
  const recent = async () => {
    const { seen, alike } = (await call(buyer, "GET", "/products/recent")).body;
    const has = (list: { id: string }[], wanted: string) => list.some((product) => product.id === wanted);
    return [has(seen, id), has(alike, alikeId)];
  };
  const shop = (await call(me, "GET", "/seller/shop")).body.id;
  const seen = async () => [
    (await app.ask("GET", `/products?brand=${encodeURIComponent("멈추는가게")}`)).body.total, (await app.ask("GET", `/products/${id}`)).status,
    (await call(buyer, "GET", "/cart")).body.items[0].left, (await call(buyer, "GET", "/me/wishes")).body.total,
  ];
  expect(await seen()).toEqual([2, 200, 10, 1]);
  expect(await recent()).toEqual([true, true]);
  await call(ops, "PATCH", `/ops/shops/${shop}`, { status: "review" });
  expect(await seen()).toEqual([0, 404, 0, 0]);
  expect(await recent()).toEqual([false, false]);
  expect((await call(buyer, "POST", `/products/${id}/views`)).status).toBe(404);
  expect((await call(buyer, "POST", "/cart/items", item)).status).toBe(404);
  await call(ops, "PATCH", `/ops/shops/${shop}`, { status: "approved", name: "멈추는가게" });
  expect(await seen()).toEqual([2, 200, 10, 1]);
  expect(await recent()).toEqual([true, true]);
});

test("틀린 옷이 하나라도 있으면 모두 올리지 않는다", async () => {
  const me = await seller("틀린가게");
  const wrong: [string, object][] = [
    ["이름", { name: " " }], ["성별", { gender: null }], ["가격 0", { price: 0 }], ["소수 가격", { price: 100.5 }],
    ["색 없음", { colors: [], stock: [] }], ["같은 색", { colors: [pants.colors[0], pants.colors[0]] }], ["틀린 색", { colors: [{ name: "검정", hex: "black" }, pants.colors[1]] }],
    ["같은 사이즈", { sizes: [size("S", 35), size("S", 35)] }], ["치수 0", { sizes: [size("S", 0), size("M", 37)] }], ["치수 300", { sizes: [size("S", 300), size("M", 37)] }],
    ["치수 칸 없음", { sizes: [{ size: "S", estimated: [] }, size("M", 37)] }], ["다른 종류의 치수", { kind: "top" }],
    ["빠진 재고", { stock: pants.stock.slice(1) }], ["없는 색의 재고", { stock: [...pants.stock.slice(1), { size: "S", colorName: "빨강", left: 1 }] }],
    ["밖의 사진", { imageUrls: ["https://example.com/a.jpg"] }],
  ];
  for (const [name, change] of wrong) {
    const reply = await upload(me, pants, { ...pants, ...change });
    expect([name, reply.status, reply.body.code]).toEqual([name, 400, "BAD_REQUEST"]);
  }
  expect((await upload(me)).status).toBe(400);
  expect((await call(me, "GET", "/seller/products")).body.total).toBe(0);
  // 있던 사진은 남길 수 있고, 남의 사진은 걸 수 없다.
  const [{ id }] = (await upload(me, pants)).body.items;
  await app.db.productImage.create({ data: { productId: id, kind: "front", url: "https://example.com/mine.jpg" } });
  expect((await call(me, "PUT", `/seller/products/${id}`, { ...pants, imageUrls: ["https://example.com/mine.jpg"] })).body.product.imageUrls).toEqual(["https://example.com/mine.jpg"]);
});

test("72cm로 잘못 적은 98cm 바지를 올리기 전에 되묻는다", async () => {
  const [me, ops] = [await seller("재는가게"), await operator()];
  const long = (label: string, lengthCm: number) => ({ ...size(label, 37), lengthCm });
  const stock = ["S", "M", "L"].flatMap((size) => ["검정", "베이지"].map((colorName) => ({ size, colorName, left: 10 })));
  const wrong = { ...pants, stock, sizes: [long("S", 96), long("M", 72), long("L", 100)] };
  const check = (item: object) => call(me, "POST", "/seller/products/check", { confirmed: [], ...item });
  expect(await check(wrong)).toMatchObject({ status: 200, body: { odd: [{ size: "M", part: "lengthCm", label: "총장", cm: 72, nearSize: "S", nearCm: 96, suggestedCm: null }] } });
  expect(await upload(me, pants, wrong)).toMatchObject({ status: 409, body: { code: "ODD_MEASURES", details: ["일자 면바지: M 총장 치수가 72cm예요. S 사이즈는 96cm예요."] } });
  expect((await call(me, "GET", "/seller/products")).body.total).toBe(0);
  expect((await check({ ...wrong, sizes: [long("S", 96), long("M", 98), long("L", 100)] })).body.odd).toEqual([]);

  // 맞다고 한 칸은 다시 묻지 않고 올라가며, 운영자에게 이유가 보인다.
  const sure = { ...wrong, confirmed: ["M.lengthCm"] };
  expect((await check(sure)).body.odd).toEqual([]);
  const [listing] = (await upload(me, sure)).body.items;
  const seen = (await call(ops, "GET", "/ops/products?status=review&limit=50")).body.items.find(({ id }: { id: string }) => id === listing.id);
  expect(seen).toMatchObject({ risk: "M 총장 치수가 다른 사이즈와 크게 달라요", evidence: { left: { value: "96cm" }, right: { label: "판매자가 적은 M 총장", value: "72cm" } } });
  expect((await call(me, "PUT", `/seller/products/${listing.id}`, wrong)).status).toBe(409);
});

test("설명 초안은 판매자가 넣은 값만 쓴다", async () => {
  const me = await seller("설명가게");
  const note = async (change: object) => (await call(me, "POST", "/seller/products/check", { ...pants, ...change })).body.note;
  // 치수는 나중에 고치면 틀린 값이 남아서 적지 않고, 가격도 말하지 않는다.
  expect(await note({})).toBe("일자 면바지입니다.\n옷감은 면 100%입니다.\n색은 검정, 베이지입니다.");
  expect(await note({ name: "", sizes: [] })).toBe("바지입니다.\n옷감은 면 100%입니다.\n색은 검정, 베이지입니다.");
  expect(await note({ name: "", fabric: "" })).toBeNull();
});

test("50벌을 한 번에 올린다", async () => {
  const me = await seller("많은가게");
  expect(await upload(me, ...Array.from({ length: 50 }, (_, index) => ({ ...pants, name: `바지 ${index}` })))).toMatchObject({ status: 201, body: { total: 50 } });
  expect((await upload(me, ...Array.from({ length: 51 }, () => pants))).status).toBe(400);
});
