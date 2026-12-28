// 산 옷 가운데 옷장에 넣을 옷을 고르는 규칙을 본다
import assert from "node:assert/strict";
import test from "node:test";
import { boughtFrom } from "../src/features/closet/bought.ts";

const item = (id, quantity = 1) => ({ id, productId: `p-${id}`, size: "M", color: { name: "블랙", hex: "#000000" }, hemCutCm: 0, quantity });
const shipment = (itemIds, canceledAt = null) => ({ itemIds, status: "paid", canceledAt });
const order = (items, shipments, canceledAt = null) => ({ items, shipments, canceledAt });
const back = (id, quantity, status) => ({ item: { id }, quantity, status });
const ids = (orders, returns = []) => boughtFrom(orders, returns).map(({ productId }) => productId);
const time = "2026-12-28T00:00:00.000Z";

test("주문한 옷은 받기 전에도 넣고, 고른 사이즈와 색과 밑단을 그대로 둔다", () => {
  assert.deepEqual(boughtFrom([order([{ ...item("a"), hemCutCm: 3 }], [shipment(["a"])])], []), [{ productId: "p-a", size: "M", colorName: "블랙", hemCutCm: 3, fromOrder: true }]);
});

test("취소한 옷은 뺀다", () => {
  assert.deepEqual(ids([order([item("a")], [shipment(["a"])], time)]), []);
  // 한 가게만 취소하면 다른 가게의 옷은 남는다.
  assert.deepEqual(ids([order([item("a"), item("b")], [shipment(["a"], time), shipment(["b"])])]), ["p-b"]);
});

test("모두 반품한 옷만 뺀다", () => {
  const orders = [order([item("a", 2)], [shipment(["a"])])];
  for (const status of ["asked", "question", "refused", "disputed"]) assert.deepEqual(ids(orders, [back("a", 2, status)]), ["p-a"], status);
  assert.deepEqual(ids(orders, [back("a", 1, "accepted")]), ["p-a"]);
  assert.deepEqual(ids(orders, [back("a", 1, "accepted"), back("a", 1, "accepted")]), []);
});
