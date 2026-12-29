// 3D 비교 화면의 추천 기준이 상품 화면의 기준(fit-rules.ts)과 같은지 본다
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { misfit } from "../public/fitting/fit-rule.js";
import { MAX_HEM_CUT_CM, measureFit } from "../src/features/fit/fit-rules.ts";

const body = { heightCm: 170, chestGirthCm: 90, waistGirthCm: 75, hipGirthCm: 95, shoulderCm: 40, inseamCm: 75 };
const base = { estimated: [], shoulderCm: null, lengthCm: null, inseamCm: null };
const wears = (garment) => measureFit(body, { ...base, ...garment }, "relaxed").wearable;

test("상의와 겉옷: 가슴", () => {
  for (const kind of ["top", "outer"]) for (let e = -10; e <= 30; e += 0.5)
    assert.equal(misfit({ chest: { garment: 90 + e, body: 90 } }, { top: true, outer: kind === "outer" }) === null, wears({ kind, chestFlatCm: (90 + e) / 2 }), `${kind} ${e}cm`);
});
test("바지와 치마: 허리와 엉덩이", () => {
  for (const kind of ["pants", "skirt"]) for (let w = -4; w <= 12; w += 0.5) for (const h of [-1, 0, 0.5, 1, 5, 20])
    assert.equal(misfit({ waist: { garment: 75 + w, body: 75 }, hip: { garment: 95 + h, body: 95 } }) === null, wears({ kind, waistFlatCm: (75 + w) / 2, hipFlatCm: (95 + h) / 2 }), `${kind} 허리 ${w}cm 엉덩이 ${h}cm`);
});
test("밑단: 줄일 수 있는 가장 긴 길이", () => {
  const page = readFileSync(new URL("../public/fitting/webcam_tryon.html", import.meta.url), "utf8");
  assert.equal(Number(page.match(/const HEM_MAX=(\d+);/)?.[1]), MAX_HEM_CUT_CM);
});
