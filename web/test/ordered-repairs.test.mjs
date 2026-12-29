// 주문하면서 맡긴 밑단 수선을 "수선 / 맞춤 제작"에 보여 주는 규칙을 본다
import assert from "node:assert/strict";
import test from "node:test";
import { repairsFrom } from "../src/features/care/ordered-repairs.ts";

const item = (id, hemCutCm, quantity = 1) => ({ id, name: `바지 ${id}`, hemCutCm, quantity });
const order = (items, shipments, more = {}) => ({ id: "o", items, shipments, hems: 5000, repairShop: { id: "s", name: "고운수선" }, canceledAt: null, ...more });
const time = "2026-12-29T00:00:00.000Z";

test("밑단을 줄인 옷만 주문 하나에 한 줄로 보여 준다", () => {
  const both = order([item("a", 4), item("b", 0), item("c", 3, 2)], [{ itemIds: ["a", "b", "c"], canceledAt: null }]);
  assert.deepEqual(repairsFrom([both]), [{ id: "o", title: "바지 a, 바지 c", detail: "밑단 4cm 줄이기, 밑단 3cm 줄이기 2벌", shop: "고운수선", price: 5000 }]);
});

test("수선하지 않았거나 취소한 옷은 뺀다", () => {
  assert.deepEqual(repairsFrom([order([item("a", 0)], [], { hems: 0, repairShop: null })]), []);
  assert.deepEqual(repairsFrom([order([item("a", 4)], [], { canceledAt: time })]), []);
  assert.deepEqual(repairsFrom([order([item("a", 4)], [{ itemIds: ["a"], canceledAt: time }])]), []);
});
