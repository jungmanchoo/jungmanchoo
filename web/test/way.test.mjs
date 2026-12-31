import assert from "node:assert/strict";
import { test } from "node:test";
import { way } from "../public/fitting/way.js";

test("앞뒤 값이 0 근처에서 떨려도 방향이 그대로다", () => {
  let now;
  for (const z of [0.01, -0.01, 0.05, -0.05, -0.1, 0.02]) {
    now = way(now, z, 1, 0.12);
    assert.equal(now, 1);
  }
});

test("반대쪽으로 확실히 뻗으면 바꾸고, 경계에서 오가지 않는다", () => {
  let now = way(1, -0.4, 1, 0.35);
  assert.equal(now, -1);
  now = way(now, -0.3, 1, 0.35);
  assert.equal(now, -1);
  now = way(now, -0.1, 1, 0.35);
  assert.equal(now, 1);
  now = way(now, -0.3, 1, 0.35);
  assert.equal(now, 1);
});

test("뒤로 돌아서면 허벅지의 평소 방향도 바뀐다", () => assert.equal(way(1, 0.01, -1, 0.35), -1));
