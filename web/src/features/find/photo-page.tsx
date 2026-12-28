"use client";
import { Camera } from "lucide-react";
import { useState } from "react";
import { ProductGrid } from "@/features/catalog/product-card";
import { findProduct, useProducts } from "@/features/catalog/products";
import { showLooklog } from "@/features/community/looklog";
import { samplePosts } from "@/features/shell/life-store";
import { Page, Part, Worn } from "@/features/shell/parts";
import { type Slot } from "@/features/shell/shop-store";
import { Choices } from "@/features/shell/ui";

const slotNames: Record<Slot, string> = { outer: "아우터", top: "상의", bottom: "하의" };

/** 사진 속 옷과 비슷한 옷 찾기. 사진을 읽는 AI는 아직 없어서 예시 사진에서만 결과가 바르다. */
export function PhotoPage() {
  const products = useProducts();
  const [photo, setPhoto] = useState<{ url?: string; index: number } | null>(null);
  const [slot, setSlot] = useState<Slot>("bottom");
  const outfit = photo && samplePosts[photo.index].outfit;
  const target = outfit && findProduct((outfit[slot] ?? outfit.bottom)!.productId)!;
  const found = target ? products.filter((item) => item.kind === target.kind).sort((a, b) => Number(b.detail === target.detail) - Number(a.detail === target.detail)).slice(0, 8) : [];
  return (
    <Page title="사진으로 찾기">
      <div className="grid items-start gap-8 lg:grid-cols-[320px_minmax(0,1fr)]">
        <div>
          <label className="press flex min-h-36 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-stone-400 text-lg font-bold hover:border-ink focus-within:border-ink"><Camera size={34} />사진 넣기
            <input type="file" accept="image/*" className="sr-only" onChange={(event) => { const file = event.target.files?.[0]; if (file) { setPhoto({ url: URL.createObjectURL(file), index: 3 }); setSlot("bottom"); } event.target.value = ""; }} />
          </label>
          <h2 className="mt-5 font-bold">{showLooklog ? "룩로그" : "예시"}에서 고르기</h2>
          <ul aria-label={showLooklog ? "룩로그 사진" : "예시 사진"} className="mt-2 grid grid-cols-4 gap-2 lg:grid-cols-3">
            {samplePosts.slice(0, 6).map((post, index) => <li key={post.id} className="max-lg:[&:nth-child(n+5)]:hidden"><button type="button" aria-label={`${showLooklog ? "룩로그" : "예시"} 사진 ${index + 1}`} aria-pressed={photo?.index === index && !photo.url} onClick={() => { setPhoto({ index }); setSlot("bottom"); }} className="w-full rounded-xl border-2 border-transparent bg-[#dfe6ea] p-1 aria-pressed:border-ink"><Worn body={post.body} outfit={post.outfit} label="" className="h-28 w-full" /></button></li>)}
          </ul>
        </div>
        {photo && outfit ? (
          <Part title={photo.url ? "넣은 사진과 비슷한 옷" : "사진 속 옷과 비슷한 옷"}>
            <div className="mb-6 flex flex-wrap items-center gap-5">
              {photo.url ? <img src={photo.url} alt="넣은 사진" className="h-36 w-28 rounded-xl object-cover" /> : <Worn body={samplePosts[photo.index].body} outfit={outfit} label="고른 사진" className="h-36 w-28 rounded-xl bg-[#dfe6ea]" />}
              <Choices hideLegend legend="찾을 옷" value={slot} onChange={setSlot} options={(["outer", "top", "bottom"] as Slot[]).filter((name) => outfit[name]).map((value) => ({ value, label: slotNames[value] }))} />
            </div>
            <ProductGrid products={found} />
          </Part>
        ) : <div aria-hidden className="grid grid-cols-2 gap-4 sm:grid-cols-4">{[1, 2, 3, 4].map((item) => <span key={item} className="aspect-[4/5] rounded-xl bg-stone-100" />)}</div>}
      </div>
    </Page>
  );
}
