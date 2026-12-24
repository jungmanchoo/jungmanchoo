import type { GarmentKind, Product } from "./catalog-types";
import { fakeNumber } from "@/features/shell/life-store";
import { salePrice } from "./sample-products";

export const kindNames: Record<GarmentKind, string> = { pants: "바지", skirt: "치마", top: "상의", outer: "겉옷" };
export const kinds = Object.keys(kindNames) as GarmentKind[];

/* 피팅 수는 서버가 세기 전까지 지어낸 값. 판 수보다 늘 많다. */
export const fittingCount = ({ id, soldCount }: Product) => Math.round(soldCount * (fakeNumber(`${id}fitting`, 20, 90) / 10));
const starsOf = ({ reviews }: Product) => (reviews.length ? reviews.reduce((sum, { stars }) => sum + stars, 0) / reviews.length : 0);

/** 인기순은 입어 본 수와 팔린 수를 함께 본다. 한 벌 팔린 것을 네 번 입어 본 것만큼 친다. */
export const sorts = {
  popular: { label: "인기순", compare: (a: Product, b: Product) => fittingCount(b) + b.soldCount * 4 - fittingCount(a) - a.soldCount * 4 },
  fitting: { label: "피팅 많은순", compare: (a: Product, b: Product) => fittingCount(b) - fittingCount(a) },
  sold: { label: "판매 많은순", compare: (a: Product, b: Product) => b.soldCount - a.soldCount },
  review: { label: "후기 많은순", compare: (a: Product, b: Product) => b.reviews.length - a.reviews.length || b.soldCount - a.soldCount },
  star: { label: "별점 높은순", compare: (a: Product, b: Product) => starsOf(b) - starsOf(a) || b.reviews.length - a.reviews.length },
  new: { label: "신상품순", compare: (a: Product, b: Product) => a.daysAgo - b.daysAgo },
  cheap: { label: "낮은 가격순", compare: (a: Product, b: Product) => salePrice(a) - salePrice(b) },
  expensive: { label: "높은 가격순", compare: (a: Product, b: Product) => salePrice(b) - salePrice(a) },
  sale: { label: "할인율순", compare: (a: Product, b: Product) => b.salePercent - a.salePercent },
};
export type Sort = keyof typeof sorts;
export const sorted = (products: Product[], sort: Sort) => [...products].sort(sorts[sort].compare);

/** 주소가 "/list/이름"인 목록들 */
export const lists: Record<string, { title: string; sort: Sort; kind?: GarmentKind; isRanking?: boolean; onlySale?: boolean }> = {
  all: { title: "전체 상품", sort: "popular" },
  new: { title: "신상품", sort: "new" },
  ranking: { title: "랭킹", sort: "popular", isRanking: true },
  sale: { title: "세일", sort: "sale", onlySale: true },
  ...Object.fromEntries(kinds.map((kind) => [kind, { title: kindNames[kind], sort: "popular" as const, kind }])),
};
