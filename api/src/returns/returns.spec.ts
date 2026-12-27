import { afterAll, beforeAll, expect, test } from "vitest";
import type { ShipmentStatus } from "../generated/prisma/enums.js";
import { join, startApp, type TestApp } from "../testing.js";

let app: TestApp;
beforeAll(async () => { app = await startApp(); });
afterAll(() => app?.close());

const receiver = { name: "연습", phone: "010-0000-0000", address: "연습시 연습로 1", addressDetail: "", memo: "" };
let shops = 0;
/** 옷을 사서 배송 단계를 정한 손님 */
async function buyer({ quantity = 1, status = "delivered" as ShipmentStatus, hemCutCm = 0 } = {}) {
  const [pants] = await app.shop(`반품가게${++shops}`, [{ kind: "pants" }]);
  await app.stock(pants.id, 9);
  const { id: userId, cookie } = await join(app);
  for (let count = 0; count < quantity; count++) await app.ask("POST", "/cart/items", { cookie, body: { productId: pants.id, size: "M", colorName: "검정", hemCutCm: 0 } });
  const { body } = await app.ask("POST", "/orders", { cookie, headers: { "Idempotency-Key": crypto.randomUUID() }, body: { couponId: null, repairShopId: null, receiver, payWay: "card", expectedTotal: 10000 * quantity } });
  await app.db.shipment.updateMany({ where: { orderId: body.id }, data: { status } });
  const orderItemId: string = body.items[0].id;
  await app.db.orderItem.update({ where: { id: orderItemId }, data: { hemCutCm } });
  return { userId, cookie, orderId: body.id as string, orderItemId };
}
const askReturn = (cookie: string, orderItemId: string, body: object = {}) => app.ask("POST", "/returns", { cookie, body: { orderItemId, quantity: 1, reason: "defect", misfit: null, triedFit: null, ...body } });

test("받은 옷의 반품을 까닭과 함께 신청하고 목록에서 본다", async () => {
  const { cookie, orderItemId } = await buyer();
  const made = await askReturn(cookie, orderItemId, { reason: "misfit", misfit: "허리", triedFit: "작음" });
  expect(made).toMatchObject({ status: 201, body: { item: { id: orderItemId, size: "M" }, quantity: 1, buyerName: "민준", reason: "misfit", misfit: "허리", triedFit: "작음", status: "asked", question: null, answer: null } });
  expect((await app.ask("GET", "/returns", { cookie })).body).toEqual({ items: [made.body], nextCursor: null, total: 1 });
});

test("산 수보다 많이 신청할 수 없고, 동시에 눌러도 하나만 된다", async () => {
  const { cookie, orderItemId } = await buyer({ quantity: 2 });
  expect(await askReturn(cookie, orderItemId, { quantity: 3 })).toMatchObject({ status: 409, body: { code: "ALREADY_REQUESTED" } });
  expect((await askReturn(cookie, orderItemId)).status).toBe(201);
  const rest = await Promise.all([1, 2, 3].map(() => askReturn(cookie, orderItemId)));
  expect(rest.map(({ status }) => status).sort()).toEqual([201, 409, 409]);
});

test("보내기 전이거나, 취소했거나, 수선한 옷은 반품할 수 없다", async () => {
  for (const status of ["paid", "preparing"] as const) {
    const { cookie, orderItemId } = await buyer({ status });
    expect(await askReturn(cookie, orderItemId)).toMatchObject({ status: 409, body: { code: "NOT_RETURNABLE" } });
  }
  const canceled = await buyer({ status: "paid" });
  await app.ask("POST", `/orders/${canceled.orderId}/cancel`, { cookie: canceled.cookie });
  expect(await askReturn(canceled.cookie, canceled.orderItemId)).toMatchObject({ status: 409, body: { code: "NOT_RETURNABLE", message: "취소한 주문이에요." } });
  const hemmed = await buyer({ hemCutCm: 3 });
  expect(await askReturn(hemmed.cookie, hemmed.orderItemId)).toMatchObject({ status: 409, body: { code: "NOT_RETURNABLE", message: "수선한 옷은 반품할 수 없어요." } });
  expect((await askReturn(...await buyer({ status: "shipped" }).then(({ cookie, orderItemId }) => [cookie, orderItemId] as const))).status).toBe(201);
});

test("판매자가 물어봤을 때만 답하고, 답하면 판매자가 볼 차례가 된다", async () => {
  const { cookie, orderItemId } = await buyer();
  const { id } = (await askReturn(cookie, orderItemId)).body;
  const answer = () => app.ask("PATCH", `/returns/${id}`, { cookie, body: { answer: "단추가 없어요.\n두 개예요." } });
  expect(await answer()).toMatchObject({ status: 409, body: { code: "NOT_ASKED" } });
  await app.db.returnRequest.update({ where: { id }, data: { status: "question", question: "어디가 불량인가요?" } });
  expect(await answer()).toMatchObject({ status: 200, body: { status: "asked", question: "어디가 불량인가요?", answer: "단추가 없어요.\n두 개예요." } });
});

test("신청을 취소하면 다시 신청할 수 있고, 판매자가 받기로 한 뒤에는 취소할 수 없다", async () => {
  const { cookie, orderItemId } = await buyer();
  const { id } = (await askReturn(cookie, orderItemId)).body;
  expect((await app.ask("DELETE", `/returns/${id}`, { cookie })).status).toBe(204);
  const again = (await askReturn(cookie, orderItemId)).body;
  await app.db.returnRequest.update({ where: { id: again.id }, data: { status: "accepted" } });
  expect(await app.ask("DELETE", `/returns/${again.id}`, { cookie })).toMatchObject({ status: 409, body: { code: "ALREADY_ACCEPTED" } });
});

test("남의 주문과 반품은 없는 것으로 답하고, 틀린 값과 로그인하지 않은 손님은 거절한다", async () => {
  const { cookie, orderItemId } = await buyer();
  const { id } = (await askReturn(cookie, orderItemId)).body;
  const other = (await join(app)).cookie;
  expect(await askReturn(other, orderItemId)).toMatchObject({ status: 404, body: { code: "ORDER_ITEM_NOT_FOUND" } });
  for (const [method, path] of [["DELETE", `/returns/${id}`], ["PATCH", `/returns/${id}`], ["DELETE", "/returns/abc"]]) {
    expect(await app.ask(method, path, { cookie: other, body: method === "PATCH" ? { answer: "네" } : undefined })).toMatchObject({ status: 404, body: { code: "RETURN_NOT_FOUND" } });
  }
  expect((await app.ask("GET", "/returns", { cookie: other })).body.items).toEqual([]);
  for (const body of [{ quantity: 0 }, { reason: "etc" }, { misfit: "허리" }, { reason: "misfit", triedFit: "작음" }]) expect((await askReturn(cookie, orderItemId, body)).status).toBe(400);
  expect((await app.ask("GET", "/returns")).status).toBe(401);
});
