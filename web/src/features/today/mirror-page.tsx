"use client";
import Link from "next/link";
import { ProductPicture } from "@/features/catalog/product-card";
import { bestFit, fitLabel } from "@/features/fit/fit-rules";
import { cameraHref } from "@/features/fit/fitting-link";
import { useWearables, type Wearable } from "@/features/fit/fitting-list";
import { LoadFailed, ProductsLoading } from "@/features/shell/loading";
import { MemberOnly } from "@/features/shell/parts";
import type { Member } from "@/features/shell/shop-store";
import { ButtonLink, Empty } from "@/features/shell/ui";

/** 상품 목록의 카드와 같은 모양이고, 누르면 피팅룸이 열린다. */
function WearCard({ item, member }: { item: Wearable; member: Member }) {
  const { product, fitting: { garment } } = item;
  const best = bestFit(member.body, product, member.preference);
  // 맞는 사이즈를 3D로 만들지 않았으면 만들어 둔 사이즈를 입히고, 맞는다고 하지 않는다.
  const isBest = best.known && best.wearable && garment.sizes.has(best.garment.size);
  const size = isBest ? best.garment.size : [...garment.sizes.keys()][0];
  return (
    <Link href={cameraHref(item, size)} className="press-card group block min-w-0 rounded-xl">
      <div className="relative aspect-[4/5] overflow-hidden rounded-xl bg-[#f1efec] p-5 has-[img]:p-0"><ProductPicture product={product} className="size-full object-cover! transition-transform duration-300 group-hover:scale-[1.04]" /></div>
      <p className="mt-3 text-[15px] text-stone-600">{product.brand}</p>
      <h2 className="text-[17px] font-medium">{product.name}</h2>
      <span className={`mt-2 inline-block rounded-md px-2.5 py-0.5 text-[15px] font-bold ${isBest ? "bg-ink text-white" : "border border-stone-400 text-stone-600"}`}>{isBest ? fitLabel(best) : `${size} 사이즈로 입어 봐요`}</span>
    </Link>
  );
}

function Mirror({ member, productId }: { member: Member; productId: string | null }) {
  const { items, hasLists, isPending, error, retry } = useWearables(member);
  const asked = items.find(({ product }) => product.id === productId);
  // 상품 화면에서 보던 옷이 있으면 맨 앞에 둔다.
  const shown = asked ? [asked, ...items.filter((item) => item !== asked)] : items;
  return (
    <div className="wrap pt-6 lg:pt-10">
      <h1 className="title">3D 피팅룸</h1>
      <p className="mb-7 mt-2 text-lg text-stone-600">옷을 고르면 카메라가 켜지고, 아바타가 그 옷을 입고 내 동작을 따라 해요. 내 몸에 직접 입어 볼 수도 있어요. 카메라 영상은 서버로 보내지 않아요.</p>
      {isPending ? <ProductsLoading count={8} />
        : shown.length > 0 ? <>
          {productId && !asked && !error && <p role="status" className="mb-6 rounded-xl bg-stone-100 px-4 py-3 font-bold">보던 옷은 아직 입혀 볼 수 없어요. 아래 옷은 지금 입어 볼 수 있어요.</p>}
          <ul className="grid grid-cols-2 gap-x-4 gap-y-9 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-5">{shown.map((item) => <li key={item.product.id}><WearCard item={item} member={member} /></li>)}</ul>
        </>
        : error ? <LoadFailed what="입어 볼 옷을" error={error} onRetry={retry} />
        : <Empty title={hasLists ? "내 체형에 입혀 볼 옷이 아직 없어요" : "지금은 카메라로 입어 볼 수 없어요"}><ButtonLink href={productId ? `/products/${productId}` : "/list/all"}>{productId ? "상품으로 돌아가기" : "옷 구경하기"}</ButtonLink></Empty>}
    </div>
  );
}

export const MirrorPage = ({ productId }: { productId: string | null }) => (
  <MemberOnly needsBody path={productId ? `/mirror?product=${productId}` : "/mirror"}>{(member) => <Mirror member={member} productId={productId} />}</MemberOnly>
);
