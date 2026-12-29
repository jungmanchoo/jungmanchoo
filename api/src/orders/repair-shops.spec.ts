import { afterAll, beforeAll, expect, test } from "vitest";
import type { ShipmentStatus } from "../generated/prisma/enums.js";
import { join, startApp, type TestApp } from "../testing.js";

let app: TestApp;
beforeAll(async () => { app = await startApp(); });
afterAll(() => app?.close());

const receiver = { name: "연습", phone: "010-0000-0000", address: "연습시 연습로 1", addressDetail: "", memo: "" };
let count = 0;
const repairShop = async () => (await app.db.repairShop.create({ data: { name: `수선집${++count}`, stars: 1, days: 2, extraPrice: 0 } })).id;
const pants = async () => {
  const [{ id }] = await app.shop(`수선바지가게${++count}`, [{ name: "슬랙스", kind: "pants" }]);
  await app.stock(id, 99);
  return id;
};
/** 바지들을 주문하고 배송 단계를 정한 손님. hems는 바지마다 줄인 길이 */
async function buyer(repairShopId: string | null, status: ShipmentStatus = "delivered", hems = [4]) {
  const { cookie } = await join(app);
  for (const hemCutCm of hems) await app.ask("POST", "/cart/items", { cookie, body: { productId: await pants(), size: "M", colorName: "검정", hemCutCm } });
  const expectedTotal = 10000 * hems.length + 3000 * hems.filter((cm) => cm > 0).length;
  const { body: order } = await app.ask("POST", "/orders", { cookie, headers: { "Idempotency-Key": crypto.randomUUID() }, body: { couponId: null, repairShopId, receiver, payWay: "card", expectedTotal } });
  await app.db.shipment.updateMany({ where: { orderId: order.id }, data: { status } });
  return { cookie, orderId: order.id as string, shipmentIds: order.shipments.map(({ id }: { id: string }) => id) as string[] };
}
const write = (cookie: string, orderId: string, body: object = {}) => app.ask("POST", "/repair-reviews", { cookie, body: { orderId, stars: 4, text: "바느질이 꼼꼼해요.", ...body } });
const shopOf = async (id: string) => (await app.ask("GET", "/repair-shops")).body.items.find((shop: { id: string }) => shop.id === id);
const repairOf = async (cookie: string, orderId: string) => (await app.ask("GET", `/orders/${orderId}`, { cookie })).body.repairShop;

test("후기가 없는 수선집은 별점이 null이고, 쓰면 평균과 수가 바뀐다. 지어낸 stars는 보내지 않는다", async () => {
  const id = await repairShop();
  const { name } = await app.db.repairShop.findUniqueOrThrow({ where: { id } });
  expect(await shopOf(id)).toEqual({ id, name, starAverage: null, reviewCount: 0, days: 2, extra: 0 });
  for (const stars of [5, 4]) {
    const { cookie, orderId } = await buyer(id);
    expect((await write(cookie, orderId, { stars })).status).toBe(201);
  }
  expect(await shopOf(id)).toMatchObject({ starAverage: 4.5, reviewCount: 2 });
});

test("쓴 후기는 로그인하지 않아도 최근 것부터 나누어 보이고, 이름은 첫 글자만 남는다", async () => {
  const id = await repairShop();
  const first = await buyer(id);
  const second = await buyer(id);
  expect(await write(first.cookie, first.orderId, { text: " 빨라요.\n고마워요. " })).toMatchObject({ status: 201, body: { name: "민**", stars: 4, text: "빨라요.\n고마워요.", mine: true } });
  await write(second.cookie, second.orderId, { stars: 2, text: "실밥이 남았어요." });

  const page = await app.ask("GET", `/repair-shops/${id}/reviews?limit=1`, { cookie: first.cookie });
  expect(page.body).toMatchObject({ total: 2, items: [{ name: "민**", stars: 2, text: "실밥이 남았어요.", mine: false }] });
  const rest = await app.ask("GET", `/repair-shops/${id}/reviews?limit=1&cursor=${page.body.nextCursor}`, { cookie: first.cookie });
  expect(rest.body).toMatchObject({ nextCursor: null, total: 2, items: [{ text: "빨라요.\n고마워요.", mine: true }] });
  expect((await app.ask("GET", `/repair-shops/${id}/reviews`)).body.items.map(({ mine }: { mine: boolean }) => mine)).toEqual([false, false]);
  expect((await app.ask("GET", `/repair-shops/${await repairShop()}/reviews`)).body).toEqual({ items: [], nextCursor: null, total: 0 });
});

test("없는 수선집의 후기는 404", async () => {
  for (const id of ["a", crypto.randomUUID()]) expect(await app.ask("GET", `/repair-shops/${id}/reviews`)).toMatchObject({ status: 404, body: { code: "REPAIR_SHOP_NOT_FOUND" } });
});

