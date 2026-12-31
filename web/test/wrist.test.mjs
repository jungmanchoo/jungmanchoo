import assert from "node:assert/strict";
import { test } from "node:test";
import { Wrist } from "../public/fitting/wrist.js";

// 화면은 정사각형, 몸통 길이는 0.4. 두 팔은 아래로 곧게 내렸다
const body = () => {
  const q = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 1 }));
  for (const [i, x, y] of [[11, 0.6, 0.2], [12, 0.4, 0.2], [23, 0.6, 0.6], [24, 0.4, 0.6], [13, 0.7, 0.4], [14, 0.3, 0.4], [15, 0.7, 0.6], [16, 0.3, 0.6]]) q[i] = { x, y, visibility: 1 };
  return q;
};
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a}는 ${b}이어야 한다`);

test("손을 못 읽으면 손목을 손끝 쪽으로 조금만 민다", () => {
  const q = body(), out = new Wrist().fix(q, 1, 0);
  near(out[15].x, 0.7);
  near(out[15].y, 0.6 + 0.035 * 0.4);
  assert.equal(q[15].y, 0.6);
  assert.equal(out[13], q[13]);
});

test("손 모델이 본 손목 쪽으로 옮기고, 시간이 지나면 되돌린다", () => {
  const w = new Wrist(), q = body();
  assert.ok(w.saw(15, q, { x: 0.7, y: 0.65 }, 1, 1000));
  near(w.fix(q, 1, 1000)[15].y, 0.63);
  near(w.fix(q, 1, 3000)[15].y, 0.6 + 0.035 * 0.4);
  near(w.fix(q, 1, 1000)[16].y, 0.6 + 0.035 * 0.4);
});

test("너무 먼 손과 다른 쪽 손은 쓰지 않는다", () => {
  const w = new Wrist(), q = body();
  assert.equal(w.saw(15, q, { x: 0.7, y: 0.9 }, 1, 0), false);
  q[16] = { x: 0.7, y: 0.64, visibility: 1 };
  assert.equal(w.saw(15, q, { x: 0.7, y: 0.635 }, 1, 0), false);
});
