import type { Color, Conditions, Kind, ReadQuery, Target } from "../garment.js";
import { colorWords, targetWords, typeRules, typeWords } from "./words.js";

export const kinds: Kind[] = ["pants", "skirt", "top", "outer", "dress"];
/**
 * 옷에 실제로 붙는 종류만 고르게 한다. 손님 말의 표(typeWords)에는 플리츠스커트나 블레이저처럼 옷에는 붙지 않는 종류가 있어서,
 * 그걸로 거르면 있는 옷도 없다고 답한다. "바지", "재킷", "스커트"는 자세한 종류를 모르는 옷에만 붙으므로 빼고 kinds로 찾게 한다.
 */
const unsure = ["바지", "재킷", "스커트"];
export const types = [...new Set(typeRules.map(([, type]) => type))].filter((type) => !unsure.includes(type));
export const colors = Object.keys(colorWords) as Color[];
export const targets = Object.keys(targetWords) as Target[];
export const seasons: NonNullable<Conditions["season"]>[] = ["summer", "winter"];

export const kindNames: Record<Kind, string> = { pants: "바지", skirt: "스커트", top: "상의", outer: "아우터", dress: "원피스" };
export const won = (price: number) => `${price.toLocaleString("ko-KR")}원`;
/** 찾을 때 쓴 조건을 손님에게 말할 낱말로 바꾼다. */
export function conditionWords({ target, season, colors, notColors, minPrice, maxPrice, kinds, types }: Conditions): string[] {
  return [
    target,
    season && { summer: "여름", winter: "겨울" }[season],
    ...(colors ?? []).map((color) => colorWords[color][0]),
    ...(notColors ?? []).map((color) => `${colorWords[color][0]} 빼고`),
    minPrice !== undefined && maxPrice !== undefined ? `${won(minPrice)}에서 ${won(maxPrice)}` : minPrice !== undefined ? `${won(minPrice)} 이상` : maxPrice !== undefined && `${won(maxPrice)} 이하`,
    ...(types ?? kinds?.map((kind) => kindNames[kind]) ?? []),
  ].filter((word) => typeof word === "string");
}

const listOf = <T extends string>(value: unknown, allowed: readonly T[]): T[] | undefined => {
  const kept = Array.isArray(value) ? allowed.filter((one) => value.includes(one)) : [];
  return kept.length > 0 ? kept : undefined;
};
/** 하나만 고르는 칸을 모델이 ["키즈"]처럼 목록으로 적을 때가 있다. 버리면 아이 겉옷을 찾는 손님에게 어른 옷이 나온다. */
const oneOf = <T extends string>(value: unknown, allowed: readonly T[]): T | undefined => {
  const chosen: unknown = Array.isArray(value) && value.length === 1 ? value[0] : value;
  return allowed.find((one) => one === chosen);
};
const priceOf = (value: unknown) => (typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.round(value) : undefined);

/** 고를 수 없는 종류("스커트", "플리츠스커트")를 적었으면 넓은 종류로 바꾼다. 버리면 조건 없이 아무 옷이나 나온다. */
export function kindsOf(raw: unknown): Kind[] | undefined {
  const known = [...typeRules.map(([, type, kind]) => ({ type, kind })), ...typeWords];
  const found = Array.isArray(raw) ? kinds.filter((kind) => known.some((one) => one.kind === kind && raw.includes(one.type))) : [];
  return found.length > 0 ? found : undefined;
}

/** 모델이 준 값은 믿지 않고, 정해 둔 값만 골라 받는다. */
export function readConditions(raw: Record<string, unknown>): ReadQuery {
  let minPrice = priceOf(raw.minPrice);
  let maxPrice = priceOf(raw.maxPrice);
  // 앞뒤가 바뀐 가격은 어느 쪽이 맞는지 알 수 없다.
  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) minPrice = maxPrice = undefined;
  // 종류를 자세히 골랐으면 넓은 종류는 보지 않는다. 둘이 어긋나면("바지"인 "원피스") 아무 옷도 나오지 않는다.
  const chosen = listOf(raw.types, types);
  const found = {
    kinds: chosen ? undefined : listOf(raw.kinds, kinds) ?? kindsOf(raw.types), types: chosen, colors: listOf(raw.colors, colors), notColors: listOf(raw.notColors, colors),
    minPrice, maxPrice, target: oneOf(raw.target, targets), season: oneOf(raw.season, seasons),
  };
  return { conditions: Object.fromEntries(Object.entries(found).filter(([, value]) => value !== undefined)), rest: typeof raw.rest === "string" ? raw.rest.slice(0, 200) : "" };
}
