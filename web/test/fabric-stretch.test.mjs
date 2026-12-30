// 직접 잰 옷 5벌이 잰 값대로 나오는지, 소재 글을 잘못 읽지 않는지, 엔진 안에서 당겼을 때 잰 값만큼 늘어나는지 본다
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { giveOf, pullOf, stretchOf } from "../public/fitting/stretch.js";

const real = globalThis.fetch;
globalThis.fetch = async (u) => ({ arrayBuffer: async () => readFileSync(new URL(u)) });
const { World } = await import("../public/fitting/physics.js");
globalThis.fetch = real;

const MEASURED = [
  [{ name: "옥스포드 셔츠", note: "면 100%", kind: "top" }, 5],
  [{ name: "치노 팬츠", note: "면 98% 폴리우레탄 2%", kind: "pants" }, 40],
  [{ name: "등산 팬츠", note: "나일론 81% 폴리우레탄 19%", kind: "pants" }, 40],
  [{ name: "라운드 니트", note: "아크릴 50% 면 50%", kind: "top" }, 50],
  [{ name: "운동 티셔츠", note: "폴리에스터 100%", kind: "top" }, 60],
];

/** 천 조각의 윗변을 잡고 아랫변을 폭 1m당 force(N)로 당겨 늘어난 정도(%)를 잰다. lean이면 삼각형을 정삼각형으로 짠다 */
function pull(stretch, lean, force = 706) {
  const C = 4, R = 6, cell = 0.025, high = lean ? cell * 0.8660254 : cell, at = [], tri = [];
  for (let r = 0; r <= R; r++) for (let c = 0; c <= C; c++) at.push((c + (lean && r % 2 ? 0.5 : 0)) * cell, -r * high, 0);
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
    const a = r * (C + 1) + c, b = a + 1, d = a + C + 1, e = d + 1;
    if (lean ? r % 2 : !((r + c) % 2)) tri.push(a, d, e, a, e, b); else tri.push(a, d, b, b, d, e);
  }
  const far = new Float32Array([5, 5, 5, 5.1, 5, 5, 5, 5.1, 5]);
  const world = new World({ rest: far, bi: new Uint16Array(12), bw: new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]), ix: [0, 1, 2], off: new Float32Array(3), bones: 1 });
  const rest = new Float32Array(at), held = new Uint8Array(rest.length / 3).fill(1, 0, C + 1);
  // 계산이 빨리 멈추게 천을 무겁게 하고 흔들림을 빨리 줄인다. 늘어난 정도에는 거의 영향이 없다
  const cloth = world.add({ at: rest, rest, tri, gsm: 6000, f: { stretch, bend: 0.3, kind: "jersey", hand: true }, held, self: 0, drag: 0, damp: 6 });
  const wide = (C + (lean ? 0.5 : 0)) * cell, last = R * (C + 1), still = new Float32Array(16);
  for (let c = 0; c <= C; c++) cloth.w[last + c] = ((C + 1) * 9.81) / (force * wide);
  still[0] = still[5] = still[10] = still[15] = 1;
  world.pose(still);
  cloth.S = 100;
  for (let i = 0; i < 600; i++) { world.unit = 1e-12; world.step(still, 1 / 60); }
  let down = 0;
  for (let c = 0; c <= C; c++) down -= cloth.x[3 * (last + c) + 1] / (C + 1);
  return (down / (R * high) - 1) * 100;
}

test("직접 잰 옷 5벌은 잰 값을 쓴다", () => {
  for (const [item, want] of MEASURED) assert.deepEqual(stretchOf(item), { pct: want, from: "잰 값" }, item.name);
});

test("재지 않은 옷은 잰 값이라고 하지 않는다", () => {
  assert.equal(stretchOf({ name: "청바지", note: "", kind: "pants" }).from, "가정");
  assert.equal(stretchOf({ name: "맨투맨", note: "면 55%, 폴리에스터 45%", kind: "top" }).from, "비슷한 옷");
});

test("안감에 든 폴리우레탄은 세지 않는다", () => {
  assert.equal(stretchOf({ name: "치노 팬츠", note: "겉감: 면 100% / 안감: 폴리에스터 95%, 폴리우레탄 5%", kind: "pants" }).pct, 5);
});

test("상품에 신축성이 없다고 적혀 있으면 그대로 따른다", () => {
  assert.deepEqual(stretchOf({ name: "슬랙스", note: "신축성 없음", kind: "pants" }), { pct: 5, from: "상품" });
});

test("쇼핑몰이 적은 신축성을 혼용률보다 먼저 쓴다", () => {
  const poly = (words) => stretchOf({ name: "플리스 팬츠", note: `폴리에스터 100%. 신축성 ${words}`, kind: "pants" });
  assert.deepEqual(poly("없음"), { pct: 5, from: "상품" });
  assert.deepEqual(poly("약간"), { pct: 25, from: "상품" });
  assert.deepEqual(poly("좋음"), { pct: 50, from: "상품" });
  assert.deepEqual(stretchOf({ name: "클라이밍 팬츠", note: "나일론 100%. 신축성: 있음", kind: "pants" }), { pct: 40, from: "상품" });
});

