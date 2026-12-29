// 연습 서버의 수선집 후기가 쇼핑몰 서버와 같은 규칙으로 쓰이고 세어지는지 본다
import assert from "node:assert/strict";
import test from "node:test";
import { hemArrived, repairReviewRefusal, reviewsOfShop, sampleRepairReviews, shopView } from "../src/features/care/repair-rules.ts";

const shop = { id: "a", name: "동네바늘", days: 2, extra: 0 };
const review = (orderId, stars, createdAt = "2026-12-29T00:00:00.000Z") => ({ orderId, shopId: "a", name: "준서", stars, text: "좋아요", createdAt });
const ready = { repaired: true, arrived: true, reviewed: false };
const codeOf = (change, order = ready) => repairReviewRefusal({ orderId: "o", stars: 5, text: "좋아요", ...change }, order)?.slice(0, 2);

test("받은 수선에만 한 번, 별 1~5개와 1~300자로 쓴다", () => {
  assert.equal(codeOf({}), undefined);
  assert.equal(codeOf({ stars: 1, text: ` ${"가".repeat(300)} ` }), undefined);
  for (const stars of [0, 6, 4.5, Number.NaN, "5", undefined]) assert.deepEqual(codeOf({ stars }), [400, "BAD_REQUEST"], String(stars));
  for (const text of ["", "   ", "가".repeat(301), undefined]) assert.deepEqual(codeOf({ text }), [400, "BAD_REQUEST"], String(text));
  assert.deepEqual(repairReviewRefusal({ orderId: "none", stars: 5, text: "좋아요" }, undefined).slice(0, 2), [404, "ORDER_NOT_FOUND"]);
  assert.deepEqual(codeOf({}, { ...ready, repaired: false }), [409, "NO_REPAIR"]);
  assert.deepEqual(codeOf({}, { ...ready, arrived: false }), [409, "NOT_DELIVERED"]);
  assert.deepEqual(codeOf({}, { ...ready, reviewed: true }), [409, "ALREADY_REVIEWED"]);
});

test("밑단을 줄인 옷이 든 배송이 모두 도착해야 한다", () => {
  const sent = (id, status, canceledAt = null) => ({ itemIds: [id], status, canceledAt });
  assert.ok(hemArrived([sent("hem", "delivered"), sent("other", "shipped")], ["hem"]));
  assert.ok(!hemArrived([sent("hem", "delivered"), sent("hem2", "shipped")], ["hem", "hem2"]));
  // 판매자가 취소한 배송은 오지 않으니 기다리지 않는다
  assert.ok(hemArrived([sent("hem", "delivered"), sent("hem2", "paid", "2026-12-29T00:00:00.000Z")], ["hem", "hem2"]));
  assert.ok(!hemArrived([sent("hem", "paid", "2026-12-29T00:00:00.000Z")], ["hem"]));
  assert.ok(!hemArrived([sent("other", "delivered")], []));
});

test("별점 평균과 후기 수는 후기에서 세고, 후기가 없으면 평균은 null이다", () => {
  assert.deepEqual(shopView(shop, []), { ...shop, starAverage: null, reviewCount: 0 });
  assert.deepEqual(shopView(shop, [review("1", 5), review("2", 4)]), { ...shop, starAverage: 4.5, reviewCount: 2 });
  assert.deepEqual(shopView(shop, [review("1", 5), review("2", 4), review("3", 1)]), { ...shop, starAverage: 10 / 3, reviewCount: 3 });
});

test("그 수선집의 후기만 최근 것부터 보여 주고 이름은 가린다", () => {
  const all = [review("old", 3, "2026-12-01T00:00:00.000Z"), review("new", 5), { ...review("elsewhere", 1), shopId: "b" }];
  const seen = reviewsOfShop(all, "a", "준서");
  assert.deepEqual(seen.map(({ id }) => id), ["new", "old"]);
  assert.deepEqual([seen[0].name, seen[0].mine, reviewsOfShop(all, "a", null)[0].mine], ["준**", true, false]);
});

test("예시 후기는 수선집마다 세 개이고 규칙에 맞는다", () => {
  for (const id of ["a", "b", "c"]) assert.equal(reviewsOfShop(sampleRepairReviews, id, null).length, 3, id);
  for (const one of sampleRepairReviews) assert.equal(repairReviewRefusal(one, ready), null, one.orderId);
  assert.ok(sampleRepairReviews.every(({ createdAt }) => !Number.isNaN(Date.parse(createdAt))));
});
