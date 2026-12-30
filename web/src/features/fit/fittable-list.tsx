"use client";
import { useSearchParams } from "next/navigation";
import { ClerkPanic } from "@/features/clerk/clerk-face";
import type { GarmentKind } from "@/features/catalog/catalog-types";
import { kindNames, kinds } from "@/features/catalog/listing";
import { ProductGrid } from "@/features/catalog/product-card";
import { replaceQuery } from "@/features/shell/address";
import { LoadFailed, ProductsLoading } from "@/features/shell/loading";
import { usePlace } from "@/features/shell/place";
import { useShop } from "@/features/shell/shop-store";
import { ButtonLink, Empty } from "@/features/shell/ui";
import { useWearables } from "./fitting-list";
import { Stage } from "./stage";

/**
 * 3D로 입어 볼 수 있는 옷만 모은 목록(/list/3d). 여기서 연 상품에는 "아직 3D로 입혀 볼 수 없어요"가 나오지 않는다.
 * 체형을 넣은 손님에게는 그 체형에 입혀 볼 수 있는 옷만, 넣지 않은 손님에게는 3D로 만든 옷을 모두 보여 준다.
 */
export function FittableList() {
  usePlace();
  const params = useSearchParams();
  const { member } = useShop();
  const { items, isPending, error, retry } = useWearables(member);
  const made = kinds.filter((kind) => items.some(({ product }) => product.kind === kind));
  const asked = params.get("kind"), kind = made.find((item) => item === asked) ?? null;
  const products = items.map(({ product }) => product).filter((product) => !kind || product.kind === kind).toSorted((a, b) => b.soldCount - a.soldCount);
  const setKind = (next: GarmentKind | null) => { const query = new URLSearchParams(params); if (next) query.set("kind", next); else query.delete("kind"); replaceQuery(query); };
  return (
    <div className="wrap pt-8 lg:pt-10">
      <h1 className="title">3D로 입어 보기</h1>
      <Stage items={items} />
      {made.length > 1 && <div role="group" aria-label="종류" className="no-bar -mx-4 mt-5 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:px-0">
        {[null, ...made].map((item) => (
          <button key={item ?? "all"} type="button" aria-pressed={kind === item} onClick={() => setKind(item)}
            className="min-h-11 shrink-0 rounded-full border border-stone-300 bg-white px-5 font-medium hover:bg-stone-100 aria-pressed:bg-ink aria-pressed:font-bold aria-pressed:text-white">
            {item ? kindNames[item] : "전체"}
          </button>
        ))}
      </div>}
      <div className="mt-6">
        {isPending ? <ProductsLoading count={8} />
          : products.length > 0 ? <><p aria-live="polite" className="mb-4 text-lg">옷 <b className="tabular-nums">{products.length}</b>벌</p><ProductGrid products={products} /></>
          : error ? <LoadFailed what="옷을" error={error} onRetry={retry} />
          : <Empty picture={<ClerkPanic className="w-52 sm:w-60" />} title={member ? "내 체형에 입혀 볼 옷이 아직 없어요" : "3D로 입어 볼 옷이 아직 없어요"}><ButtonLink href="/list/all">전체보기</ButtonLink></Empty>}
      </div>
    </div>
  );
}
