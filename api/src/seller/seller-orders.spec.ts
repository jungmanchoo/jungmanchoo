import { afterAll, beforeAll, expect, test } from "vitest";
import { join, startApp, type TestApp } from "../testing.js";

let app: TestApp;
beforeAll(async () => { app = await startApp(); });
afterAll(() => app?.close());

type Person = { cookie: string };
const call = ({ cookie }: Person, method: string, path: string, body?: unknown) => app.ask(method, path, { cookie, body });
const receiver = { name: "연습", phone: "010-0000-0000", address: "연습시 연습로 1", addressDetail: "", memo: "" };
const parcel = { carrier: "연습 택배", trackingNumber: "1234-5678 9012" };

let shops = 0;
/** 옷 한 벌을 파는 가게와 그 주인 */
async function seller() {
  const owner = await join(app);
  const [pants] = await app.shop(`주문가게${++shops}`, [{ kind: "pants" }]);
  await app.stock(pants.id, 9);
  await app.db.brand.update({ where: { id: pants.brandId }, data: { ownerId: owner.id } });
  return { ...owner, productId: pants.id };
}
/** 가게마다 한 벌씩 산 손님 */
async function buy(...sellers: { productId: string }[]) {
  const buyer = await join(app);
  for (const { productId } of sellers) await call(buyer, "POST", "/cart/items", { productId, size: "M", colorName: "검정", hemCutCm: 0 });
  const { status, body: order } = await app.ask("POST", "/orders", { cookie: buyer.cookie, headers: { "Idempotency-Key": crypto.randomUUID() }, body: { couponId: null, repairShopId: null, receiver, payWay: "card", expectedTotal: 10000 * sellers.length } });
  expect(status).toBe(201);
  return { buyer, order };
}
const list = async (person: Person, tab: string) => (await call(person, "GET", `/seller/shipments?tab=${tab}`)).body;

test("준비하고 보내면 손님의 주문도 바뀌고, 같은 주문의 다른 가게 옷은 보이지 않는다", async () => {
  const [me, other] = [await seller(), await seller()];
  const { buyer, order } = await buy(me, other);
  const { items: [mine], total } = await list(me, "new");
  expect(total).toBe(1);
  expect(mine).toMatchObject({ orderId: order.id, orderNumber: order.orderNumber, buyerName: "민준", receiver, status: "paid", canceledAt: null, repairShop: null, items: [{ productId: me.productId }] });
  expect(mine.items).toHaveLength(1);

  // 운영자가 가게를 멈춰도 이미 받은 주문은 보낼 수 있다.
  await app.db.brand.updateMany({ where: { ownerId: me.id }, data: { status: "review" } });

  const step = (name: string, body?: object) => call(me, "POST", `/seller/shipments/${mine.id}/${name}`, body);
  expect(await step("send", parcel)).toMatchObject({ status: 409, body: { code: "NOT_PREPARING" } });
  expect(await step("prepare")).toMatchObject({ status: 200, body: { status: "preparing" } });
  expect((await step("prepare")).body.status).toBe("preparing");
  expect(await call(buyer, "POST", `/orders/${order.id}/cancel`)).toMatchObject({ status: 409, body: { code: "ALREADY_PREPARING" } });
  for (const wrong of [{}, { ...parcel, carrier: " " }, { ...parcel, trackingNumber: "12" }]) expect((await step("send", wrong)).status).toBe(400);
  expect(await step("send", parcel)).toMatchObject({ status: 200, body: { status: "shipped", carrier: "연습 택배", trackingNumber: "123456789012" } });
  expect((await step("send", { ...parcel, trackingNumber: "999999999999" })).body).toMatchObject({ status: "shipped", trackingNumber: "999999999999" });
  expect((await step("prepare")).body.status).toBe("shipped");

  expect([(await list(me, "new")).total, (await list(me, "sent")).total, (await list(other, "new")).total]).toEqual([0, 1, 1]);
  const { shipments } = (await call(buyer, "GET", `/orders/${order.id}`)).body;
  expect(shipments.map(({ status }: { status: string }) => status).sort()).toEqual(["paid", "shipped"]);
});

