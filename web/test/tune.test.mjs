import assert from "node:assert/strict";
import test from "node:test";

const store = new Map();
globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
const { BASE, Memory, Tuner, gain, load } = await import("../public/fitting/tune.js");

const was = { fps: 60, late_ms: 40, e2e_ms: 80, shake: 2, pierce: 0.02, err_cm: 2 };

test("빨라져도 옷이 더 떨리거나 몸을 더 뚫거나 화면이 끊기면 고르지 않는다", () => {
  assert.equal(gain({ ...was, late_ms: 30 }, was), "late_ms");
  for (const worse of [{ shake: 2.5 }, { pierce: 0.05 }, { fps: 50 }, { e2e_ms: 90 }, { err_cm: 2.3 }]) assert.equal(gain({ ...was, late_ms: 30, ...worse }, was), null);
  assert.equal(gain({ ...was, late_ms: 39 }, was), null);
});

test("재지 못한 값이 있어도 나머지로 고른다", () => {
  const solo = { ...was, e2e_ms: NaN, err_cm: NaN };
  assert.equal(gain({ ...solo, late_ms: 30 }, solo), "late_ms");
});

test("처음 설정에서는 쟀는데 바꾼 설정에서만 재지 못하면 고르지 않는다", () => {
  for (const k of ["e2e_ms", "shake", "pierce", "err_cm"]) assert.equal(gain({ ...was, late_ms: 30, [k]: NaN }, was), null, k);
});

/** 설정마다 정해진 지연이 나오는 가짜 화면으로 끝까지 돌린다 */
const run = (late) => {
  let set, now = 0;
  const hook = { use: (s) => (set = s), begin() {}, slot() {}, read: () => ({ late_ms: late(set), cloth_ms: 5, shake: 1, pierce: 0 }) };
  const tuner = new Tuner({ mode: "avatar", clip: null, slots: ["squat", "golf"], knobs: ["steps", "pr"], hook });
  while (!tuner.result) { now += 16; tuner.before(now); tuner.after(now); }
  return { tuner, set };
};

test("가장 빠른 설정을 저장하고, 나아지지 않으면 원래 설정을 둔다", () => {
  const same = run(() => 40);
  assert.equal(same.tuner.result.changed, null);
  assert.deepEqual(same.set, BASE);
  assert.deepEqual(load("avatar"), BASE);
  const fast = run((s) => 40 * s.steps);
  assert.equal(fast.tuner.result.changed, "late_ms");
  assert.equal(load("avatar").steps, 0.6);
  assert.deepEqual(load("wear"), BASE);
});

test("보관한 관절 숫자에서 가장 많이 움직인 부분을 꺼낸다", () => {
  const memory = new Memory(), one = (t, x) => ({ t, ar: false, delay: 60, w: Array.from({ length: 33 }, () => ({ x, y: 0 })), i: Array.from({ length: 33 }, () => ({ visibility: 1 })) });
  for (let t = 0; t < 30000; t += 40) memory.add(one(t, t > 12000 && t < 21000 ? Math.sin(t / 200) : 0));
  const clip = memory.clip(8000, false);
  assert.equal(clip[0].t, 0);
  assert.ok(clip.some((q) => Math.abs(q.w[15].x) > 0.9));
  assert.equal(memory.clip(8000, true), null);
});
