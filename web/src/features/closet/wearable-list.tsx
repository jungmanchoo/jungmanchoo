"use client";
import { useState } from "react";
import type { Product } from "@/features/catalog/catalog-types";
import { ProductPicture } from "@/features/catalog/product-card";
import { bestFit, fitLabel } from "@/features/fit/fit-rules";
import { useWearables } from "@/features/fit/fitting-list";
import { sceneOf } from "@/features/fit/scene";
import type { Outfit } from "@/features/shell/life-store";
import { LoadFailed } from "@/features/shell/loading";
import { type Choice, type Member, type Slot, slotOf } from "@/features/shell/shop-store";

/**
 * 손님의 체형에 3D로 입혀 볼 수 있는 옷. like와 비슷한 옷, 내 체형에 맞는 옷, 그 밖의 옷으로 나눈다. 누르면 아바타가 입는다.
 * 비슷한 옷은 종류가 같은 옷이고, 입을 곳(scene.ts)까지 같은 옷을 앞에 둔다. 옷을 갈아입어도 줄이 뒤바뀌지 않게 like는 목록을 열 때의 것을 쓴다.
 */
export function WearableList({ member, wearing, like, onWear }: { member: Member; wearing: Outfit; like?: Product | null; onWear: (choice: Choice | null, slot: Slot) => void }) {
  const { items, isPending, error, retry } = useWearables(member);
  const [base] = useState(like);
  if (isPending) return <p role="status" className="py-8 text-center text-stone-600">입어 볼 옷을 찾는 중</p>;
  if (error && items.length === 0) return <div className="mt-3"><LoadFailed what="입어 볼 옷을" error={error} onRetry={retry} /></div>;
  if (items.length === 0) return <p className="py-8 text-center text-stone-600">내 체형에 입혀 볼 옷이 아직 없어요.</p>;
  const rows = items.map(({ product, fitting: { garment } }) => {
    const best = bestFit(member.body, product, member.preference);
    // 맞는 사이즈를 3D로 만들지 않았으면 만들어 둔 사이즈를 입히고, 맞는다고 하지 않는다.
    const isBest = best.known && best.wearable && garment.sizes.has(best.garment.size);
    return { product, isBest, size: isBest ? best.garment.size : [...garment.sizes.keys()][0], note: isBest ? fitLabel(best) : null };
  });
  type Row = (typeof rows)[number];
  const isAlike = ({ product }: Row) => !!base && product.id !== base.id && product.kind === base.kind;
  const closeness = ({ product, isBest }: Row) => Number(sceneOf(product) === sceneOf(base!)) * 2 + Number(isBest);
  const groups: [string, Row[]][] = [
    ["비슷한 옷", rows.filter(isAlike).toSorted((a, b) => closeness(b) - closeness(a))],
    ["내 체형에 맞는 옷", rows.filter((row) => !isAlike(row) && row.isBest)],
    ["그 밖의 옷", rows.filter((row) => !isAlike(row) && !row.isBest)],
  ];
  return (
    <div className="mt-3 grid gap-5 lg:max-h-[620px] lg:overflow-y-auto">{groups.filter(([, group]) => group.length > 0).map(([title, group]) => (
      <section key={title} aria-label={title}>
        <h2 className="font-bold">{title}</h2>
        <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-1">{group.map(({ product, size, note }) => {
          const slot = slotOf(product.kind), on = wearing[slot]?.productId === product.id;
          return (
            <li key={product.id}>
              <button type="button" aria-pressed={on} onClick={() => onWear(on ? null : { productId: product.id, size, colorName: product.colors[0].name, hemCutCm: 0 }, slot)}
                className="flex w-full items-center gap-3 rounded-xl border-2 border-stone-200 p-2 text-left hover:border-ink aria-pressed:border-ink aria-pressed:bg-sunlight">
                <span className="h-18 w-15 shrink-0 rounded-lg bg-[#f1efec] p-1"><ProductPicture product={product} className="size-full" /></span>
                <span className="min-w-0"><b className="block leading-snug">{product.name}</b><span className="text-[15px] text-stone-600">{note ?? `${size} 사이즈로 입어 봐요`}</span></span>
              </button>
            </li>
          );
        })}</ul>
      </section>
    ))}</div>
  );
}
