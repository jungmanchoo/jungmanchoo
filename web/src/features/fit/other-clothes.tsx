"use client";
import { X } from "lucide-react";
import { type RefObject, useEffect, useState } from "react";
import { useWishes } from "@/api/queries";
import { ProductPicture } from "@/features/catalog/product-card";
import { useOwned } from "@/features/closet/use-owned";
import { useLife } from "@/features/shell/life-store";
import { type Member, type Slot, slotOf, useShop } from "@/features/shell/shop-store";
import type { Garment3d } from "./dress-up";
import { bestFit } from "./fit-rules";
import { useWearables } from "./fitting-list";

type Worn = { top: Garment3d | null; bottom: Garment3d | null };

/** 입은 옷의 작은 사진 오른쪽 위에 겹치는 벗기 단추. 사진을 가리지 않게 작게 그리고, 누르는 자리만 넓게 둔다. */
export const TakeOff = ({ name, disabled, onClick }: { name: string; disabled?: boolean; onClick: () => void }) => (
  <button type="button" aria-label={`${name} 벗기`} title="벗기" disabled={disabled} onClick={onClick} className="absolute right-0 top-0 grid size-11 place-items-start justify-end p-1"><span className="grid size-6 place-items-center rounded-full border-2 border-ink bg-white"><X aria-hidden size={14} strokeWidth={3} /></span></button>
);

/**
 * 웹캠 화면 아래에서 다른 옷으로 바로 갈아입는 줄. 옷장에서 온 손님에게만 보인다.
 * 지금 아바타의 몸에 입혀 둔 옷만 나온다. 찜한 옷, 가진 옷, 룩북에 저장한 옷, 최근 본 옷을 차례로 앞에 두고 어느 것인지 적는다. 맞춤 추천을 끈 손님에게는 순서를 바꾸지 않는다. 하의와 함께 입은 상의는 ×로 벗는다. 3D 화면은 하의가 없으면 바탕 바지를 입혀서 하의에는 ×를 두지 않는다. 누르면 화면을 새로 열지 않고 옷만 바꾸고(webcam_tryon.html이 item을 받는다), 옷장에도 입혀 둔다. 사이즈는 손님에게 맞는 것이고, 그 사이즈가 없으면 만들어 둔 첫 사이즈다.
 */
export function OtherClothes({ member, bodyId, first, frame }: { member: Member; bodyId: string; first: Worn; frame: RefObject<HTMLIFrameElement | null> }) {
  const { items } = useWearables(member);
  const { wear, recent, personalized } = useShop();
  const { data: wishes } = useWishes();
  const { owned } = useOwned();
  const looks = useLife((state) => state.looks);
  const sources: [string, string[]][] = personalized ? [
    ["찜한 옷", (wishes ?? []).map(({ id }) => id)], ["가진 옷", owned.map(({ productId }) => productId)],
    ["룩북", looks.filter(({ id }) => id !== "look1").flatMap(({ outfit }) => Object.values(outfit).flatMap((choice) => choice?.productId ?? []))], ["최근 본 옷", recent],
  ] : [];
  /** 어느 목록에 있는 옷인지. 없으면 -1 */
  const placeIn = (id: string) => sources.findIndex(([, ids]) => ids.includes(id));
  const [worn, setWorn] = useState(first);
  const [isChanging, setIsChanging] = useState(false);
  useEffect(() => {
    const listen = ({ origin, source, data }: MessageEvent) => { if (origin === window.location.origin && source === frame.current?.contentWindow && data?.dressed) setIsChanging(false); };
    window.addEventListener("message", listen);
    return () => window.removeEventListener("message", listen);
  }, [frame]);
  const rank = (id: string) => { const at = placeIn(id); return at < 0 ? sources.length : at; };
  const mine = items.filter(({ fitting }) => fitting.body.id === bodyId).toSorted((a, b) => rank(a.product.id) - rank(b.product.id));
  const rows = ([["상의", "top"], ["하의", "bottom"]] as const).map(([label, part]) => ({ label, part, clothes: mine.filter(({ product }) => (slotOf(product.kind) === "bottom") === (part === "bottom")) })).filter(({ clothes }) => clothes.length > 0);
  if (rows.length === 0) return null;
  const dress = (next: Worn) => {
    const main = next.top ?? next.bottom!;
    setWorn(next);
    setIsChanging(true);
    frame.current?.contentWindow?.postMessage({ item: { id: main.garment, size: main.size, ...(next.top && next.bottom && { other: next.bottom.garment, os: next.bottom.size }) } }, window.location.origin);
  };
  const takeOffTop = () => { dress({ ...worn, top: null }); wear("top", null); wear("outer", null); };
  const change = (part: keyof Worn, { product, fitting: { garment } }: (typeof mine)[number]) => {
    const best = bestFit(member.body, product, member.preference).garment.size;
    const size = garment.sizes.has(best) ? best : [...garment.sizes.keys()][0];
    dress({ ...worn, [part]: { garment: garment.id, size: garment.sizes.get(size)! } });
    const slot: Slot = slotOf(product.kind);
    // 웹캠 화면은 윗옷을 한 벌만 입힌다. 옷장에서도 새로 고른 옷이 보이게 다른 윗옷은 벗긴다.
    if (part === "top") wear(slot === "outer" ? "top" : "outer", null);
    wear(slot, { productId: product.id, size, colorName: product.colors[0].name, hemCutCm: 0 });
  };
  return (
    <section aria-label="다른 옷으로 갈아입기" className="mt-3">
      <h2 className="font-bold">다른 옷으로 갈아입기 <span role="status" className="font-medium text-stone-600">{isChanging && "갈아입는 중"}</span></h2>
      <div className="no-bar mt-2 flex gap-5 overflow-x-auto pb-1">{rows.map(({ label, part, clothes }) => (
        <div key={part} role="group" aria-label={label} className="flex shrink-0 items-center gap-2">
          <b className="text-[15px] text-stone-600">{label}</b>
          {clothes.map((item) => (
            <div key={item.product.id} className="relative"><button type="button" aria-pressed={worn[part]?.garment === item.fitting.garment.id} disabled={isChanging || worn[part]?.garment === item.fitting.garment.id} onClick={() => change(part, item)}
              className="w-24 rounded-xl border-2 border-stone-200 p-1.5 text-center text-sm font-medium hover:border-ink aria-pressed:border-ink aria-pressed:bg-sunlight aria-pressed:font-bold">
              <ProductPicture product={item.product} className="mx-auto h-14 w-full" /><span className="mt-1 block truncate">{item.product.name}</span><span className="block text-xs font-medium text-stone-600">{sources[placeIn(item.product.id)]?.[0] ?? "입어 볼 옷"}</span>
            </button>
            {part === "top" && worn.bottom && worn.top?.garment === item.fitting.garment.id && <TakeOff name={item.product.name} disabled={isChanging} onClick={takeOffTop} />}</div>
          ))}
        </div>
      ))}</div>
    </section>
  );
}
