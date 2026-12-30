// 상의를 그리기 전에 톱니를 펴는 계산을 본다
import assert from "node:assert/strict";
import test from "node:test";
import { Smooth } from "../public/fitting/smooth.js";

// 1cm 간격의 9x9 천. 가운데 점 하나만 1cm 튀어나오게 한다
const N = 9, at = [], tri = [], id = (r, c) => r * N + c;
for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) at.push(c / 100, r / 100, 0);
for (let r = 0; r + 1 < N; r++) for (let c = 0; c + 1 < N; c++) tri.push(id(r, c), id(r, c + 1), id(r + 1, c), id(r, c + 1), id(r + 1, c + 1), id(r + 1, c));
const map = Array.from({ length: N * N }, (_, i) => i), mid = 3 * id(4, 4) + 2;
const make = (near) => new Smooth(tri, map, N * N, new Float32Array(N * N).fill(near));

test("튀어나온 점은 이웃 쪽으로 들어가고, 받은 위치는 바꾸지 않는다", () => {
  const x = Float32Array.from(at);
  x[mid] = 0.01;
  const out = make(1).step(x);
  assert.ok(Math.abs(out[mid]) < 0.005);
  assert.equal(x[mid], Math.fround(0.01));
});

test("고칠 정도가 0인 점은 그대로 둔다", () => {
  const x = Float32Array.from(at);
  x[mid] = 0.01;
  assert.deepEqual(make(0).step(x), x);
});

test("평평한 천과 완만한 주름은 그대로 둔다", () => {
  const flat = Float32Array.from(at), out = make(1).step(flat);
  for (let r = 1; r < N - 1; r++) for (let c = 1; c < N - 1; c++) assert.ok(Math.abs(out[3 * id(r, c)] - flat[3 * id(r, c)]) < 0.0015);
  const wave = Float32Array.from(at);
  for (let i = 0; i < N * N; i++) wave[3 * i + 2] = 0.004 * Math.sin(wave[3 * i] * 60);
  const kept = make(1).step(wave);
  for (let r = 2; r < N - 2; r++) for (let c = 2; c < N - 2; c++) assert.ok(Math.abs(kept[3 * id(r, c) + 2] - wave[3 * id(r, c) + 2]) < 0.0015);
});
