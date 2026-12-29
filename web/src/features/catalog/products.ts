"use client";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { SERVER } from "@/api/server";
import { sellingOf, useSellingListings, useWork } from "@/features/seller/work-store";
import type { Member } from "@/features/shell/shop-store";
import type { Product } from "./catalog-types";
import { moreProducts, moreReviews } from "./more-products";
import { type Review, sampleProducts, sampleReviews } from "./sample-products";

// 연습 옷의 브랜드는 지어낸 이름이다. 서버에 연결하면 실제 브랜드와 섞여 보이지 않게 비워 둔다.
const everyProduct = [...sampleProducts, ...moreProducts].map((product) => (SERVER ? { ...product, brand: "" } : product));
/** 연습 상품에 달린 연습 후기 */
export const reviewsOf = (productId: string): Review[] => sampleReviews[productId] ?? moreReviews[productId] ?? [];

/** "내 몸에 맞는 옷" 단추는 옷을 모두 한 번에 받는다. 지금 옷 수보다 넉넉해야 옷장의 옷이 밀려나지 않는다. */
const KEEP_COUNT = 300;
/** 서버에서 받은 상품. 옷장과 껄룩이처럼 번호만 아는 화면이 다시 묻지 않고 찾는다. */
const useReceived = create<{ products: Product[] }>()(persist(() => ({ products: [] as Product[] }), { name: "takealook-products-v1", storage: createJSONStorage(() => localStorage) }));
export function keepProducts(products: Product[]) {
  const fresh = [...new Map(products.map((product) => [product.id, product])).values()];
  if (fresh.length > 0) useReceived.setState((state) => ({ products: [...fresh, ...state.products.filter(({ id }) => !fresh.some((product) => product.id === id))].slice(0, KEEP_COUNT) }));
}

/** 상세 화면에서 보여 줄 그림. 옷을 입은 모습이나 상품 사진 */
export type ProductView = "fit" | "picture";
let opened: { product: Product; view?: ProductView } | null = null;
/** 카드를 눌러 연 상품과 카드에 보이던 그림. 상세 화면이 같은 그림으로 시작하고, 서버의 답을 기다리는 동안 이 상품을 먼저 보여 준다. */
export const openProduct = (product: Product, view: ProductView) => { opened = { product, view }; };
export const openedProduct = (id: string) => (opened?.product.id === id ? opened : undefined);
/** 카드에 보이던 그림은 카드를 눌러 들어온 그 한 번에만 쓴다. */
export const forgetOpenedView = () => { delete opened?.view; };

/** 화면 밖(연습 서버)에서 쓰는, 지금 살 수 있는 옷 모두 */
export const allProducts = (): Product[] => SERVER ? useReceived.getState().products : [...sellingOf(useWork.getState().listings), ...everyProduct];

/** 지금 살 수 있는 옷 모두. 운영자가 방금 승인한 옷이 앞에 온다. */
export function useProducts(): Product[] {
  const received = useReceived((state) => state.products);
  const listings = useSellingListings();
  return SERVER ? received : [...listings, ...everyProduct];
}

/** 손님의 성별에 권할 수 있는 옷인지. 성별을 모르는 옷은 서버의 목록처럼 남긴다. */
export const isForSex = ({ gender }: Product, sex?: Member["info"]["sex"]) => !sex || !gender || gender === "unisex" || gender === sex;

/** 장바구니에 담을 수 있는 옷인지. 서버에 연결하면 옷장의 연습 옷은 담을 수 없다. */
export const canBuy = (id: string) => !SERVER || useReceived.getState().products.some((product) => product.id === id);

/** 장바구니와 옷장에 담긴 옷은 판매가 멈춰도 보여야 해서 상태를 가리지 않고 찾는다. */
export const findProduct = (id: string): Product | undefined =>
  everyProduct.find((product) => product.id === id) ?? useReceived.getState().products.find((product) => product.id === id) ?? useWork.getState().listings.find((listing) => listing.id === id)?.product;