test("취소한 주문은 보낼 수 없고, 취소와 준비를 동시에 눌러도 하나만 된다", async () => {
  const me = await seller();
  const { buyer, order } = await buy(me);
  await call(buyer, "POST", `/orders/${order.id}/cancel`);
  const { items: [canceled] } = await list(me, "canceled");
  expect(canceled).toMatchObject({ canceledAt: expect.any(String), cancelReason: null, receiver: null });
  for (const step of ["prepare", "send"]) expect(await call(me, "POST", `/seller/shipments/${canceled.id}/${step}`, parcel)).toMatchObject({ status: 409, body: { code: "ORDER_CANCELED" } });

  for (let round = 0; round < 5; round++) {
    const { buyer, order } = await buy(me);
    const { id } = order.shipments[0];
    const both = await Promise.all([call(buyer, "POST", `/orders/${order.id}/cancel`), call(me, "POST", `/seller/shipments/${id}/prepare`)]);
    expect(both.map(({ status }) => status).sort()).toEqual([200, 409]);
  }
}, 20_000);

test("보내지 못하는 옷만 까닭을 적어 취소하고, 다른 가게 옷은 남는다", async () => {
  const [me, other] = [await seller(), await seller()];
  const { buyer, order } = await buy(me, other);
  const [mine, theirs] = await Promise.all([me, other].map(async (each) => (await list(each, "new")).items[0]));
  const cancel = (who: Person, id: string, body: object = { reason: "창고에 옷이 없어요." }) => call(who, "POST", `/seller/shipments/${id}/cancel`, body);
  const left = async (productId: string) => (await app.db.productVariant.findFirstOrThrow({ where: { productId, orderItems: { some: {} } } })).stock;
  const sold = async (productId: string) => (await app.ask("GET", `/products/${productId}`)).body.product.soldCount;

  for (const wrong of [{}, { reason: " " }]) expect((await cancel(me, mine.id, wrong)).status).toBe(400);
  expect((await cancel(other, mine.id)).status).toBe(404);
  await call(me, "POST", `/seller/shipments/${mine.id}/prepare`);
  expect(await cancel(me, mine.id)).toMatchObject({ status: 200, body: { cancelReason: "창고에 옷이 없어요.", canceledAt: expect.any(String), receiver: null } });
  for (const step of ["prepare", "send", "cancel"]) expect(await call(me, "POST", `/seller/shipments/${mine.id}/${step}`, { ...parcel, reason: "다시" })).toMatchObject({ status: 409, body: { code: "ORDER_CANCELED" } });
  expect([(await list(me, "new")).total, (await list(me, "canceled")).total, (await list(other, "new")).total]).toEqual([0, 1, 1]);

  const read = async () => (await call(buyer, "GET", `/orders/${order.id}`)).body;
  const { canceledAt, shipments } = await read();
  expect(canceledAt).toBeNull();
  expect(shipments.find(({ id }: { id: string }) => id === mine.id)).toMatchObject({ cancelReason: "창고에 옷이 없어요." });
  expect((await call(buyer, "POST", "/returns", { orderItemId: mine.items[0].id, quantity: 1, reason: "wrong", misfit: null, triedFit: null })).body.code).toBe("NOT_RETURNABLE");
  expect([await sold(me.productId), await sold(other.productId)]).toEqual([0, 1]);

  // 손님이 남은 옷까지 취소하면 그 옷의 재고만 돌아온다.
  expect((await call(buyer, "POST", `/orders/${order.id}/cancel`)).status).toBe(200);
  expect((await read()).canceledAt).not.toBeNull();
  expect([await left(me.productId), await left(other.productId)]).toEqual([8, 9]);
  expect((await cancel(other, theirs.id)).body.code).toBe("ORDER_CANCELED");
});

