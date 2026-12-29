"use client";
import { useState } from "react";
import type { Product } from "@/features/catalog/catalog-types";
import { ProductPicture } from "@/features/catalog/product-card";
import { bestFit, fitLabel } from "@/features/fit/fit-rules";
import { useWearables } from "@/features/fit/fitting-list";
import { isFor, type Room, rooms, sceneOf } from "@/features/fit/scene";
import type { Outfit } from "@/features/shell/life-store";
import { LoadFailed } from "@/features/shell/loading";
import { type Choice, type Member, type Slot, slotOf } from "@/features/shell/shop-store";
import type { Taste } from "@/features/today/looks";
import { suits } from "@/features/today/use-wardrobe";

/** 손님이 고른 옷과, 어떻게 고른 것인지 적는 말. 예: "찜한". 사진으로 등록한 옷은 상품이 아니라서 이름과 종류만 안다. */
export type Liked = { product: Pick<Product, "id" | "brand" | "name" | "kind">; how: string };
/** 한 묶음에 보여 줄 옷의 수. 나머지는 아래 묶음에 나온다. 임시 값 */
const GROUP_MAX = 6;

/**
 * 옷장의 "내 취향 옷". 손님의 체형에 3D로 입혀 볼 수 있는 옷만 나온다. 누르면 아바타가 입는다.
 * 고른 장소(place)에 어울리는 옷, 손님이 고른 옷(liked)과 비슷한 옷, 추구미에 맞는 옷, 체형에 맞는 다른 옷, 그 밖의 옷으로 나누고, 한 옷은 한 번만 나온다.
 * 비슷한 옷은 종류가 같은 옷이고, 입을 곳(scene.ts)까지 같은 옷을 앞에 둔다. 갈아입어도 줄이 뒤바뀌지 않게 liked는 목록을 열 때의 것을 쓴다.
 */
export function WearableList({ member, wearing, liked, taste, place, isReady, onWear }: { member: Member; /** 손님이 고른 장소. 여기에 어울리는 옷을 맨 위에 둔다 */ place: Room | null; wearing: Outfit; liked: Liked[]; taste: Taste | null; /** 아바타를 먼저 받게, 아바타가 나온 다음에 옷을 받는다 */ isReady: boolean; onWear: (choice: Choice | null, slot: Slot) => void }) {
  const { items, isPending, error, retry } = useWearables(member, isReady);
  const [chosen] = useState(liked);
  if (isPending) return <p role="status" className="py-8 text-center text-stone-600">추천할 옷을 찾는 중</p>;
  if (error && items.length === 0) return <div className="mt-3"><LoadFailed what="추천할 옷을" error={error} onRetry={retry} /></div>;
  if (items.length === 0) return <p className="py-8 text-center text-stone-600">내 체형에 입혀 볼 옷이 아직 없어요.</p>;
  const rows = items.map(({ product, fitting: { garment } }) => {
    const best = bestFit(member.body, product, member.preference);
    // 맞는 사이즈를 3D로 만들지 않았으면 만들어 둔 사이즈를 입히고, 맞는다고 하지 않는다.
    const isBest = best.known && best.wearable && garment.sizes.has(best.garment.size);
    const same = chosen.filter((one) => one.product.kind === product.kind);
    const scene = sceneOf(product);
    const near = same.find((one) => scene && sceneOf(one.product) === scene);
    const like = chosen.some((one) => one.product.id === product.id) ? undefined : near ?? same[0];
    return { product, isBest, isNear: !!near, like, size: isBest ? best.garment.size : [...garment.sizes.keys()][0], note: isBest ? fitLabel(best) : null };
  });
  type Row = (typeof rows)[number];
  const used = new Set<string>();
  const take = (found: Row[], max = Infinity) => { const taken = found.filter(({ product }) => !used.has(product.id)).slice(0, max); for (const { product } of taken) used.add(product.id); return taken; };
  const alike = "내가 고른 옷과 비슷한 옷";
  const groups: [string, Row[]][] = [
    ...(place ? [[`${rooms[place]}에 어울리는 옷`, take(rows.filter(({ product }) => isFor(product, place)).toSorted((a, b) => Number(b.isBest) - Number(a.isBest)), GROUP_MAX)] as [string, Row[]]] : []),
    [alike, take(rows.filter(({ like, isBest }) => like && isBest).toSorted((a, b) => Number(b.isNear) - Number(a.isNear)), GROUP_MAX)],
    ["내 추구미에 맞는 옷", take(taste ? rows.filter(({ product, isBest }) => isBest && suits(product, taste)) : [], GROUP_MAX)],
    ["내 체형에 맞는 다른 옷", take(rows.filter(({ isBest }) => isBest))],
    ["그 밖에 입어 볼 수 있는 옷", take(rows)],
  ];
  return (
    <div className="mt-3 grid gap-5 lg:max-h-[620px] lg:overflow-y-auto">{groups.filter(([, group], index) => group.length > 0 || (!!place && index === 0)).map(([title, group]) => (
      <section key={title} aria-label={title}>
        <h2 className="font-bold">{title}</h2>
        {group.length === 0 && <p className="mt-1 text-[15px] text-stone-600">아직 3D로 입어 볼 옷이 없어요.</p>}
        <ul className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-1">{group.map(({ product, size, note, like }) => {
          const slot = slotOf(product.kind), on = wearing[slot]?.productId === product.id;
          return (
            <li key={product.id}>
              <button type="button" aria-pressed={on} onClick={() => onWear(on ? null : { productId: product.id, size, colorName: product.colors[0].name, hemCutCm: 0 }, slot)}
                className="flex w-full items-center gap-3 rounded-xl border-2 border-stone-200 p-2 text-left hover:border-ink aria-pressed:border-ink aria-pressed:bg-sunlight">
                <span className="h-18 w-15 shrink-0 rounded-lg bg-[#f1efec] p-1"><ProductPicture product={product} className="size-full" /></span>
                <span className="min-w-0"><b className="block leading-snug">{product.name}</b><span className="block text-[15px] text-stone-600">{note ?? `${size} 사이즈로 입어 봐요`}</span>{title === alike && like && <span className="line-clamp-2 text-sm text-stone-600">{like.how} {like.product.name} 보고 골랐어요</span>}</span>
              </button>
            </li>
          );
        })}</ul>
      </section>
    ))}</div>
  );
}
