"use client";
import { useRef, useState } from "react";
import { ProductPicture } from "@/features/catalog/product-card";
import { useShop } from "@/features/shell/shop-store";
import { ButtonLink } from "@/features/shell/ui";
import { type AvatarGroup, AvatarView } from "./avatar-view";
import { pairWith } from "./dress-up";
import { bestFit } from "./fit-rules";
import { useLists, type Wearable } from "./fitting-list";

/** 천이 찰랑여서 움직임이 잘 보이는 옷부터 세운다. */
const order = ["skirt", "dress", "top", "outer", "pants"];

/** 3D 옷을 입은 마네킹이 걸어 나오는 무대. 옆의 옷을 누르면 옷본 조각이 몸에 붙는 모습부터 보여 준다. */
export function Stage({ items }: { items: Wearable[] }) {
  const group = useRef<AvatarGroup>({ frames: new Set(), turned: null });
  const { member, wearing } = useShop();
  const lists = useLists().data;
  const [picked, setPicked] = useState<string | null>(null);
  const [isAlone, setIsAlone] = useState(false);
  const sorted = items.toSorted((a, b) => order.indexOf(a.product.kind) - order.indexOf(b.product.kind));
  const now = sorted.find(({ product }) => product.id === picked) ?? sorted[0];
  if (!now || !lists) return null;
  const { product, fitting: { body, garment } } = now;
  // 손님에게 맞는 사이즈의 3D가 있으면 그 사이즈를, 없으면 만들어 둔 첫 사이즈를 입힌다.
  const best = member ? garment.sizes.get(bestFit(member.body, product, member.preference).garment.size) : undefined;
  const own = { garment: garment.id, size: best ?? [...garment.sizes.values()][0] };
  const other = isAlone ? null : pairWith(lists, body.id, garment.id, wearing);
  const isBottom = product.kind === "pants" || product.kind === "skirt";
  const worn = !other ? own : isBottom ? { garment: other.garment, size: other.size, lower: own } : { ...own, lower: other };
  return (
    <section aria-label="3D 무대" className="mt-6 grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div data-clerk-avoid className="overflow-hidden rounded-2xl bg-linear-to-b from-[#77797f] via-[#c4c5c9] to-[#f1f1f3]">
        <AvatarView key={body.id} bodyId={body.id} wearing={worn} isStage onPairFail={other ? () => setIsAlone(true) : undefined} label={`${product.name}, 입고 걷는 3D 마네킹`} group={group} className="h-[clamp(420px,66vh,720px)] w-full" />
      </div>
      <div className="min-w-0">
        <p className="text-xl font-bold">{product.name}</p>
        <ButtonLink href={`/products/${product.id}`} className="mt-3 w-full">상품 보기</ButtonLink>
        <div role="group" aria-label="무대에 세울 옷" className="no-bar mt-4 flex gap-2 overflow-x-auto lg:grid lg:max-h-[52vh] lg:grid-cols-3 lg:overflow-y-auto">
          {sorted.map(({ product: item }) => (
            <button key={item.id} type="button" aria-label={item.name} aria-pressed={item.id === product.id} onClick={() => { setIsAlone(false); setPicked(item.id); }}
              className="aspect-3/4 w-20 shrink-0 overflow-hidden rounded-xl border-2 border-transparent bg-stone-100 aria-pressed:border-ink lg:w-auto">
              <ProductPicture product={item} className="size-full" />
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
