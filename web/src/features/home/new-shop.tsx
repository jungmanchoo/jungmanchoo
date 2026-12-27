"use client";
import { SERVER } from "@/api/server";
import { ProductPicture } from "@/features/catalog/product-card";
import { sampleProducts } from "@/features/catalog/sample-products";
import { useLife } from "@/features/shell/life-store";

/** 연습용으로 지어낸 가게 이름. 서버에 연결하면 실제 가게처럼 보이지 않게 이름을 적지 않는다. */
export const newShopName = SERVER ? "새 가게" : "하루니트";
export const newShopPlaces = ["홈 맨 위 배너", "홈 신규 입점", "신상품 목록"] as const;
export const newShopPeriods = ["3일", "1주", "2주", "한 달"] as const;

/** 운영자가 고른 자리와 기간. 고르기 전에는 null이다. */
export function useNewShop() {
  const saved = useLife((state) => state.marks.newShop);
  if (!saved) return null;
  const [place, period] = saved.split("|");
  return { place, period };
}

export const NewShopPicture = ({ className }: { className?: string }) => <ProductPicture product={sampleProducts.find(({ id }) => id === "knit")!} className={className} />;

export const NewShopStrip = () => (
  <div className="flex min-h-36 items-center justify-between rounded-2xl bg-[#ffdce5] px-8"><b className="text-3xl font-black">{newShopName}</b><NewShopPicture className="h-32 w-28" /></div>
);
