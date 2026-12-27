"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { Fragment, type ReactNode, useLayoutEffect, useRef } from "react";
import { useProductList } from "@/api/queries";
import type { Product } from "@/features/catalog/catalog-types";
import { ProductPicture } from "@/features/catalog/product-card";
import { won } from "@/features/catalog/sample-products";
import { ClerkHello } from "@/features/clerk/clerk-face";
import { callClerk } from "@/features/clerk/clerk-store";
import { bestFit, fitLabel, type SizeFit } from "@/features/fit/fit-rules";
import { GuessMark } from "@/features/fit/guess-mark";
import { useKept } from "@/features/shell/place";
import { type Member, useMyName } from "@/features/shell/shop-store";
import { Button, ButtonLink } from "@/features/shell/ui";
import { useAutoNext } from "./auto-next";
// 사진: https://www.pexels.com/photo/a-woman-in-a-yellow-jacket-looking-at-a-mirror-7668392/ (Pexels 라이선스)
import mirror from "./mirror.webp";
import { NewShopPicture, newShopName, useNewShop } from "./new-shop";

function Slide({ color, title, note, action, children }: { color: string; title: ReactNode; note?: string; action: ReactNode; children: ReactNode }) {
  return (
    <li className={`w-full shrink-0 snap-start ${color}`}>
      <div className="grid h-full grid-rows-[auto_1fr] gap-x-6 sm:grid-rows-1 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div className="px-5 pt-8 sm:self-center sm:py-12 sm:pl-10 sm:pr-0">
          <h2 className="text-[clamp(28px,3.4vw,44px)] font-black leading-[1.2] tracking-tight">{title}</h2>
          {note && <p className="mt-3 text-lg">{note}</p>}
          <div className="mt-6">{action}</div>
        </div>
        <div className="relative min-h-[300px] min-w-0 sm:h-[clamp(320px,34vw,430px)]">{children}</div>
      </div>
    </li>
  );
}

/** 배너에 거는 옷 사진. 누르면 그 옷으로 간다. */
function PhotoCard({ product, tag, className = "" }: { product: Product; tag?: ReactNode; className?: string }) {
  return (
    <Link href={`/products/${product.id}`} className={`press-card group relative block min-w-0 overflow-hidden rounded-xl bg-[#f1efec] ${className}`}>
      <ProductPicture product={product} className="size-full object-cover!" />
      {tag && <span className="absolute inset-x-0 bottom-0 bg-white px-2.5 py-2 text-[15px] leading-tight group-only:right-auto group-only:rounded-tr-xl">{tag}</span>}
    </Link>
  );
}
const Price = ({ product }: { product: Product }) => (
  <><span className="block truncate text-[13px] text-stone-600">{product.brand}</span><b className="whitespace-nowrap font-black tabular-nums">{product.salePercent > 0 && <span className="text-alert">{product.salePercent}% </span>}{won(product.salePrice)}</b></>
);
/** 세 벌을 나란히 건다. 좁은 화면에서는 두 벌만 보인다. 한 벌뿐이면 크게 걸되, 배너가 길어지지 않게 비율을 정해 둔다. */
function Rack({ products }: { products: Product[] }) {
  return (
    <div className="flex h-full items-center gap-3 px-5 pb-17 pt-5 sm:justify-end sm:py-5 sm:pl-0 sm:pr-8">
      {products.slice(0, 3).map((product, index) => <PhotoCard key={product.id} product={product} tag={<Price product={product} />} className={`h-full flex-1 only:aspect-[6/5] only:h-auto sm:h-[78%] sm:only:h-[86%] sm:only:max-w-full sm:only:flex-none sm:only:translate-y-0 ${index === 1 ? "sm:-translate-y-4" : "sm:translate-y-4"} ${index === 2 ? "hidden sm:block" : ""}`} />)}
    </div>
  );
}

/** 손님에게 맞는 옷의 사진과 부위별 핏 */
const FitCard = ({ product, fit }: { product: Product; fit: SizeFit }) => (
  <div className="mx-auto flex h-full max-w-[440px] items-center px-5 pb-17 pt-5 sm:px-0 sm:py-5">
    <PhotoCard product={product} className="h-full w-3/5 sm:h-[86%]" />
    <dl className="relative -ml-10 grid w-44 grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-xl bg-white p-4 shadow-lg">
      <dt className="col-span-2 mb-1 border-b border-stone-200 pb-2 font-black">사이즈 {fit.garment.size}</dt>
      {fit.lines.map(({ label, text, guessed }) => <Fragment key={label}><dt className="text-stone-600">{label}</dt><dd className="text-right font-bold">{text}{guessed && <GuessMark />}</dd></Fragment>)}
    </dl>
  </div>
);

/** 한 가게의 옷만 나오지 않게, 가게마다 한 벌씩 먼저 고른다. */
function mixBrands(products: Product[]) {
  const first = products.filter((product, index) => products.findIndex(({ brand }) => brand === product.brand) === index);
  return [...first, ...products.filter((product) => !first.includes(product))];
}

