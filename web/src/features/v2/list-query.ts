import type { ColorFamily, ProductQuery } from "@/api/contract";
import type { GarmentKind, Size } from "@/features/catalog/catalog-types";
import { colorFamilies } from "@/features/catalog/color-family";

/** 홈의 탭. 하의는 상품 종류가 둘이다. */
export const tabs = {
  all: { name: "전체", kinds: ["outer", "top", "pants", "skirt", "dress"] },
  outer: { name: "아우터", kinds: ["outer"] },
  top: { name: "상의", kinds: ["top"] },
  bottom: { name: "하의", kinds: ["pants", "skirt"] },
} satisfies Record<string, { name: string; kinds: GarmentKind[] }>;
export type Tab = keyof typeof tabs;
export const tabOf = (params: URLSearchParams) => pick(params.get("tab"), tabs);

/** 서버는 가격의 범위를 하나만 받아서 구간도 하나만 고른다. */
export const priceBands = {
  "-50000": { label: "5만원 이하", maxPrice: 50000 },
  "50000-100000": { label: "5만~10만원", minPrice: 50000, maxPrice: 100000 },
  "100000-200000": { label: "10만~20만원", minPrice: 100000, maxPrice: 200000 },
  "200000-": { label: "20만원 이상", minPrice: 200000 },
} satisfies Record<string, { label: string; minPrice?: number; maxPrice?: number }>;

/** recommended는 몸에 맞는 옷을 먼저 놓는 인기순이다. */
export const sortNames = { recommended: "추천순", popular: "인기순", new: "신상품순", cheap: "낮은 가격순" };
export type V2Sort = keyof typeof sortNames;

const pick = <T extends object>(value: string | null, options: T) => (value !== null && Object.hasOwn(options, value) ? (value as keyof T) : undefined);

/** 주소에 적힌 조건을 읽는다. canRecommend는 체형이 있고 맞춤 추천을 켠 손님인지, hasBody는 체형이 있는지 */
export function readList(params: URLSearchParams, { hasBody, canRecommend }: { hasBody: boolean; canRecommend: boolean }) {
  const q = params.get("q")?.trim() || undefined;
  const tab = tabOf(params) ?? "all";
  const tabKinds: GarmentKind[] = tabs[q ? "all" : tab].kinds;
  const kind = tabKinds.find((item) => item === params.get("kind"));
  const sizes: Size[] = params.getAll("size");
  const colors = params.getAll("color").filter((value): value is ColorFamily => Object.hasOwn(colorFamilies, value));
  const band = pick(params.get("price"), priceBands);
  const onlyFit = hasBody && params.get("fit") === "only";
  const asked = pick(params.get("sort"), sortNames);
  const firstSort: V2Sort = canRecommend ? "recommended" : "popular";
  const sort = !asked || (asked === "recommended" && !canRecommend) ? firstSort : asked;
  const { minPrice, maxPrice }: { minPrice?: number; maxPrice?: number } = band ? priceBands[band] : {};
  const query: ProductQuery = {
    q, kind: kind ?? (tabKinds.length === 1 ? tabKinds[0] : undefined), minPrice, maxPrice, color: colors.length ? colors : undefined,
    fit: onlyFit ? "only" : sort === "recommended" ? "first" : undefined, sort: sort === "recommended" ? "popular" : sort,
  };
  return {
    q, tab, tabKinds, kind, sizes, colors, band, onlyFit, sort, firstSort, query,
    /** 서버가 찾지 못하는 조건이 있으면 모두 받아서 화면에서 고른다. */
    picksHere: sizes.length > 0 || (!q && tab === "bottom" && !kind),
  };
}

const letters = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "2XL", "3XL", "4XL"];
/** 판매자가 적은 이름이라 글자, 숫자, 그 밖의 이름이 섞여 있다. 글자, 숫자, 나머지 차례로 작은 것부터 놓는다. */
export function sortedSizes(sizes: Size[]): Size[] {
  const rank = (size: Size) => { const at = letters.indexOf(size.toUpperCase()); return at >= 0 ? at : /^\d/.test(size) ? 100 + parseFloat(size) : 100_000; };
  return [...new Set(sizes)].sort((a, b) => rank(a) - rank(b) || a.localeCompare(b, "ko"));
}
