"use client";
import type { Size } from "@/features/catalog/catalog-types";
import { type Order, useShop } from "@/features/shell/shop-store";
import type { Listing, ReturnRequest } from "./seller-types";
import { useWork } from "./work-store";

/** 이만큼 이하로 남으면 판매자의 할 일에 올린다. 임시로 정한 값이다. */
export const LOW_STOCK = 3;
export type StockCell = { size: Size; colorIndex: number; colorName: string; left: number; used: number };

/** 올린 재고에서 팔린 옷을 빼고, 반품으로 돌아온 옷을 더한다. 판매자가 취소한 옷은 팔 옷이 없던 것이라 재고에 되돌리지 않는다. */
export function stockCells(listing: Listing, orders: Order[], returns: ReturnRequest[]): StockCell[] {
  const lines = [
    ...orders.flatMap(({ canceled, lines, refused }) => (canceled ? lines.filter(({ id }) => refused?.some(({ lineIds }) => lineIds.includes(id))) : lines)).map((line) => ({ line, sign: 1 })),
    ...returns.filter((item) => item.status === "accepted").map(({ line }) => ({ line, sign: -1 })),
  ].filter(({ line }) => line.productId === listing.id);
  return listing.draft.rows.flatMap((row) =>
    listing.draft.colors.map(({ name }, colorIndex) => {
      const used = lines.filter(({ line }) => line.size === row.size && line.colorName === name).reduce((sum, { line, sign }) => sum + line.quantity * sign, 0);
      return { size: row.size, colorIndex, colorName: name, used, left: Math.max(0, Number(row.stock[colorIndex]) - used) };
    }),
  );
}

/** 품절과 얼마 안 남은 모습을 보려고 정해 둔 예시 재고 */
const sampleStock: Record<string, number> = { "vneck:L": 0, "vneck:XL": 0, "knit:M": 2, "pleats-skirt:S": 0, "long-coat:M": 3, "crop-jacket:S": 0 };

/** 남은 재고. 재고를 모르는 예시 상품이면 null */
export function stockLeftOf(productId: string, size: Size, colorName: string): number | null {
  const { listings, returns } = useWork.getState();
  const listing = listings.find((item) => item.id === productId);
  if (!listing) return sampleStock[`${productId}:${size}`] ?? null;
  return stockCells(listing, useShop.getState().orders, returns).find((cell) => cell.size === size && cell.colorName === colorName)?.left ?? 0;
}
