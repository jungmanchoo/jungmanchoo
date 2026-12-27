"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { type ReactNode, useLayoutEffect, useRef } from "react";
import type { Product } from "@/features/catalog/catalog-types";
import { ProductPicture } from "@/features/catalog/product-card";
import { sampleProducts } from "@/features/catalog/sample-products";
import { ClerkHello } from "@/features/clerk/clerk-face";
import { callClerk } from "@/features/clerk/clerk-store";
import { bestFit, fitLabel, hemToSuggest } from "@/features/fit/fit-rules";
import { Mannequin } from "@/features/fit/mannequin";
import { useKept } from "@/features/shell/place";
import { exampleGuest, type Member, useMyName } from "@/features/shell/shop-store";
import { Button, ButtonLink } from "@/features/shell/ui";
import { useAutoNext } from "./auto-next";
import { NewShopPicture, newShopName, useNewShop } from "./new-shop";

function Slide({ color, title, note, action, children }: { color: string; title: ReactNode; note: string; action: ReactNode; children: ReactNode }) {
  return (
    <li className={`w-full shrink-0 snap-start ${color}`}>
      <div className="grid h-full items-end gap-x-4 px-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] sm:px-10">
        <div className="pt-8 sm:self-center sm:py-12">
          <h2 className="text-[clamp(28px,3.4vw,44px)] font-black leading-[1.2] tracking-tight">{title}</h2>
          <p className="mt-3 text-lg">{note}</p>
          <div className="mt-6">{action}</div>
        </div>
        <div className="flex h-[250px] items-end justify-center sm:h-[clamp(320px,34vw,430px)]">{children}</div>
      </div>
    </li>
  );
}

function wornOutfit(products: Product[], { body, preference }: Member, isMember: boolean) {
  const newest = products;
  const fits = (product: Product) => bestFit(body, product, preference).wearable;
  const kindOf = (product: Product) => product.kind;
  const pick = (isMember && (newest.find((product) => kindOf(product) === "pants" && fits(product)) ?? newest.find(fits))) || newest[0];
  const pickIsBottom = kindOf(pick) === "pants" || kindOf(pick) === "skirt";
  const partner = newest.find((product) => product !== pick && fits(product) && (pickIsBottom ? kindOf(product) === "top" : kindOf(product) === "pants" || kindOf(product) === "skirt"));
  const items = [pick, ...(partner ? [partner] : [])].map((product) => {
    const best = bestFit(body, product, preference);
    return { garment: best.garment, colorHex: product.colors[0].hex, detail: product.detail, hemCutCm: hemToSuggest(best) };
  });
  return { pick, items };
}

/** 옆으로 넘기는 배너. 손님이 만지지 않으면 몇 초마다 다음으로 넘어간다. */
export function Banner({ products, member, personalized, place }: { products: Product[]; member: Member | null; personalized: boolean; place: Record<string, unknown> }) {
  const box = useRef<HTMLElement>(null);
  const track = useRef<HTMLUListElement>(null);
  const [index, setIndex] = useKept(place, "banner", 0);
  // 뒤로 왔을 때 보던 배너를 그대로 보여 준다.
  useLayoutEffect(() => { if (track.current && index > 0) track.current.scrollLeft = track.current.clientWidth * index; }, []);
  const name = useMyName();
  const wearer = member ?? exampleGuest;
  const { pick, items } = wornOutfit(products, wearer, !!member && personalized);
  const pickFit = bestFit(wearer.body, pick, wearer.preference);
  const coat = sampleProducts.find((product) => product.id === "long-coat")!;
  const showsNewShop = useNewShop()?.place === "홈 맨 위 배너";
  const count = showsNewShop ? 4 : 3;
  const go = (next: number) => track.current?.scrollTo({ left: track.current.clientWidth * ((next + count) % count), behavior: "smooth" });
  const isAuto = useAutoNext(box, index, () => go(index + 1));

  return (
    <section ref={box} aria-label="추천 소식" className="relative min-w-0 flex-1">
      <ul ref={track} onScroll={(event) => setIndex(Math.round(event.currentTarget.scrollLeft / event.currentTarget.clientWidth))} className="no-bar flex h-full snap-x snap-mandatory overflow-x-auto">
        <Slide color="bg-sun" title={member ? <>{personalized && pickFit.wearable ? `${member.name} 님께 맞는` : "새로 나온"}<br />{pick.name}</> : <>사기 전에<br />내 몸에 입혀 보세요</>}
          note={member ? `${pick.brand}, ${fitLabel(pickFit)}` : name ? "키와 몸무게만 적으면 내 마네킹이 생겨요." : "회원가입 전에도 마네킹에 입혀 볼 수 있어요."}
          action={name && !member ? <ButtonLink href="/join" className="px-7">체형 입력</ButtonLink> : <ButtonLink href={`/products/${pick.id}`} className="px-7">{member ? "입어 보기" : "먼저 입혀 보기"}</ButtonLink>}>
          <Mannequin body={wearer.body} items={items} label={`${pick.name}을 입은 마네킹`} className="h-[97%] w-full" />
        </Slide>
        <Slide color="bg-[#ffdce5]" title={<>어떤 옷을 찾는지<br />껄룩이에게 말해요</>} note="말로 부탁하면 옷을 찾아 와요." action={<Button onClick={() => callClerk()} className="px-7">껄룩이에게 부탁하기</Button>}>
          <ClerkHello className="h-[88%] w-full" />
        </Slide>
        <Slide color="bg-[#dfe9e0]" title={<>겨울 코트를<br />{coat.salePercent}% 싸게</>} note={`${coat.brand}, ${coat.name}`} action={<ButtonLink href="/list/sale" className="px-7">세일 상품 보기</ButtonLink>}>
          <ProductPicture product={coat} className="h-[94%] w-full" />
        </Slide>
        {showsNewShop && <Slide color="bg-[#d9e4f2]" title={<>새로 들어왔어요<br />{newShopName}</>} note="신규 입점" action={<ButtonLink href="/list/new" className="px-7">신상품 보기</ButtonLink>}><NewShopPicture className="h-[94%] w-full" /></Slide>}
      </ul>
      <div className="absolute bottom-3 left-4 flex sm:left-10 items-center rounded-full bg-ink/80 text-white">
        <button type="button" aria-label="이전 소식" onClick={() => go(index - 1)} className="grid size-11 place-items-center"><ChevronLeft size={21} /></button>
        {/* 저절로 넘어갈 때마다 화면 읽기 프로그램이 읽지는 않게 한다. */}
        <span aria-live={isAuto ? "off" : "polite"} className="text-[15px] tabular-nums">{index + 1} / {count}</span>
        <button type="button" aria-label="다음 소식" onClick={() => go(index + 1)} className="grid size-11 place-items-center"><ChevronRight size={21} /></button>
      </div>
    </section>
  );
}
