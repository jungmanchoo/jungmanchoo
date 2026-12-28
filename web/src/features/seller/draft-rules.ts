import type { ListingCheck, ListingInput, ServerListing } from "@/api/contract";
import { SERVER } from "@/api/server";
import type { Cm, Garment, GarmentKind, Product, Size } from "@/features/catalog/catalog-types";
import { findOddCells, type OddCell } from "./odd-values";
import type { Draft, Evidence, Listing } from "./seller-types";

/** 이름은 손님이 보는 사이즈표(product-page.tsx)와 같다. 단면은 둘레가 아니라 옷을 펴 놓고 잰 폭이다. */
export const measures: Record<GarmentKind, { key: string; label: string }[]> = {
  pants: [{ key: "waist", label: "허리단면" }, { key: "hip", label: "엉덩이단면" }, { key: "length", label: "총장" }],
  skirt: [{ key: "waist", label: "허리단면" }, { key: "hip", label: "엉덩이단면" }, { key: "length", label: "총장" }],
  top: [{ key: "shoulder", label: "어깨너비" }, { key: "chest", label: "가슴단면" }, { key: "sleeve", label: "소매길이" }, { key: "length", label: "총장" }],
  outer: [{ key: "shoulder", label: "어깨너비" }, { key: "chest", label: "가슴단면" }, { key: "sleeve", label: "소매길이" }, { key: "length", label: "총장" }],
  dress: [{ key: "shoulder", label: "어깨너비" }, { key: "chest", label: "가슴단면" }, { key: "sleeve", label: "소매길이" }, { key: "length", label: "총장" }],
};

/** 몰라도 올릴 수 있는 치수. 적으면 손님에게 밑단 줄이기까지 알려 줄 수 있다. */
export const extraMeasures: Record<GarmentKind, { key: string; label: string }[]> = {
  pants: [{ key: "inseam", label: "안쪽 기장" }, { key: "hem", label: "밑단단면" }, { key: "thigh", label: "허벅지단면" }, { key: "frontRise", label: "앞밑위" }, { key: "backRise", label: "뒤밑위" }],
  skirt: [{ key: "hem", label: "밑단단면" }], dress: [{ key: "hem", label: "밑단단면" }], top: [], outer: [],
};
/** 화면의 칸과 서버의 치수 이름 */
const cmNames: Record<string, string> = {
  waist: "waistFlatCm", hip: "hipFlatCm", length: "lengthCm", shoulder: "shoulderCm", chest: "chestFlatCm", sleeve: "sleeveCm", inseam: "inseamCm", hem: "hemFlatCm", thigh: "thighFlatCm", frontRise: "frontRiseCm", backRise: "backRiseCm",
};

export const genderNames = { female: "여성", male: "남성", unisex: "모두" } as const;

export type OddValue = OddCell & { label: string };

/** 되물을 칸. 몰라도 되는 치수도 적었으면 살핀다. */
export function findOddValues(draft: Draft): OddValue[] {
  const all = [...measures[draft.kind], ...extraMeasures[draft.kind]];
  const rows = draft.rows.map(({ size, values }) => ({ size, values: Object.fromEntries(all.map(({ key }) => [key, Number(values[key]) || null])) }));
  return findOddCells(rows, all.map(({ key }) => key), draft.confirmed).map((cell) => ({ ...cell, label: all.find(({ key }) => key === cell.key)!.label }));
}

const isFilled = (text: string) => text.trim() !== "" && Number(text) >= 0;
export const isUnknown = (draft: Draft, size: Size) => !!draft.unknownSizes?.includes(size);
const lacksValue = (draft: Draft, row: Draft["rows"][number]) => measures[draft.kind].some(({ key }) => !(Number(row.values[key]) > 0));
export const findBlankRows = (draft: Draft) =>
  draft.rows.filter((row) => (!isUnknown(draft, row.size) && lacksValue(draft, row)) || row.stock.some((count) => !isFilled(count)));

