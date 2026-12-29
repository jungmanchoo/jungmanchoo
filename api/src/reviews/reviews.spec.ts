import { afterAll, beforeAll, expect, test } from "vitest";
import type { ShipmentStatus } from "../generated/prisma/enums.js";
import { join, startApp, type TestApp } from "../testing.js";

let app: TestApp;
beforeAll(async () => { app = await startApp(); });
afterAll(() => app?.close());

const receiver = { name: "연습", phone: "010-0000-0000", address: "연습시 연습로 1", addressDetail: "", memo: "" };
let shops = 0;
const shirt = async () => {
  const [product] = await app.shop(`후기가게${++shops}`, [{ name: "셔츠" }]);
  await app.stock(product.id, 9);
  return product.id;
};
/** 옷을 사서 배송 단계를 정한 손님 */
async function buyer(productId: string, status: ShipmentStatus = "delivered") {
  const { id: userId, cookie } = await join(app);
  await app.ask("POST", "/cart/items", { cookie, body: { productId, size: "M", colorName: "검정", hemCutCm: 0 } });
  const { body: order } = await app.ask("POST", "/orders", { cookie, headers: { "Idempotency-Key": crypto.randomUUID() }, body: { couponId: null, repairShopId: null, receiver, payWay: "card", expectedTotal: 10000 } });
  await app.db.shipment.updateMany({ where: { orderId: order.id }, data: { status } });
  return { userId, cookie, shipmentId: order.shipments[0].id as string, orderItemId: order.items[0].id as string };
}
const write = (cookie: string, orderItemId: string, body: object = {}) => app.ask("POST", "/reviews", { cookie, body: { orderItemId, stars: 4, fit: "right", text: "잘 맞아요.", showHeight: false, ...body } });
const receive = (cookie: string, id: string) => app.ask("POST", `/shipments/${id}/received`, { cookie });

test("잘 받았다고 누르면 도착한 배송이 되고, 두 번 눌러도 같다", async () => {
  const { cookie, shipmentId } = await buyer(await shirt(), "shipped");
  for (let count = 0; count < 2; count++) expect(await receive(cookie, shipmentId)).toMatchObject({ status: 200, body: { shipments: [{ id: shipmentId, status: "delivered" }] } });
});

test("보내기 전이거나 남의 배송이면 받았다고 할 수 없다", async () => {
  const productId = await shirt();
  for (const status of ["paid", "preparing"] as const) {
    const { cookie, shipmentId } = await buyer(productId, status);
    expect(await receive(cookie, shipmentId)).toMatchObject({ status: 409, body: { code: "NOT_SHIPPED" } });
  }
  const { shipmentId } = await buyer(productId, "shipped");
  const other = await join(app);
  for (const id of [shipmentId, "1"]) expect(await receive(other.cookie, id)).toMatchObject({ status: 404, body: { code: "SHIPMENT_NOT_FOUND" } });
  expect((await receive("", shipmentId)).status).toBe(401);
  expect((await app.db.shipment.findUniqueOrThrow({ where: { id: shipmentId } })).status).toBe("shipped");
});

test("받은 옷에 후기를 쓰면 상품, 별점, 주문, 내 후기에 보인다", async () => {
  const productId = await shirt();
  const { cookie, orderItemId } = await buyer(productId);
  const made = await write(cookie, orderItemId, { stars: 4, fit: "large", text: " 조금 커요.\n그래도 예뻐요. " });
  expect(made).toMatchObject({ status: 201, body: { product: { id: productId, name: "셔츠" }, name: "민**", heightCm: null, size: "M", stars: 4, fit: "large", text: "조금 커요.\n그래도 예뻐요.", answer: null, mine: true } });
  expect((await app.ask("GET", "/me/reviews", { cookie })).body).toEqual({ items: [made.body], nextCursor: null, total: 1 });
  // 로그인하지 않은 손님에게도 보인다.
  expect((await app.ask("GET", `/products/${productId}/reviews`)).body).toEqual({ items: [{ ...made.body, mine: false }], nextCursor: null, total: 1 });
  expect((await app.ask("GET", `/products/${productId}`)).body.product).toMatchObject({ reviewCount: 1, starAverage: 4 });
  expect((await app.ask("GET", "/orders", { cookie })).body.items[0].items[0].reviewed).toBe(true);
});