/** 옆으로 넘기는 배너. 손님이 만지지 않으면 몇 초마다 다음으로 넘어간다. 옷을 받기 전이거나 받지 못해도 첫 장과 껄룩이 장은 보인다. */
export function Banner({ products, member, personalized, place }: { products: Product[]; member: Member | null; personalized: boolean; place: Record<string, unknown> }) {
  const box = useRef<HTMLElement>(null);
  const track = useRef<HTMLUListElement>(null);
  const [index, setIndex] = useKept(place, "banner", 0);
  // 뒤로 왔을 때 보던 배너를 그대로 보여 준다.
  useLayoutEffect(() => { if (track.current && index > 0) track.current.scrollLeft = track.current.clientWidth * index; }, []);
  const name = useMyName();
  const sale = useProductList({ kind: "outer", onSale: true, sort: "sale", limit: 3 }).data?.items ?? [];
  const wearer = personalized ? member : null;
  const fitOf = (product: Product) => (wearer ? bestFit(wearer.body, product, wearer.preference) : null);
  const pick = products.find((product) => fitOf(product)?.wearable) ?? products.at(0);
  const pickFit = pick && fitOf(pick);
  const newest = mixBrands(products.filter((product) => product !== pick)).slice(0, 3);
  const showsNewShop = useNewShop()?.place === "홈 맨 위 배너";

  const slides = [
    <Slide key="fit" color="bg-sun" title={wearer && pick && pickFit?.wearable ? <>{wearer.name} 님께 맞는<br />{pick.name}</> : <>사기 전에<br />내 몸에 입혀 보세요</>}
      note={pick && pickFit?.wearable ? `${pick.brand}, ${fitLabel(pickFit)}` : undefined}
      action={name && !member ? <ButtonLink href="/join" className="px-7">체형 입력</ButtonLink> : <ButtonLink href={pick ? `/products/${pick.id}` : "/list/all"} className="px-7">입어 보기</ButtonLink>}>
      {pick && pickFit?.wearable ? <FitCard product={pick} fit={pickFit} /> : <img src={mirror.src} alt="거울 앞에서 재킷을 입어 보는 사람" className="absolute inset-0 size-full object-cover" />}
    </Slide>,
    sale.length > 0 && <Slide key="sale" color="bg-[#dfe9e0]" title={<>아우터<br />최대 {sale[0].salePercent}% 할인</>} action={<ButtonLink href="/list/sale" className="px-7">세일 상품 보기</ButtonLink>}><Rack products={sale} /></Slide>,
    newest.length > 0 && <Slide key="new" color="bg-[#e3e6ee]" title={<>새로 들어온<br />신상품</>} action={<ButtonLink href="/list/new" className="px-7">신상품 보기</ButtonLink>}><Rack products={newest} /></Slide>,
    <Slide key="clerk" color="bg-[#ffdce5]" title={<>어떤 옷을 찾는지<br />껄룩이에게 말해요</>} note="말로 부탁하면 옷을 찾아 와요." action={<Button onClick={() => callClerk()} className="px-7">껄룩이에게 부탁하기</Button>}>
      <div className="relative flex h-full items-end justify-end gap-3 px-5 sm:pr-8">
        {sale.length > 0 && <div className="hidden w-[56%] self-center lg:block">
          <p className="mb-3 ml-auto w-fit rounded-2xl rounded-br-sm bg-ink px-4 py-2.5 font-medium text-white">세일하는 겉옷 찾아 줘</p>
          <div className="flex h-52 gap-3">{sale.slice(0, 2).map((product) => <PhotoCard key={product.id} product={product} tag={<b className="font-black tabular-nums">{won(product.salePrice)}</b>} className="flex-1" />)}</div>
        </div>}
        <ClerkHello className={`h-[88%] w-full ${sale.length > 0 ? "lg:h-[62%] lg:w-[44%]" : ""}`} />
      </div>
    </Slide>,
    showsNewShop && <Slide key="shop" color="bg-[#d9e4f2]" title={<>새로 들어왔어요<br />{newShopName}</>} note="신규 입점" action={<ButtonLink href="/list/new" className="px-7">신상품 보기</ButtonLink>}><NewShopPicture className="h-[94%] w-full" /></Slide>,
  ].filter(Boolean);
  const count = slides.length;
  const go = (next: number) => track.current?.scrollTo({ left: track.current.clientWidth * ((next + count) % count), behavior: "smooth" });
  const isAuto = useAutoNext(box, index, () => go(index + 1));

  return (
    <section ref={box} aria-label="추천 소식" className="relative min-w-0 flex-1">
      <ul ref={track} onScroll={(event) => setIndex(Math.round(event.currentTarget.scrollLeft / event.currentTarget.clientWidth))} className="no-bar flex h-full snap-x snap-mandatory overflow-x-auto">
        {slides}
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