/** 적었지만 숫자로 읽을 수 없는 치수. 그대로 올리면 모르는 값이 되므로 고치거나 비우게 한다. 꼭 적어야 하는 칸은 findBlankRows가 묻는다. */
export function findUnreadable(draft: Draft): { size: Size; key: string; label: string; text: string }[] {
  return draft.rows.flatMap((row) => [...(isUnknown(draft, row.size) ? measures[draft.kind] : []), ...extraMeasures[draft.kind]].flatMap(({ key, label }) => {
    const text = (row.values[key] ?? "").trim();
    return text === "" || Number(text) > 0 ? [] : [{ size: row.size, key, label, text }];
  }));
}

/** 서버가 거절한 까닭의 "items.0.sizes.1.hemFlatCm: ..."을 판매자가 아는 칸 이름으로 바꾼다. 고친 옷을 보낼 때는 앞의 "items.0."이 없다. */
export function explainRefusal(line: string, draft: Draft): string {
  const [, path, reason] = /^(?:items\.0\.?)?([\w.]*): (.*)$/s.exec(line) ?? [];
  if (reason === undefined) return line;
  const [group, index, field] = path.split(".");
  const { stock } = toInput(draft);
  if (group === "sizes" && draft.rows[Number(index)]) {
    const label = [...measures[draft.kind], ...extraMeasures[draft.kind]].find(({ key }) => cmNames[key] === field)?.label;
    return `${draft.rows[Number(index)].size}${label ? ` ${label}` : ""}: ${reason}`;
  }
  if (group === "stock" && stock[Number(index)]) return `${stock[Number(index)].size} ${stock[Number(index)].colorName} 재고: ${reason}`;
  return reason;
}

export const priceOf = (draft: Draft) => Number(draft.price.replace(/\D/g, ""));
export const countLeft = (draft: Draft) =>
  findOddValues(draft).length + findBlankRows(draft).length + findUnreadable(draft).length + (draft.fabric ? 0 : 1) + (priceOf(draft) ? 0 : 1) + (draft.name.trim() ? 0 : 1) + (draft.gender ? 0 : 1);

/** 연습 모드에서 총장에서 밑위를 빼 안쪽 기장을 어림한다. */
const RISE_CM = 24;

function toGarment(draft: Draft, row: Draft["rows"][number]): Garment {
  const value = (key: string) => Number(row.values[key]) || null;
  const all = [...measures[draft.kind], ...extraMeasures[draft.kind]];
  const garment = { kind: draft.kind, size: row.size, estimated: [] as string[], ...Object.fromEntries(all.map(({ key }) => [cmNames[key], value(key)])) } as Garment;
  // 서버에는 지어낸 치수를 보내지 않는다. 판매자가 적지 않은 칸은 모르는 값(null)이다.
  if (SERVER || (garment.kind !== "pants" && garment.kind !== "skirt")) return garment;
  const guesses: Record<string, Cm> = garment.kind === "pants" ? { hemFlatCm: draft.wide ? 27 : 20, inseamCm: garment.lengthCm && garment.lengthCm - RISE_CM } : { hemFlatCm: garment.hipFlatCm && Math.round(garment.hipFlatCm * 1.35) };
  const missing = Object.entries(guesses).filter(([name, cm]) => cm !== null && (garment as unknown as Record<string, number | null>)[name] === null);
  return { ...garment, ...Object.fromEntries(missing), estimated: missing.map(([name]) => name) } as Garment;
}

export function toProduct(draft: Draft, shopName: string): Product {
  return {
    id: draft.id, brand: shopName, name: draft.name.trim(), kind: draft.kind, gender: draft.gender ?? null, price: priceOf(draft), salePrice: priceOf(draft), salePercent: 0, fabric: draft.fabric, note: draft.note,
    colors: draft.colors, sizes: draft.rows.map((row) => toGarment(draft, row)), imageUrls: draft.imageUrls ?? [], wornUrl: null, detail: draft.detail, createdAt: new Date().toISOString(), soldCount: 0, reviewCount: 0, starAverage: null, reserveShipDate: null,
  };
}

