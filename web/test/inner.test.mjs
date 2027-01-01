import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";

// 브라우저에서만 읽는 three는 빼고, 몸에 붙이는 계산만 부른다.
const code = (await readFile(new URL("../public/fitting/inner.js", import.meta.url), "utf8")).replace(/^import\*as T from"three";$/m, "");
const { nearBody } = await import(`data:text/javascript,${encodeURIComponent(code)}`);

// z=0에 놓인 평평한 몸
const P = [], N = [];
for (let x = -5; x <= 5; x++) for (let y = -5; y <= 5; y++) { P.push(x * 0.02, y * 0.02, 0); N.push(0, 0, 1); }
const near = nearBody(P, N, P.keys().filter((i) => i < P.length / 3));

test("몸에서 떨어진 천을 몸 위 11mm로 옮긴다", () => {
  const { p } = near(0.013, 0.027, 0.09);
  assert.ok(Math.abs(p[2] - 0.011) < 1e-6);
  assert.ok(Math.abs(p[0] - 0.013) < 1e-6 && Math.abs(p[1] - 0.027) < 1e-6);
});

test("몸 안에 들어간 천도 몸 밖으로 뺀다", () => assert.ok(Math.abs(near(0, 0, -0.02).p[2] - 0.011) < 1e-6));

test("몸에서 너무 먼 천은 그리지 않는다", () => assert.equal(near(3, 3, 3), null));