test("플리스는 폴리에스터 100%여도 운동복의 잰 값을 쓰지 않는다", () => {
  assert.deepEqual(stretchOf({ name: "플리스 하프넥", note: "폴리에스터 100%", kind: "top" }), { pct: 50, from: "비슷한 옷" });
});

test("셔츠나 코트라는 글자가 든 니트를 셔츠나 코트로 읽지 않는다", () => {
  for (const name of ["크로스코트 테니스 긴팔", "오버핏 스웨트셔츠", "맨투맨 스웻 셔츠", "피케 셔츠", "폴로 셔츠", "라운드 티셔츠"])
    assert.deepEqual(stretchOf({ name, note: "면 100%", kind: "top" }), { pct: 50, from: "비슷한 옷" }, name);
  for (const name of ["옥스포드 셔츠", "울 롱 코트", "트위드 재킷"]) assert.equal(stretchOf({ name, note: "면 100%", kind: "top" }).pct, 5, name);
});

test("섬유가 다르면 잰 값이라고 하지 않는다", () => {
  assert.equal(stretchOf({ name: "브이넥 니트", note: "울 100%", kind: "top" }).from, "비슷한 옷");
  assert.equal(stretchOf({ name: "슬랙스", note: "폴리에스터 95% 폴리우레탄 5%", kind: "pants" }).from, "비슷한 옷");
});

test("앉으면 끼는지 볼 때는 손으로 끝까지 당긴 값을 쓰지 않는다", () => {
  assert.equal(giveOf({ name: "레귤러 데님", note: "면 100%" }, 2), 0);
  assert.equal(giveOf({ name: "슬랙스", note: "" }, 4), 0);
  assert.equal(giveOf({ name: "치노 팬츠", note: "면 98% 폴리우레탄 2%" }, 4), 4);
  assert.equal(giveOf({ name: "슬랙스", note: "신축성 없음" }, 4), 1);
});

test("상품에 따로 적힌 신축성을 글보다 먼저 쓰고, 예시 값은 예시라고 답한다", () => {
  const item = { name: "치노 팬츠", note: "면 98% 폴리우레탄 2%", kind: "pants" };
  assert.deepEqual(stretchOf({ ...item, fabric: { stretch: "없음" } }), { pct: 5, from: "상품" });
  assert.deepEqual(stretchOf({ ...item, fabric: { stretch: "약간", from: "예시" } }), { pct: 20, from: "예시" });
  assert.equal(stretchOf({ ...item, fabric: { gsm: 165, from: "예시" } }).pct, 40);
});

test("잘 늘어나는 천일수록 덜 뻣뻣하다", () => {
  assert.ok(pullOf(5) > pullOf(40) && pullOf(40) > pullOf(60));
});

test("엔진 안에서 당기면 잰 값에 가깝게 늘어난다", () => {
  for (const [item, want] of MEASURED) {
    const got = (pull(want, false) + pull(want, true)) / 2;
    assert.ok(Math.abs(got - want) <= 6, `${item.name}: 잰 값 ${want}%, 엔진 ${got.toFixed(1)}%`);
  }
});

test("소재를 다르게 적어도 폴리우레탄 2%를 읽는다", () => {
  for (const note of ["면 98%, 폴리우레탄(스판) 2%", "면: 98%, 폴리우레탄: 2%", "2% 폴리우레탄, 98% 면", "98% 면 2% 폴리우레탄", "cotton 98%, spandex 2%", "안감: 폴리에스터 100% / 겉감: 면 98%, 폴리우레탄 2%"])
    assert.deepEqual(stretchOf({ name: "치노 팬츠", note, kind: "pants" }), { pct: 40, from: "잰 값" }, note);
});

test("신축성이 거의 없다고 풀어 적은 것도 읽는다", () => {
  for (const words of ["신축성 거의 없음", "신축성이 없는 원단"])
    assert.deepEqual(stretchOf({ name: "라운드 티셔츠", note: `폴리에스터 100%. ${words}`, kind: "top" }), { pct: 5, from: "상품" }, words);
});

test("엮은 겉옷과 털을 운동복으로 읽지 않는다", () => {
  const poly = (name, kind) => stretchOf({ name, note: "폴리에스터 100%", kind }).pct;
  assert.equal(poly("바람막이", "top"), 5);
  assert.equal(poly("경량 패딩", "top"), 5);
  assert.equal(poly("스웨이드 팬츠", "pants"), 5);
  assert.equal(poly("퍼 맨투맨", "top"), 50);
  assert.equal(poly("후리스 집업", "top"), 50);
  assert.equal(poly("트레이닝 팬츠", "pants"), 60);
});