test("보낸 주문은 취소할 수 없고, 모든 가게가 동시에 취소하면 주문도 취소된다", async () => {
  const [me, other] = [await seller(), await seller()];
  for (let round = 0; round < 4; round++) {
    const { buyer, order } = await buy(me, other);
    const ids = await Promise.all([me, other].map(async (each) => [each, (await list(each, "new")).items[0].id] as const));
    const both = await Promise.all(ids.map(([each, id]) => call(each, "POST", `/seller/shipments/${id}/cancel`, { reason: "옷이 없어요." })));
    expect(both.map(({ status }) => status)).toEqual([200, 200]);
    expect((await call(buyer, "GET", `/orders/${order.id}`)).body.canceledAt).not.toBeNull();
  }
  // 손님과 판매자가 동시에 취소해도 한쪽만 되고 재고가 두 번 늘지 않는다.
  for (let round = 0; round < 4; round++) {
    const { buyer, order } = await buy(me);
    const [byBuyer, bySeller] = await Promise.all([call(buyer, "POST", `/orders/${order.id}/cancel`), call(me, "POST", `/seller/shipments/${order.shipments[0].id}/cancel`, { reason: "옷이 없어요." })]);
    expect(byBuyer.status).toBe(200);
    expect([200, 409]).toContain(bySeller.status);
    expect(byBuyer.body.canceledAt).not.toBeNull();
  }
  const { order } = await buy(me);
  await app.db.shipment.update({ where: { id: order.shipments[0].id }, data: { status: "shipped" } });
  expect(await call(me, "POST", `/seller/shipments/${order.shipments[0].id}/cancel`, { reason: "늦었어요." })).toMatchObject({ status: 409, body: { code: "ALREADY_SENT" } });
}, 20_000);

test("반품을 묻고, 받고, 되돌린다. 받은 반품만 행동 기록에 남는다", async () => {
  const me = await seller();
  const { buyer, order } = await buy(me);
  const { id: shipmentId } = order.shipments[0];
  await call(me, "POST", `/seller/shipments/${shipmentId}/prepare`);
  await call(me, "POST", `/seller/shipments/${shipmentId}/send`, parcel);
  const { id } = (await call(buyer, "POST", "/returns", { orderItemId: order.items[0].id, quantity: 1, reason: "defect", misfit: null, triedFit: null })).body;
  expect((await call(me, "GET", "/seller/returns")).body).toMatchObject({ total: 1, items: [{ id, buyerName: "민준", reason: "defect", status: "asked" }] });

  const decide = (body: object) => call(me, "PATCH", `/seller/returns/${id}`, body);
  const actions = () => app.db.productAction.count({ where: { orderItemId: order.items[0].id, action: "return" } });
  for (const wrong of [{ status: "question" }, { status: "question", question: " " }, { status: "no" }]) expect((await decide(wrong)).status).toBe(400);
  expect((await decide({ status: "question", question: "어디가 불량인가요?" })).body).toMatchObject({ status: "question", question: "어디가 불량인가요?" });
  await call(buyer, "PATCH", `/returns/${id}`, { answer: "단추가 없어요." });
  expect((await call(me, "GET", "/seller/returns")).body.items[0]).toMatchObject({ status: "asked", answer: "단추가 없어요." });
  for (let twice = 0; twice < 2; twice++) expect((await decide({ status: "accepted" })).body.status).toBe("accepted");
  expect(await actions()).toBe(1);
  expect((await call(buyer, "DELETE", `/returns/${id}`)).status).toBe(409);
  expect((await decide({ status: "asked" })).body).toMatchObject({ status: "asked", answer: "단추가 없어요." });
  expect(await actions()).toBe(0);
  expect((await decide({ status: "question", question: "사진이 있나요?" })).body.answer).toBeNull();
});

