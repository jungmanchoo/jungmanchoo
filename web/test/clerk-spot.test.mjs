// 껄룩이가 단추와 글자를 피해 설 자리를 고르는 규칙을 본다
import assert from "node:assert/strict";
import test from "node:test";
import { costAt, pickSpot } from "../src/features/clerk/clerk-spot.ts";

const button = (left, right) => ({ left, right, cost: 10 });
const text = (left, right) => ({ left, right, cost: 2 });
const width = 136;

test("가리는 것이 없으면 원하던 자리에 그대로 선다", () => {
  assert.equal(pickSpot(500, width, 1440, []), 500);
  assert.equal(pickSpot(500, width, 1440, [button(0, 300), text(900, 1200)]), 500);
});

test("단추를 가리면 가장 가까운 빈자리로 비켜선다", () => {
  const all = [button(480, 700)];
  const x = pickSpot(500, width, 1440, all);
  assert.equal(costAt(x, width, all), 0);
  assert.ok(x < 480 && x > 320, `너무 멀리 갔습니다: ${x}`);
});

test("빈자리가 없으면 단추보다 글자 위에 선다", () => {
  const all = [button(0, 200), text(200, 390)];
  const x = pickSpot(0, 108, 390, all);
  assert.equal(costAt(x, 108, all), 2);
});

test("오른쪽 끝에서도 꼬리가 화면 밖으로 나가지 않는다", () => {
  assert.ok(pickSpot(1400, width, 1440, []) + width * 1.14 <= 1440);
});

test("몸은 비켜도 꼬리가 글자에 걸치면, 가까운 곳에 꼬리까지 비는 자리가 있을 때 그리로 간다", () => {
  const all = [text(376, 460)];
  const x = pickSpot(339, width, 1280, all);
  assert.ok(x + width * 1.1 <= 376 || x - width * 0.1 >= 460, `꼬리가 걸칩니다: ${x}`);
});