test("키는 보여 주겠다고 한 손님의 것만 남긴다", async () => {
  const productId = await shirt();
  const { userId, cookie, orderItemId } = await buyer(productId);
  await app.db.bodyProfile.create({ data: { userId, sex: "male", heightCm: 175, weightKg: 70, age: 27, preference: "relaxed" } });
  const hidden = await write(cookie, orderItemId);
  expect(hidden.body.heightCm).toBeNull();
  await app.ask("DELETE", `/reviews/${hidden.body.id}`, { cookie });
  expect((await write(cookie, orderItemId, { showHeight: true })).body.heightCm).toBe(175);
  const noBody = await buyer(productId);
  expect((await write(noBody.cookie, noBody.orderItemId, { showHeight: true })).body.heightCm).toBeNull();
});

test("받기 전이거나 남의 옷이면 쓸 수 없고, 동시에 눌러도 한 번만 써진다", async () => {
  const productId = await shirt();
  const sent = await buyer(productId, "shipped");
  expect(await write(sent.cookie, sent.orderItemId)).toMatchObject({ status: 409, body: { code: "NOT_DELIVERED" } });
  const { cookie, orderItemId } = await buyer(productId);
  expect(await write(sent.cookie, orderItemId)).toMatchObject({ status: 404, body: { code: "ORDER_ITEM_NOT_FOUND" } });
  expect((await write("", orderItemId)).status).toBe(401);
  const all = await Promise.all([1, 2, 3].map(() => write(cookie, orderItemId)));
  expect(all.map(({ status }) => status).sort()).toEqual([201, 409, 409]);
  expect(await write(cookie, orderItemId)).toMatchObject({ status: 409, body: { code: "ALREADY_REVIEWED" } });
});

test("이름의 길이는 드러나지 않고, 이모지로 시작해도 깨지지 않는다", async () => {
  const { userId, cookie, orderItemId } = await buyer(await shirt());
  await app.db.user.update({ where: { id: userId }, data: { name: "😺고양이를좋아하는사람" } });
  expect((await write(cookie, orderItemId)).body.name).toBe("😺**");
});

test("판매자는 자기 가게의 옷에 후기를 쓸 수 없다", async () => {
  const productId = await shirt();
  const { userId, cookie, orderItemId } = await buyer(productId);
  const { brandId } = await app.db.product.findUniqueOrThrow({ where: { id: productId } });
  await app.db.brand.update({ where: { id: brandId }, data: { ownerId: userId } });
  expect(await write(cookie, orderItemId)).toMatchObject({ status: 409, body: { code: "OWN_PRODUCT" } });
  // 다른 가게의 옷에는 쓸 수 있다.
  const other = await buyer(await shirt());
  await app.db.order.updateMany({ where: { userId: other.userId }, data: { userId } });
  expect((await write(cookie, other.orderItemId)).status).toBe(201);
});

test("틀린 값은 받지 않는다", async () => {
  const { cookie, orderItemId } = await buyer(await shirt());
  for (const wrong of [{ stars: 0 }, { stars: 6 }, { stars: 4.5 }, { fit: "맞아요" }, { text: "  " }, { text: "가".repeat(301) }, { showHeight: undefined }]) {
    expect(await write(cookie, orderItemId, wrong), JSON.stringify(wrong)).toMatchObject({ status: 400, body: { code: "BAD_REQUEST" } });
  }
});

test("내 후기만 지우고, 지우면 다시 쓸 수 있다", async () => {
  const productId = await shirt();
  const { cookie, orderItemId } = await buyer(productId);
  const { id } = (await write(cookie, orderItemId)).body;
  const other = await join(app);
  expect(await app.ask("DELETE", `/reviews/${id}`, { cookie: other.cookie })).toMatchObject({ status: 404, body: { code: "REVIEW_NOT_FOUND" } });
  expect((await app.ask("DELETE", `/reviews/${id}`, { cookie })).status).toBe(204);
  expect((await app.ask("GET", `/products/${productId}/reviews`)).body.total).toBe(0);
  expect((await write(cookie, orderItemId)).status).toBe(201);
});

test("최근 후기부터 나누어 주고, 없는 상품이면 404다", async () => {
  const productId = await shirt();
  const ids: string[] = [];
  for (let count = 0; count < 3; count++) {
    const { cookie, orderItemId } = await buyer(productId);
    ids.unshift((await write(cookie, orderItemId)).body.id);
  }
  const first = (await app.ask("GET", `/products/${productId}/reviews?limit=2`)).body;
  const second = (await app.ask("GET", `/products/${productId}/reviews?limit=2&cursor=${first.nextCursor}`)).body;
  expect([...first.items, ...second.items].map(({ id }) => id)).toEqual(ids);
  expect([first.total, second.total, second.nextCursor]).toEqual([3, 3, null]);
  expect(await app.ask("GET", `/products/${crypto.randomUUID()}/reviews`)).toMatchObject({ status: 404, body: { code: "PRODUCT_NOT_FOUND" } });
});
