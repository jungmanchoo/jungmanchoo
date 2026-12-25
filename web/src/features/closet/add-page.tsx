"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ProductPicture } from "@/features/catalog/product-card";
import { findProduct } from "@/features/catalog/products";
import { useLife } from "@/features/shell/life-store";
import { bestChoice, MemberOnly, Page } from "@/features/shell/parts";
import { type Member, sameChoice, useShop } from "@/features/shell/shop-store";
import { Button } from "@/features/shell/ui";

const photos = [
  { productId: "oxford", isOurs: true }, { productId: "wide-denim", isOurs: true },
  { productId: "corduroy-3", isOurs: false }, { productId: "knit-4", isOurs: false }, { productId: "long-coat-5", isOurs: false },
];

/** 입던 옷 등록. 우리 상품이면 있는 3D를 쓰고, 아니면 사진으로만 넣는다. */
function Add({ member }: { member: Member }) {
  const router = useRouter();
  const { photoClothes, put } = useLife();
  const [index, setIndex] = useState<number | null>(null);
  const [name, setName] = useState("");
  const picked = index === null ? null : photos[index];
  const product = picked && findProduct(picked.productId)!;
  const save = () => {
    if (!picked || !product) return;
    if (picked.isOurs) useShop.setState((state) => ({ owned: [bestChoice(member, product.id), ...state.owned.filter((item) => !sameChoice(item, bestChoice(member, product.id)))] }));
    else put({ photoClothes: [{ id: crypto.randomUUID(), name: name.trim(), productId: product.id }, ...photoClothes] });
    router.push("/closet");
  };
  return (
    <Page narrow title="내 옷 등록하기" back={{ href: "/closet", label: "내 옷장" }}>
      <h2 className="font-bold">최근 사진</h2>
      <ul className="mt-2 grid grid-cols-3 gap-3 sm:grid-cols-5">{photos.map((photo, at) => <li key={at}><button type="button" aria-label={`옷 사진 ${at + 1}`} aria-pressed={index === at} onClick={() => setIndex(at)} className="w-full rounded-xl border-2 border-stone-300 bg-[#e5dccb] p-2 aria-pressed:border-ink"><ProductPicture product={findProduct(photo.productId)!} className="h-32 w-full" /></button></li>)}</ul>
      {picked && product && <div key={index} className="enter mt-7 rounded-2xl bg-sunlight p-6">
        {picked.isOurs ? <><p className="text-2xl font-black">떼껄룩에 있는 {product.name}네요</p><p className="mt-1 text-lg">바로 입어 볼 수 있어요.</p></>
          : <><p className="text-2xl font-black">떼껄룩에 없는 옷이에요</p><p className="mt-1 text-lg">사진으로 옷장에 넣어 둘게요.</p><label htmlFor="cloth-name" className="mt-4 block font-bold">옷 이름<input id="cloth-name" maxLength={16} value={name} onChange={(event) => setName(event.target.value)} className="field mt-2" /></label></>}
        <div className="mt-5 flex justify-end"><Button disabled={!picked.isOurs && !name.trim()} onClick={save}>옷장에 넣기</Button></div>
      </div>}
    </Page>
  );
}
export const ClosetAddPage = () => <MemberOnly needsBody path="/closet/add">{(member) => <Add member={member} />}</MemberOnly>;