export function toListing(draft: Draft, shopName: string, known?: { risk: string; evidence: Evidence }): Listing {
  const kept = findOddValues({ ...draft, confirmed: [] })[0];
  const found = kept && {
    risk: `${kept.size} ${kept.label} 치수가 다른 사이즈와 크게 달라요`,
    evidence: {
      left: { label: `판매자가 적은 ${kept.nearSize} ${kept.label}`, value: `${kept.nearValue}cm` },
      right: { label: `판매자가 적은 ${kept.size} ${kept.label}`, value: `${kept.value}cm` },
    },
  };
  const { risk = null, evidence } = known ?? found ?? {};
  return { id: draft.id, shopName, draft, product: toProduct(draft, shopName), status: "review", risk, evidence };
}

/** 다 채운 옷을 서버에 보낼 모양으로 바꾼다. */
export function toInput(draft: Draft): ListingInput {
  const { name, kind, price, fabric, note, detail, colors, sizes, imageUrls } = toProduct(draft, "");
  return {
    name, kind, gender: draft.gender!, price, fabric, note, detail, colors, sizes, imageUrls,
    confirmed: draft.confirmed.map((cell) => { const dot = cell.lastIndexOf("."); return `${cell.slice(0, dot)}.${cmNames[cell.slice(dot + 1)]}`; }),
    stock: draft.rows.flatMap((row) => colors.map((color, index) => ({ size: row.size, colorName: color.name, left: Number(row.stock[index]) }))),
  };
}

/** 설명 초안을 부탁할 때 보내는 값. 아직 적지 않은 칸이 있어도 된다. */
export function toCheck(draft: Draft): ListingCheck {
  const { name, kind, fabric, colors, sizes, confirmed } = toInput(draft);
  return { name, kind, fabric, colors, sizes, confirmed };
}

/** 이미 있던 사이즈와 색 가운데 판매자가 재고를 고친 것 */
export const changedStock = ({ savedStock = [] }: Draft, { stock }: ListingInput) =>
  stock.filter(({ size, colorName, left }) => savedStock.some((old) => old.size === size && old.colorName === colorName && old.left !== left));

/** 서버에 올린 옷을 고칠 수 있게 되돌린다. 모르는 값과 추정한 치수는 빈칸으로 두어 판매자가 적게 한다. */
export function toDraft({ id, product, stock, status, requestNote }: ServerListing): Draft {
  const { name, kind, gender, detail, price, fabric, note, colors, imageUrls } = product;
  const draft: Draft = {
    id, savedId: id, savedStock: stock, requestNote: requestNote ?? undefined, name, kind, gender: gender ?? undefined, detail, price: String(price), fabric, note, colors, imageUrls, confirmed: [],
    rows: product.sizes.map((garment) => ({
      size: garment.size,
      values: Object.fromEntries([...measures[kind], ...extraMeasures[kind]].map(({ key }) => [key, garment.estimated.includes(cmNames[key]) ? "" : String((garment as unknown as Record<string, number | null>)[cmNames[key]] ?? "")])),
      stock: colors.map((color) => String(stock.find(({ size, colorName }) => size === garment.size && colorName === color.name)?.left ?? "")),
    })),
  };
  // 올릴 때 맞다고 한 치수는 다시 묻지 않는다. 운영자가 고쳐 달라고 한 옷만 한 번 더 묻는다.
  const confirmed = status === "fix" ? [] : findOddValues(draft).map(({ size, key }) => `${size}.${key}`);
  return { ...draft, confirmed, unknownSizes: draft.rows.filter((row) => lacksValue(draft, row)).map(({ size }) => size) };
}
