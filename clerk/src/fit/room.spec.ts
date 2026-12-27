import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { Body, FitPreference, Garment, Kind, SizeRow } from "../garment.js";
import { garment, row, shopper, slacks } from "./fixtures.spec-util.js";
import { bestOf, fitSizes } from "./room.js";

const { body } = shopper();

describe("fitSizes", () => {
  it("사이즈 순서대로 하나씩 준다", () => {
    const fits = fitSizes(body, slacks(), "snug");
    expect(fits.map((fit) => [fit.size, fit.score, fit.wearable])).toEqual([["XS", 86, false], ["S", 69, false], ["M", 4, true], ["L", 15, true], ["XL", 82, false]]);
    expect(fits[2]).toEqual({ size: "M", wearable: true, score: 4, hemCutCm: 4, tooLongCm: 4, lengthIsEstimate: false, rooms: [{ part: "waist", cm: 0 }, { part: "hip", cm: 6 }], missing: [] });
  });
  it("허리가 없는 사이즈는 빼고, 다른 빈 치수는 missing에 적는다", () => {
    const fits = fitSizes(body, garment("pants", [row("S"), row("M", { waistFlatCm: 40 })]), "snug");
    expect(fits).toEqual([{ size: "M", wearable: true, score: 3, hemCutCm: 0, tooLongCm: 0, lengthIsEstimate: false, rooms: [{ part: "waist", cm: 0 }], missing: ["hip", "length"] }]);
  });
  // 가슴 56 * 2 - 96 = 16, 고를 때는 8. snug 목표 7
  it("겉옷의 8cm는 고를 때만 센다", () => {
    const [fit] = fitSizes(body, garment("outer", [row("M", { chestFlatCm: 56 })]), "snug");
    expect([fit.score, fit.rooms, fit.missing]).toEqual([1, [{ part: "chest", cm: 16 }], ["shoulder"]]);
  });
  // 가슴 104 - 96 = 8(점수 1), 엉덩이 97 - 97 = 0(점수 5, 작음 +50)
  it("원피스는 가슴과 엉덩이를 보고 길이는 보지 않는다", () => {
    const [fit, noHip] = fitSizes(body, garment("dress", [row("M", { chestFlatCm: 52, hipFlatCm: 48.5 }), row("L", { chestFlatCm: 52 })]), "snug");
    expect([fit.score, fit.wearable, fit.missing]).toEqual([56, false, []]);
    expect([noHip.score, noHip.wearable, noHip.missing]).toEqual([1, true, ["hip"]]);
  });
  it("판단할 것이 없으면 bestOf는 null", () => {
    expect(bestOf([])).toBeNull();
  });
});

type WebGarment = { kind: Kind; size: string } & Record<string, unknown>;
type WebProduct = { id: string; sizes: WebGarment[] };
type WebFit = { garment: WebGarment; wearable: boolean; hemCutCm: number; score: number };
type WebRules = { measureFit(body: Body, one: WebGarment, preference: FitPreference): WebFit; bestFit(body: Body, product: WebProduct, preference: FitPreference): WebFit };

/* 경로를 글자 그대로 쓰면 tsc가 rootDir 밖의 파일이라고 막는다. */
const web = (file: string): string => fileURLToPath(new URL(`../../../web/src/features/${file}`, import.meta.url));

const toClerk = ({ sizes }: WebProduct): Garment =>
  garment(sizes[0].kind, sizes.map(({ size, kind: _, ...values }) => row(size, values as Partial<SizeRow>)));

const waists = [56, 64, 72, 77.5, 80, 86.3, 93, 102];
const bodies: Body[] = waists.flatMap((waistGirthCm) => [84, 92, 97, 103, 114].flatMap((hipGirthCm) => [71, 79.5, 82, 88].map((inseamCm) => ({ waistGirthCm, hipGirthCm, inseamCm }))))
  .map((part, index) => ({ ...part, heightCm: 176, shoulderCm: 45, chestGirthCm: 78 + (index % 91) * 0.5 }));

describe("화면의 fit-rules.ts와 같다", () => {
  it("모든 견본 옷, 몸, 취향에서", async () => {
    const rules = (await import(web("fit/fit-rules.ts"))) as WebRules;
    const { sampleProducts } = (await import(web("catalog/sample-products.ts"))) as { sampleProducts: WebProduct[] };
    expect(bodies.length).toBeGreaterThanOrEqual(100);
    expect(sampleProducts.length).toBeGreaterThan(0);
    const pick = (size: string, fit: { wearable: boolean; hemCutCm: number; score: number }) => `${size} ${fit.wearable} ${fit.hemCutCm} ${fit.score}`;
    const different: string[] = [];
    for (const product of sampleProducts) {
      const mine = toClerk(product);
      for (const one of bodies) {
        for (const preference of ["snug", "relaxed", "oversized"] as const) {
          const fits = fitSizes(one, mine, preference);
          const theirs = [rules.bestFit(one, product, preference), ...product.sizes.map((size) => rules.measureFit(one, size, preference))];
          const ours = [bestOf(fits)!, ...fits];
          const expected = theirs.map((fit) => pick(fit.garment.size, fit)).join("|");
          const actual = ours.map((fit) => pick(fit.size, fit)).join("|");
          if (actual !== expected) different.push(`${product.id} ${preference} ${JSON.stringify(one)}: ${actual} != ${expected}`);
        }
      }
    }
    expect(different.slice(0, 3)).toEqual([]);
  });
  // 어깨는 점수에 들어가지 않아 위에서 견주지 못한다.
  it("어깨에 더하는 값도", async () => {
    const { SHOULDER_EASE_CM } = (await import(web("fit/fit-rules.ts"))) as { SHOULDER_EASE_CM: number };
    const [fit] = fitSizes(body, garment("top", [row("M", { chestFlatCm: 52, shoulderCm: 50 })]), "snug");
    expect(fit.rooms).toContainEqual({ part: "shoulder", cm: 50 - body.shoulderCm - SHOULDER_EASE_CM });
  });
});
