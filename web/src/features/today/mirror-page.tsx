"use client";
import { Camera, Sparkles } from "lucide-react";
import { useState } from "react";
import { ProductPicture } from "@/features/catalog/product-card";
import { findProduct } from "@/features/catalog/products";
import { showLooklog } from "@/features/community/looklog";
import { ArView } from "@/features/fit/ar-view";
import type { Outfit } from "@/features/shell/life-store";
import { bestChoice, MemberOnly, Tag } from "@/features/shell/parts";
import { type Member, type Slot, slotOf, useShop } from "@/features/shell/shop-store";
import { Button, ButtonLink } from "@/features/shell/ui";

const ids = ["slacks", "wide-denim", "tapered", "knit", "oxford", "shirt-jacket", "long-coat"];

function Mirror({ member }: { member: Member }) {
  const { wearing, wear } = useShop();
  const [outfit, setOutfit] = useState<Outfit>(wearing.bottom ? wearing : { bottom: bestChoice(member, "slacks"), top: bestChoice(member, "knit") });
  const [isFine, setIsFine] = useState(false);
  const [shots, setShots] = useState(0);
  const wearShot = () => (["outer", "top", "bottom"] as Slot[]).forEach((slot) => wear(slot, outfit[slot] ?? null));
  return (
    <div className="bg-ink text-white">
      <div className="wrap grid grid-cols-[minmax(0,1fr)] gap-6 py-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="relative overflow-hidden rounded-3xl border-4 border-stone-600 bg-gradient-to-b from-[#4a5560] to-[#20262b]">
          <div className="absolute left-7 top-7 z-10 flex gap-2"><Tag tone="alert">카메라</Tag>{isFine && <Tag tone="sun">고화질</Tag>}</div>
          <ArView body={member.body} outfit={outfit} label="거울에 비친 모습" className="h-[clamp(430px,70vh,720px)]" />
        </div>
        <div>
          <h1 className="title">거울로 보기</h1>
          <ul className="no-bar mt-5 flex gap-2 overflow-x-auto lg:grid lg:grid-cols-3">
            {ids.map((id) => {
              const product = findProduct(id)!;
              const slot = slotOf(product.kind);
              const on = outfit[slot]?.productId === id;
              return <li key={id}><button type="button" aria-label={product.name} aria-pressed={on} onClick={() => setOutfit({ ...outfit, [slot]: on ? undefined : bestChoice(member, id) })} className="w-22 rounded-xl border-3 border-transparent bg-white p-1.5 aria-pressed:border-sun lg:w-full"><ProductPicture product={product} className="h-24 w-full" /></button></li>;
            })}
          </ul>
          <div className="mt-6 grid gap-3">{showLooklog && <Button tone="yellow" className="text-ink" onClick={() => setShots(shots + 1)}><Camera size={21} />사진 남기기{shots > 0 && ` ${shots}`}</Button>}<Button tone="line" className="text-ink" aria-pressed={isFine} onClick={() => setIsFine(!isFine)}><Sparkles size={20} />{isFine ? "바로 움직이게 보기" : "고화질로 보기"}</Button>{shots > 0 && <ButtonLink href="/community/new" onClick={wearShot} tone="line" className="text-ink">찍은 모습 자랑하기</ButtonLink>}</div>
        </div>
      </div>
    </div>
  );
}
export const MirrorPage = () => <MemberOnly needsBody path="/mirror">{(member) => <Mirror member={member} />}</MemberOnly>;
