"use client";
import { sellingOf, useSellingListings, useWork } from "@/features/seller/work-store";
import type { Product } from "./catalog-types";
import { moreProducts, moreReviews } from "./more-products";
import { type Review, sampleProducts, sampleReviews } from "./sample-products";

const everyProduct = [...sampleProducts, ...moreProducts];
/** 연습 상품에 달린 연습 후기 */
export const reviewsOf = (productId: string): Review[] => sampleReviews[productId] ?? moreReviews[productId] ?? [];

/** 화면 밖(연습 서버)에서 쓰는, 지금 살 수 있는 옷 모두 */
export const allProducts = (): Product[] => [...sellingOf(useWork.getState().listings), ...everyProduct];

/** 지금 살 수 있는 옷 모두. 운영자가 방금 승인한 옷이 앞에 온다. */
export const useProducts = (): Product[] => [...useSellingListings(), ...everyProduct];

/** 장바구니와 옷장에 담긴 옷은 판매가 멈춰도 보여야 해서 상태를 가리지 않고 찾는다. */
export const findProduct = (id: string): Product | undefined =>
  everyProduct.find((product) => product.id === id) ?? useWork.getState().listings.find((listing) => listing.id === id)?.product;
