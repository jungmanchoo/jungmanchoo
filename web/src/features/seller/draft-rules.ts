import type { Garment, GarmentKind, Product, Size } from "@/features/catalog/catalog-types";
import type { Draft, Evidence, Listing } from "./seller-types";

export const measures: Record<GarmentKind, { key: string; label: string }[]> = {
  pants: [{ key: "waist", label: "허리" }, { key: "hip", label: "엉덩이" }, { key: "length", label: "총장" }],
  skirt: [{ key: "waist", label: "허리" }, { key: "hip", label: "엉덩이" }, { key: "length", label: "총장" }],
  top: [{ key: "shoulder", label: "어깨" }, { key: "chest", label: "가슴" }, { key: "sleeve", label: "소매" }, { key: "length", label: "총장" }],
  outer: [{ key: "shoulder", label: "어깨" }, { key: "chest", label: "가슴" }, { key: "sleeve", label: "소매" }, { key: "length", label: "총장" }],
  dress: [{ key: "shoulder", label: "어깨" }, { key: "chest", label: "가슴" }, { key: "sleeve", label: "소매" }, { key: "length", label: "총장" }],
};

export type OddValue = { size: Size; key: string; label: string; value: number; nearSize: Size; nearValue: number; fix: number | null };

/** 다른 모든 사이즈와 20% 넘게 다르면 잘못 적은 값으로 보고 되묻는다. 98cm를 72cm로, 39cm를 390cm로 적은 실수를 모두 잡는다. */
const ODD_RATIO = 0.8;
const isNear = (value: number, other: number) => value > other * ODD_RATIO && value < other / ODD_RATIO;

export function findOddValues(draft: Draft): OddValue[] {
  return measures[draft.kind].flatMap(({ key, label }) =>
    draft.rows.flatMap((row, index) => {
      const value = Number(row.values[key]);
      const others = draft.rows.filter((_, i) => i !== index).map((other) => Number(other.values[key])).filter((n) => n > 0);
      if (!value || others.length === 0 || others.some((other) => isNear(value, other)) || draft.confirmed.includes(`${row.size}.${key}`)) return [];
      const near = draft.rows[index - 1] ?? draft.rows[index + 1];
      return [{ size: row.size, key, label, value, nearSize: near.size, nearValue: Number(near.values[key]), fix: others.some((other) => isNear(value / 10, other)) ? value / 10 : null }];
    }),
  );
}

const isFilled = (text: string) => text.trim() !== "" && Number(text) >= 0;
export const findBlankRows = (draft: Draft) =>
  draft.rows.filter((row) => measures[draft.kind].some(({ key }) => !(Number(row.values[key]) > 0)) || row.stock.some((count) => !isFilled(count)));

export const priceOf = (draft: Draft) => Number(draft.price.replace(/\D/g, ""));
export const countLeft = (draft: Draft) =>
  findOddValues(draft).length + findBlankRows(draft).length + (draft.fabric ? 0 : 1) + (priceOf(draft) ? 0 : 1) + (draft.name.trim() ? 0 : 1);

/** 총장에서 밑위를 빼 안쪽 기장을 어림한다. 밑위 칸을 받게 되면 이 값은 지운다. */
const RISE_CM = 24;

function toGarment(draft: Draft, row: Draft["rows"][number]): Garment {
  const value = (key: string) => Number(row.values[key]);
  if (draft.kind === "pants") {
    return { kind: "pants", size: row.size, estimated: ["hemFlatCm", "inseamCm"], thighFlatCm: null, frontRiseCm: null, backRiseCm: null, lengthCm: value("length"), waistFlatCm: value("waist"), hipFlatCm: value("hip"), hemFlatCm: draft.wide ? 27 : 20, inseamCm: value("length") - RISE_CM };
  }
  if (draft.kind === "skirt") {
    return { kind: "skirt", size: row.size, estimated: ["hemFlatCm"], waistFlatCm: value("waist"), hipFlatCm: value("hip"), hemFlatCm: Math.round(value("hip") * 1.35), lengthCm: value("length") };
  }
  const upper = { size: row.size, estimated: [], shoulderCm: value("shoulder"), chestFlatCm: value("chest"), sleeveCm: value("sleeve"), lengthCm: value("length") };
  return draft.kind === "dress" ? { kind: "dress", ...upper, hemFlatCm: null } : { kind: draft.kind, ...upper };
}

export function toProduct(draft: Draft, shopName: string): Product {
  return {
    id: draft.id, brand: shopName, name: draft.name.trim(), kind: draft.kind, gender: null, price: priceOf(draft), salePrice: priceOf(draft), salePercent: 0, fabric: draft.fabric, note: draft.note,
    colors: draft.colors, sizes: draft.rows.map((row) => toGarment(draft, row)), imageUrls: [], detail: draft.detail, createdAt: new Date().toISOString(), soldCount: 0, reviewCount: 0, starAverage: null, reserveShipDate: null,
  };
}

export function toListing(draft: Draft, shopName: string, known?: { risk: string; evidence: Evidence }): Listing {
  const kept = findOddValues({ ...draft, confirmed: [] })[0];
  const found = kept && {
    risk: `${kept.size} ${kept.label} 치수가 다른 사이즈와 크게 달라요`,
    evidence: {
      left: { label: `판매자가 적은 ${kept.size} ${kept.label}`, value: `${kept.value}cm` },
      right: { label: `판매자가 적은 ${kept.nearSize} ${kept.label}`, value: `${kept.nearValue}cm` },
    },
  };
  const { risk = null, evidence } = known ?? found ?? {};
  return { id: draft.id, shopName, draft, product: toProduct(draft, shopName), status: "review", risk, evidence };
}
