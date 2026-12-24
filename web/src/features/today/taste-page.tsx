"use client";
import { useState } from "react";
import { ProductGrid } from "@/features/catalog/product-card";
import { useProducts } from "@/features/catalog/products";
import { type Outfit, useLife } from "@/features/shell/life-store";
import { Bar, bestChoice, Page, Worn } from "@/features/shell/parts";
import { exampleGuest, slotOf, useShop } from "@/features/shell/shop-store";
import { findProduct } from "@/features/catalog/products";
import { Button, ButtonLink } from "@/features/shell/ui";

export const tastes = {
  neat: { name: "차분한 출근길", text: "선이 곧고 색이 잔잔한 옷", details: ["crease", "shirt", "coat"] },
  easy: { name: "느긋한 주말", text: "품이 넉넉하고 움직이기 편한 옷", details: ["denim", "knit", "plain"] },
  bold: { name: "눈에 띄는 하루", text: "짧은 재킷과 주름처럼 모양이 살아 있는 옷", details: ["jacket", "pleats"] },
};
export type Taste = keyof typeof tastes;
const rounds: [Taste, string[]][][] = [
  [["neat", ["oxford", "slacks"]], ["easy", ["knit", "wide-denim"]]],
  [["bold", ["vneck", "pleats-skirt", "crop-jacket"]], ["neat", ["vneck", "tapered", "long-coat"]]],
  [["easy", ["knit", "corduroy", "shirt-jacket"]], ["bold", ["oxford", "wide-slacks", "crop-jacket"]]],
  [["neat", ["vneck", "wide-slacks"]], ["easy", ["oxford", "wide-denim", "shirt-jacket"]]],
  [["bold", ["knit", "pleats-skirt"]], ["easy", ["vneck", "corduroy"]]],
];

/** 두 벌 중 마음에 드는 쪽을 다섯 번 골라 추구미를 찾는다. */
export function TastePage() {
  const { member } = useShop();
  const { taste, put } = useLife();
  const products = useProducts();
  const [picked, setPicked] = useState<Taste[] | null>(taste ? null : []);
  const wearer = member ?? exampleGuest;
  const outfitOf = (ids: string[]): Outfit => Object.fromEntries(ids.map((id) => [slotOf(findProduct(id)!.sizes[0].kind), bestChoice(wearer, id)]));

  if (picked && picked.length < rounds.length) {
    const choose = (name: Taste) => {
      const next = [...picked, name];
      setPicked(next);
      if (next.length === rounds.length) {
        const [best] = (Object.keys(tastes) as Taste[]).sort((a, b) => next.filter((item) => item === b).length - next.filter((item) => item === a).length);
        put({ taste: best });
        setPicked(null);
      }
    };
    return (
      <Page title="어느 쪽이 더 좋으세요?" action={<b className="text-lg tabular-nums">{picked.length + 1} / {rounds.length}</b>}>
        <Bar percent={(picked.length / rounds.length) * 100} />
        <div key={picked.length} className="enter mt-6 grid grid-cols-2 gap-3 sm:gap-6">
          {rounds[picked.length].map(([name, ids], index) => <button key={name} type="button" aria-label={`${index + 1}번 옷차림`} onClick={() => choose(name)} className="rounded-2xl border-2 border-stone-200 bg-[#f1efec] py-4 hover:border-ink"><Worn body={wearer.body} outfit={outfitOf(ids)} label="" className="h-[clamp(320px,56vh,540px)] w-full" /></button>)}
        </div>
      </Page>
    );
  }
  const found = tastes[(taste as Taste) ?? "neat"];
  const fitting = products.filter(({ detail }) => found.details.includes(detail)).slice(0, 8);
  return (
    <Page title={<>내 추구미는 “{found.name}”</>} action={<Button tone="line" onClick={() => setPicked([])}>다시 고르기</Button>}>
      <p className="mb-8 rounded-2xl bg-sunlight px-6 py-5 text-xl font-bold">{found.text}</p>
      <ProductGrid products={fitting} />
      <div className="mt-8 flex justify-end"><ButtonLink href="/styles">비슷한 스타일 입어 보기</ButtonLink></div>
    </Page>
  );
}
