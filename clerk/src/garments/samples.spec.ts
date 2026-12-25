import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { sizeParts, type Color, type Garment, type Kind } from "../garment.js";
import { typeRules } from "../search/words.js";
import { problemOf } from "./load.js";

type WebSize = { kind: Kind; size: string } & Record<string, unknown>;
type WebProduct = {
  id: string; brand: string; name: string; salePrice: number; fabric: string; note: string;
  colors: { name: string; hex: string }[]; sizes: WebSize[];
};
type WebReview = { heightCm: number; size: string; text: string };

// 화면 파일은 clerk의 tsc와 빌드에 들어오지 않게, 경로를 변수로 두어 vitest 안에서만 읽는다.
const web = (file: string): Promise<any> => import(/* @vite-ignore */ fileURLToPath(new URL(`../../../web/src/features/catalog/${file}.ts`, import.meta.url)));

describe("samples.json", () => {
  it("화면의 예시 옷과 같다", async () => {
    const { sampleProducts, sampleReviews } = await web("sample-products");
    const { moreProducts, moreReviews } = await web("more-products");
    const { familyOf } = await web("color-family");

    const reviewsOf: Record<string, WebReview[]> = { ...moreReviews, ...sampleReviews };
    const garments = [...sampleProducts, ...moreProducts].map((product: WebProduct): Garment => {
      const { kind } = product.sizes[0]!;
      const reviews = (reviewsOf[product.id] ?? []).map(({ size, heightCm, text }) => `${size}, ${heightCm}cm: ${text}`).join("\n");
      return {
        id: product.id, name: product.name, brand: product.brand, target: "유니섹스", price: product.salePrice, kind,
        type: typeRules.find(([word, , of]) => of === kind && word.test(product.name))?.[1] ?? "",
        colors: [...new Set<Color>(product.colors.map(({ hex }) => familyOf(hex)))], colorNames: product.colors.map(({ name }) => name),
        material: product.fabric, description: product.note, soldOut: false,
        facts: { material: product.fabric, note: product.note, ...(reviews ? { reviews } : {}) },
        sizes: product.sizes.map((row) => ({
          size: row.size, inseamIsEstimate: false,
          ...(Object.fromEntries(sizeParts.map((part) => [part, row[part] ?? null])) as Record<(typeof sizeParts)[number], number | null>),
        })),
      };
    });

    expect(garments).toHaveLength(72);
    expect(garments.filter((one) => problemOf(one) !== null)).toEqual([]);
    expect(garments.filter((one) => one.type === "").map((one) => one.name)).toEqual([]);
    await expect(`${JSON.stringify(garments, null, 1)}\n`).toMatchFileSnapshot("../../data/samples.json");
  });
});