test("수선한 옷을 받은 주문에 한 번만 쓴다", async () => {
  const id = await repairShop();
  const { cookie, orderId, shipmentIds } = await buyer(id, "shipped");
  expect(await repairOf(cookie, orderId)).toMatchObject({ id, canReview: false });
  expect(await write(cookie, orderId)).toMatchObject({ status: 409, body: { code: "NOT_DELIVERED" } });

  const { body } = await app.ask("POST", `/shipments/${shipmentIds[0]}/received`, { cookie });
  expect(body.repairShop).toMatchObject({ id, canReview: true });
  // 두 번 눌러도 후기는 하나다.
  const answers = await Promise.all([write(cookie, orderId), write(cookie, orderId)]);
  expect(answers.map(({ status }) => status).sort()).toEqual([201, 409]);
  expect(await write(cookie, orderId)).toMatchObject({ status: 409, body: { code: "ALREADY_REVIEWED" } });
  expect(await repairOf(cookie, orderId)).toMatchObject({ canReview: false });
  expect(await shopOf(id)).toMatchObject({ reviewCount: 1 });
});

test("배송이 여럿이면 수선한 옷이 든 배송만 본다", async () => {
  const id = await repairShop();
  const { cookie, orderId, shipmentIds: [first, second, plain] } = await buyer(id, "shipped", [4, 5, 0]);
  await app.ask("POST", `/shipments/${plain}/received`, { cookie });
  await app.ask("POST", `/shipments/${first}/received`, { cookie });
  expect(await write(cookie, orderId)).toMatchObject({ status: 409, body: { code: "NOT_DELIVERED" } });
  // 판매자가 취소한 배송은 오지 않으니 기다리지 않는다.
  await app.db.shipment.update({ where: { id: second }, data: { status: "paid", canceledAt: new Date(), cancelReason: "재고 없음" } });
  expect((await write(cookie, orderId)).status).toBe(201);
});

test("수선한 옷을 받았으면 다른 옷이 오는 중이어도 쓰고, 수선한 옷이 오지 않으면 다른 옷을 받아도 쓰지 못한다", async () => {
  const id = await repairShop();
  const got = await buyer(id, "shipped", [4, 0]);
  await app.ask("POST", `/shipments/${got.shipmentIds[0]}/received`, { cookie: got.cookie });
  expect(await repairOf(got.cookie, got.orderId)).toMatchObject({ canReview: true });
  expect((await write(got.cookie, got.orderId)).status).toBe(201);

  const refused = await buyer(id, "shipped", [4, 0]);
  await app.db.shipment.update({ where: { id: refused.shipmentIds[0] }, data: { status: "paid", canceledAt: new Date(), cancelReason: "재고 없음" } });
  await app.ask("POST", `/shipments/${refused.shipmentIds[1]}/received`, { cookie: refused.cookie });
  expect(await repairOf(refused.cookie, refused.orderId)).toMatchObject({ canReview: false });
  expect(await write(refused.cookie, refused.orderId)).toMatchObject({ status: 409, body: { code: "NOT_DELIVERED" } });
});

test("수선하지 않은 주문, 취소한 주문, 남의 주문에는 쓰지 못한다", async () => {
  const id = await repairShop();
  const plain = await buyer(null, "delivered", [0]);
  expect(await repairOf(plain.cookie, plain.orderId)).toBeNull();
  expect(await write(plain.cookie, plain.orderId)).toMatchObject({ status: 409, body: { code: "NO_REPAIR" } });

  const canceled = await buyer(id, "paid");
  expect((await app.ask("POST", `/orders/${canceled.orderId}/cancel`, { cookie: canceled.cookie })).status).toBe(200);
  expect(await write(canceled.cookie, canceled.orderId)).toMatchObject({ status: 409, body: { code: "NOT_DELIVERED" } });

  const other = await buyer(id);
  expect(await write(plain.cookie, other.orderId)).toMatchObject({ status: 404, body: { code: "ORDER_NOT_FOUND" } });
  expect((await write("", other.orderId)).status).toBe(401);
});

test("별점과 글이 잘못되면 저장하지 않는다", async () => {
  const { cookie, orderId } = await buyer(await repairShop());
  for (const wrong of [{ stars: 0 }, { stars: 6 }, { stars: 4.5 }, { stars: null }, { text: "  " }, { text: "가".repeat(301) }, { text: "가\u0000" }, { orderId: "a" }]) expect((await write(cookie, orderId, wrong)).status).toBe(400);
  expect((await write(cookie, orderId, { text: "가".repeat(300) })).status).toBe(201);
});