test("이유를 적어 거절하면 손님이 운영자에게 부탁하고, 운영자가 정하면 끝난다", async () => {
  const [me, ops] = [await seller(), await join(app)];
  await app.db.user.update({ where: { id: ops.id }, data: { role: "operator" } });
  const refused = async () => {
    const { buyer, order } = await buy(me);
    await app.db.shipment.update({ where: { id: order.shipments[0].id }, data: { status: "shipped" } });
    const orderItemId: string = order.items[0].id;
    const { id } = (await call(buyer, "POST", "/returns", { orderItemId, quantity: 1, reason: "changed", misfit: null, triedFit: null })).body;
    const dispute = () => call(buyer, "POST", `/returns/${id}/dispute`, { dispute: "입지 않았어요." });
    expect(await dispute()).toMatchObject({ status: 409, body: { code: "NOT_REFUSED" } });
    expect((await call(me, "PATCH", `/seller/returns/${id}`, { status: "refused" })).status).toBe(400);
    expect((await call(me, "PATCH", `/seller/returns/${id}`, { status: "refused", refusal: "입은 흔적이 있어요." })).body).toMatchObject({ status: "refused", refusal: "입은 흔적이 있어요." });
    return { id, buyer, orderItemId, dispute, decide: (status: string) => call(me, "PATCH", `/seller/returns/${id}`, { status }), settle: (status: string) => call(ops, "PATCH", `/ops/returns/${id}`, { status }) };
  };

  // 거절은 되돌릴 수 있고, 거절당한 신청을 지우고 다시 신청할 수는 없다.
  const first = await refused();
  expect(await call(first.buyer, "DELETE", `/returns/${first.id}`)).toMatchObject({ status: 409, body: { code: "ALREADY_REFUSED" } });
  expect(await first.settle("accepted")).toMatchObject({ status: 409, body: { code: "NOT_DISPUTED" } });
  expect((await first.decide("asked")).body).toMatchObject({ status: "asked", refusal: null });

  for (const status of ["accepted", "refused"]) {
    const { id, orderItemId, dispute, decide, settle } = await refused();
    expect((await dispute()).body).toMatchObject({ status: "disputed", dispute: "입지 않았어요.", settledAt: null });
    expect(await decide("accepted")).toMatchObject({ status: 409, body: { code: "WITH_OPERATOR" } });
    expect((await call(ops, "GET", "/ops/returns")).body.items.map((item: { id: string }) => item.id)).toContain(id);
    expect((await settle(status)).body).toMatchObject({ status, refusal: "입은 흔적이 있어요.", settledAt: expect.any(String) });
    expect((await call(ops, "GET", "/ops/returns")).body.items.map((item: { id: string }) => item.id)).not.toContain(id);
    expect([(await dispute()).status, (await decide("asked")).status, (await settle("accepted")).status]).toEqual([409, 409, 409]);
    expect(await app.db.productAction.count({ where: { orderItemId, action: "return" } })).toBe(status === "accepted" ? 1 : 0);
  }
  expect(await call(me, "GET", "/ops/returns")).toMatchObject({ status: 403, body: { code: "FORBIDDEN" } });
});

test("남의 가게 주문과 반품은 없는 것으로 답하고, 가게가 없으면 부르지 못한다", async () => {
  const [me, other] = [await seller(), await seller()];
  const { buyer, order } = await buy(me);
  const { id: shipmentId } = order.shipments[0];
  await app.db.shipment.update({ where: { id: shipmentId }, data: { status: "shipped" } });
  const { id } = (await call(buyer, "POST", "/returns", { orderItemId: order.items[0].id, quantity: 1, reason: "wrong", misfit: null, triedFit: null })).body;
  for (const each of [shipmentId, "abc"]) expect(await call(other, "POST", `/seller/shipments/${each}/prepare`)).toMatchObject({ status: 404, body: { code: "SHIPMENT_NOT_FOUND" } });
  for (const each of [id, "abc"]) expect(await call(other, "PATCH", `/seller/returns/${each}`, { status: "accepted" })).toMatchObject({ status: 404, body: { code: "RETURN_NOT_FOUND" } });
  expect((await call(other, "GET", "/seller/returns")).body.items).toEqual([]);
  for (const path of ["/seller/shipments", "/seller/returns"]) {
    expect(await call(buyer, "GET", path)).toMatchObject({ status: 404, body: { code: "SHOP_NOT_FOUND" } });
    expect((await app.ask("GET", path)).status).toBe(401);
  }
});
