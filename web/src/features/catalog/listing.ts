import type { GarmentKind, Product } from "./catalog-types";
import { SERVER } from "@/api/server";
import { fakeNumber } from "@/features/shell/life-store";

export const kindNames: Record<GarmentKind, string> = { pants: "바지", skirt: "스커트", top: "상의", outer: "아우터", dress: "원피스" };
/** 검색할 때 찾는 말. 메뉴와 다르게 부르는 이름도 알아듣는다. 쇼핑몰 서버의 표(api/src/products/product-query.ts)와 같게 둔다. */
export const kindWords: Record<GarmentKind, string> = { ...kindNames, skirt: "스커트 치마", outer: "아우터 겉옷" };
/** 메뉴에 보이는 종류. 원피스는 메뉴 그림과 핏 식이 없어서 전체 상품에서만 보인다. */
export const kinds: GarmentKind[] = ["pants", "skirt", "top", "outer"];

/* 피팅 수는 서버가 세기 전까지 지어낸 값. 판 수보다 늘 많다. */
export const fittingCount = ({ id, soldCount }: Product) => Math.round(soldCount * (fakeNumber(`${id}fitting`, 20, 90) / 10));

/** 인기순은 입어 본 수와 팔린 수를 함께 본다. 한 벌 팔린 것을 네 번 입어 본 것만큼 친다. */
export const sorts = {
  popular: { label: "인기순", compare: (a: Product, b: Product) => fittingCount(b) + b.soldCount * 4 - fittingCount(a) - a.soldCount * 4 },
  fitting: { label: "피팅 많은순", compare: (a: Product, b: Product) => fittingCount(b) - fittingCount(a) },
  sold: { label: "판매 많은순", compare: (a: Product, b: Product) => b.soldCount - a.soldCount },
  review: { label: "후기 많은순", compare: (a: Product, b: Product) => b.reviewCount - a.reviewCount || b.soldCount - a.soldCount },
  star: { label: "별점 높은순", compare: (a: Product, b: Product) => (b.starAverage ?? 0) - (a.starAverage ?? 0) || b.reviewCount - a.reviewCount },
  new: { label: "신상품순", compare: (a: Product, b: Product) => b.createdAt.localeCompare(a.createdAt) },
  cheap: { label: "낮은 가격순", compare: (a: Product, b: Product) => a.salePrice - b.salePrice },
  expensive: { label: "높은 가격순", compare: (a: Product, b: Product) => b.salePrice - a.salePrice },
  sale: { label: "할인율순", compare: (a: Product, b: Product) => b.salePercent - a.salePercent },
};
export type Sort = keyof typeof sorts;
/** 고를 수 있는 순서. 입어 본 수는 서버가 아직 세지 않는다. */
export const sortKeys = (Object.keys(sorts) as Sort[]).filter((key) => !SERVER || key !== "fitting");
export const sorted = (products: Product[], sort: Sort) => [...products].sort(sorts[sort].compare);

/** 주소가 "/list/이름"인 목록들 */
export const lists: Record<string, { title: string; sort: Sort; kind?: GarmentKind; isRanking?: boolean; onlySale?: boolean }> = {
  all: { title: "전체 상품", sort: "popular" },
  new: { title: "신상품", sort: "new" },
  ranking: { title: "랭킹", sort: "popular", isRanking: true },
  sale: { title: "세일", sort: "sale", onlySale: true },
  ...Object.fromEntries(kinds.map((kind) => [kind, { title: kindNames[kind], sort: "popular" as const, kind }])),
};
