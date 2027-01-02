"use client";
import { X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import { useProductList } from "@/api/queries";
import type { Product } from "@/features/catalog/catalog-types";
import { SearchBox } from "@/features/find/search-box";
import { LoadFailed, ProductsLoading } from "@/features/shell/loading";
import { Icon } from "./icon";
import { type Tab, tabs } from "./list-query";
import { tellUnready } from "./notice";
import { Card, gridStyle, Photo, Price, ProductLink, WishButton, Words } from "./product-card";
import type { Figure, Hero, Look, SampleProduct, Shelf } from "./sample-home";

/** 임시: 예시 옷은 상세 화면이 없고 저장할 수도 없어서, 찜 단추 없이 같은 종류의 목록으로 보낸다. */
const sampleHref = ({ kind }: SampleProduct) => `/v2?tab=${kind === "pants" ? "bottom" : kind}`;
const SampleCard = ({ product }: { product: SampleProduct }) => (
  <Link href={sampleHref(product)} className="press-card block"><img src={product.photo} alt="" loading="lazy" className="mb-3 block aspect-[5/6] w-full bg-[#f2f2f2] object-cover" /><Words product={{ ...product, salePercent: 0 }} /></Link>
);

const Heading = ({ title, note, children }: { title: string; note?: string; children?: ReactNode }) => (
  <div className="mb-4.5 flex items-end justify-between gap-6 lg:mb-6">
    <div><h2 className="text-balance text-2xl font-bold leading-[1.25] tracking-[-0.04em] lg:text-[30px]">{title}</h2>{note && <p className="mt-1.5 leading-[1.4] text-[#5c5650] lg:text-[17px]">{note}</p>}</div>
    {children}
  </div>
);

export const sectionStyle = "px-4 pt-11 lg:px-10 lg:pt-16";

const percent = (part: number, whole: number) => `${(part / whole) * 100}%`;

/** 사람 사진 한 장과 그 뒤의 그림자. 크기와 자리는 바깥에서 정하고, 그림자는 사람에 맞춰 따라간다. */
function Person({ figure: { src, shadow, at, shadowAt }, className = "", style }: { figure: Figure; className?: string; style?: React.CSSProperties }) {
  return (
    <div aria-hidden className={`pointer-events-none absolute ${className}`} style={{ aspectRatio: `${at.w} / ${at.h}`, ...style }}>
      <img src={shadow} alt="" className="absolute max-w-none" style={{ left: percent(shadowAt.x - at.x, at.w), top: percent(shadowAt.y - at.y, at.h), width: percent(shadowAt.w, at.w), height: percent(shadowAt.h, at.h) }} />
      <img src={src} alt="" className="absolute inset-0 size-full object-cover" />
    </div>
  );
}

const questions = [
  { text: "소개팅 첫인상 좋게", photo: "chip-date" },
  { text: "커플룩인데 티 안 나게", photo: "chip-couple" },
  { text: "면접 때 단정해 보이고 싶어", photo: "chip-interview" },
];
/** 피그마에서 홈의 큰 그림은 너비 1199, 높이 600이다. */
const HERO = { w: 1199, h: 600 };

export function HeroPart({ hero }: { hero: Hero }) {
  const ask = (event?: FormEvent) => { event?.preventDefault(); tellUnready("AI 채팅은"); };
  const side = "bottom-0 max-xl:hidden";
  return (
    <section className={`relative h-[460px] overflow-hidden bg-cover bg-center px-4 pt-14 lg:h-[600px] lg:px-10 lg:pt-[160px] ${hero.light ? "text-white" : ""}`} style={{ backgroundImage: `url(${hero.backdrop})` }}>
      <Person figure={hero.left} className={side} style={{ height: hero.left.at.h, left: hero.left.at.x }} />
      <Person figure={hero.right} className={side} style={{ height: hero.right.at.h, right: HERO.w - hero.right.at.x - hero.right.at.w }} />
      <Person figure={hero.right} className="top-[288px] lg:hidden" style={{ height: hero.phone.height, right: hero.phone.right }} />
      <div className="relative lg:mx-auto lg:max-w-[650px]">
        <h1 className="text-[28px] font-bold leading-[1.28] tracking-[-0.05em] lg:text-center lg:text-[45px] lg:leading-[1.27]">{hero.lines[0]}<br />{hero.lines[1]}</h1>
        <form onSubmit={ask} className="mt-5 flex h-15 items-center rounded-[14px] bg-white px-[7px] text-ink shadow-[0_18px_44px_#0000002e] lg:mt-7 lg:h-17 lg:rounded-2xl lg:px-[11px]">
          <button type="button" aria-label="사진 더하기" onClick={() => tellUnready("사진으로 묻기는")} className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-ink/6"><Icon name="plus" /></button>
          {/* 안내 문구가 화면 너비에 따라 달라서 placeholder 대신 글자를 겹친다. */}
          <label className="relative flex h-full min-w-0 flex-1 items-center lg:text-[17px]">
            <input aria-label="AI에게 물어보기" placeholder=" " className="peer size-full px-1 outline-none lg:px-2" />
            <span aria-hidden className="pointer-events-none absolute left-1 hidden whitespace-nowrap text-[#5c5650] peer-placeholder-shown:block lg:left-2">AI에게 <span className="lg:hidden">물어보세요</span><span className="max-lg:hidden">상황, 스타일, 가격대를 말해보세요</span></span>
          </label>
          <button type="button" aria-label="말로 하기" onClick={() => tellUnready("말로 묻기는")} className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-ink/6 lg:hidden"><Icon name="mic" /></button>
          <button type="submit" aria-label="보내기" className="grid size-11 shrink-0 place-items-center rounded-full bg-ink text-white lg:size-[46px]"><Icon name="send" /></button>
        </form>
        <ul className="mt-3.5 flex flex-wrap gap-2 text-ink lg:mt-4 lg:justify-center lg:gap-2.5">
          {questions.map(({ text, photo }) => <li key={text}><button type="button" onClick={() => ask()} className="flex h-11 items-center gap-2.5 whitespace-nowrap rounded-full bg-white px-3.5 text-[15px] font-medium tracking-[-0.03em] shadow-[0_6px_18px_#0000001f] lg:h-12 lg:rounded-[10px] lg:pl-[7px] lg:pr-4"><img src={`/v2/photos/${photo}.webp`} alt="" className="size-[38px] rounded-md object-cover max-lg:hidden" />{text}</button></li>)}
        </ul>
      </div>
    </section>
  );
}

export function KindBar({ tab, q }: { tab?: Tab; q: string }) {
  const router = useRouter();
  const bar = useRef<HTMLDivElement>(null);
  // 휴대폰에서는 돋보기를 누르거나 검색한 동안 탭 자리에 검색창이 나온다.
  const [isFinding, setIsFinding] = useState(false);
  const findsHere = isFinding || q !== "";
  useEffect(() => { if (isFinding) bar.current?.querySelector("input")?.focus(); }, [isFinding]);
  const close = () => { setIsFinding(false); if (q) router.push(tab ? `/v2?tab=${tab}` : "/v2", { scroll: false }); };
  const style = "flex h-full items-center whitespace-nowrap border-b-4 border-transparent pt-1 font-medium text-[#5c5650] hover:border-ink/20 aria-[current]:border-ink aria-[current]:font-bold aria-[current]:text-ink lg:text-[17px]";
  const link = (label: string, href: string, on: boolean) => <li key={label}><Link href={href} scroll={false} onClick={() => setIsFinding(false)} aria-current={on ? "page" : undefined} className={style}>{label}</Link></li>;
  return (
    <div ref={bar} className={`flex h-14 items-center border-b border-ink/12 lg:h-18 lg:px-10 ${findsHere ? "px-4" : ""}`}>
      <nav aria-label="옷 종류" className={`no-bar h-full min-w-0 overflow-x-auto max-lg:flex-1 max-lg:pl-4 lg:mr-auto lg:shrink-0 ${findsHere ? "max-lg:hidden" : ""}`}>
        <ul className="flex h-full gap-[17px] lg:gap-[30px]">
          {link("추천", "/v2", !tab && !q)}
          {(Object.keys(tabs) as Tab[]).map((key) => link(tabs[key].name, `/v2?tab=${key}`, !q && tab === key))}
          {["신발", "소품"].map((label) => <li key={label}><button type="button" onClick={() => tellUnready(`${label}은`)} className={style}>{label}</button></li>)}
        </ul>
      </nav>
      {!findsHere && <button type="button" aria-label="상품 검색" onClick={() => setIsFinding(true)} className="grid h-full w-13 shrink-0 place-items-center lg:hidden"><Icon name="search" /></button>}
      <div className={`min-w-36 lg:ml-6 lg:w-[300px] ${findsHere ? "flex-1 lg:flex-none lg:shrink" : "max-lg:hidden"}`}><SearchBox v2 /></div>
      {findsHere && <button type="button" aria-label="검색 닫기" onClick={close} className="-mr-3 grid size-11 shrink-0 place-items-center lg:hidden"><X size={22} /></button>}
    </div>
  );
}

/** 넓은 화면에서는 첫 코디를 크게, 나머지 둘을 오른쪽에 쌓는다. 휴대폰에서는 옆으로 밀어 본다. */
export const Looks = ({ title, looks }: { title: string; looks: Look[] }) => (
  <section className={sectionStyle}>
    <Heading title={title} />
    <ul className="no-bar -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 lg:mx-0 lg:grid lg:h-[600px] lg:grid-cols-[1.12fr_1fr] lg:grid-rows-2 lg:gap-4 lg:overflow-visible lg:px-0">
      {looks.map(({ title, note, figure, frameHeight, backdrop, color, light }, index) => {
        const isBig = index === 0;
        return (
          <li key={title} className={`h-[400px] w-[279px] shrink-0 snap-start lg:h-auto lg:w-auto ${isBig ? "lg:row-span-2" : ""}`}>
            <Link href="/styles" className={`press-card flex h-full flex-col overflow-hidden ${isBig ? "" : "lg:flex-row"}`} style={{ background: color }}>
              <span className={`relative block min-h-0 flex-1 overflow-hidden bg-cover bg-center ${isBig ? "" : "lg:flex-none lg:basis-1/2"}`} style={{ backgroundImage: `url(${backdrop})` }}>
                <Person figure={figure} className="left-1/2 -translate-x-1/2" style={{ top: percent(figure.at.y, frameHeight), height: percent(figure.at.h, frameHeight) }} />
              </span>
              <span className={`flex h-21 shrink-0 flex-col justify-center px-4.5 ${light ? "text-white" : ""} ${isBig ? "lg:h-25 lg:px-6" : "lg:h-auto lg:flex-1 lg:px-6"}`}>
                <b className={`text-balance text-[21px] leading-[1.35] tracking-[-0.03em] ${isBig ? "lg:text-[28px]" : "lg:text-[22px] lg:leading-[1.3]"}`}>{title}</b>
                <span className={isBig ? "lg:text-[17px]" : ""}>{note}</span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  </section>
);

export function ShelfPart({ shelf: { title, note, paired, products } }: { shelf: Shelf }) {
  const row = useRef<HTMLUListElement>(null);
  const [edge, setEdge] = useState({ start: true, end: false });
  const look = () => { const list = row.current; if (list) setEdge({ start: list.scrollLeft < 2, end: list.scrollLeft + list.clientWidth > list.scrollWidth - 2 }); };
  useEffect(() => {
    look();
    const watcher = new ResizeObserver(look);
    if (row.current) watcher.observe(row.current);
    return () => watcher.disconnect();
  }, []);
  const turn = (way: 1 | -1) => row.current?.scrollBy({ left: way * row.current.clientWidth * 0.8, behavior: "smooth" });
  const arrow = "grid size-[46px] place-items-center rounded-full border border-ink hover:bg-ink/6 disabled:cursor-default disabled:opacity-30";
  return (
    <section className={sectionStyle}>
      <Heading title={title} note={note}>
        {!(edge.start && edge.end) && <div className="flex shrink-0 gap-2 max-lg:hidden"><button type="button" aria-label={`${title} 이전`} disabled={edge.start} onClick={() => turn(-1)} className={arrow}><Icon name="prev" className="size-[18px]" /></button><button type="button" aria-label={`${title} 다음`} disabled={edge.end} onClick={() => turn(1)} className={arrow}><Icon name="next" className="size-[18px]" /></button></div>}
      </Heading>
      <div className="lg:flex lg:items-start">
        {paired && <>
          <div className="flex items-center bg-ink text-white max-lg:mb-3 lg:w-[228px] lg:shrink-0 lg:flex-col lg:items-stretch">
            <img src={paired.photo} alt="" className="size-21 object-cover lg:h-[247px] lg:w-full" />
            <p className="flex-1 px-4 lg:py-3"><span className="block text-[15px] leading-[1.5] text-sun">{paired.label}</span><b className="lg:text-[17px]">{paired.name}</b></p>
            <Icon name="plus-big" className="mr-4 size-6 lg:hidden" />
          </div>
          <Icon name="plus-big" className="mx-[18px] mt-[109px] size-7 max-lg:hidden" />
        </>}
        <ul ref={row} onScroll={look} className="no-bar -mx-4 flex snap-x scroll-px-4 gap-2.5 overflow-x-auto px-4 lg:-mr-10 lg:ml-0 lg:min-w-0 lg:flex-1 lg:scroll-px-0 lg:gap-4 lg:pl-0 lg:pr-10">
          {products.map((product) => <li key={product.id} className="w-[150px] shrink-0 snap-start lg:w-[206px]"><SampleCard product={product} /></li>)}
        </ul>
      </div>
    </section>
  );
}

export const TestBanner = () => (
  <div className="pt-11 lg:px-10 lg:pt-16">
    <section className="bg-sun px-4 pb-5 pt-6.5 lg:px-10 xl:flex xl:h-44 xl:items-center xl:gap-8 xl:py-0">
      <div className="xl:flex-1"><h2 className="text-2xl font-bold tracking-[-0.04em] lg:text-[30px] lg:leading-[1.25]">1분 만에 내 스타일 찾기</h2><p className="mt-1.5 lg:text-[17px]">마음에 드는 사진을 고르면 내 취향에 맞는 옷을 추천해드려요</p></div>
      <div aria-hidden className="my-3 flex justify-center gap-1 xl:my-0">{[1, 2, 3].map((number) => <img key={number} src={`/v2/photos/test-${number}.webp`} alt="" className="h-25 w-25 object-cover object-top xl:h-[149px] xl:w-[104px]" />)}</div>
      <Link href="/taste" className="press flex h-14 items-center justify-center rounded-[10px] bg-ink whitespace-nowrap px-6.5 text-[17px] font-bold text-white">테스트 시작하기</Link>
    </section>
  </div>
);

/** 구역마다 따로 받아 와서, 하나가 늦거나 실패해도 나머지는 보인다. */
function LoadedPart({ title, note, query: { data, isPending, error, refetch }, children }: { title: string; note: string; query: ReturnType<typeof useProductList>; children: (products: Product[]) => ReactNode }) {
  if (data?.items.length === 0) return null;
  return (
    <section className={sectionStyle}>
      <Heading title={title} note={note} />
      {isPending ? <ProductsLoading count={4} className={gridStyle} /> : !data ? <LoadFailed what="옷을" error={error} onRetry={() => void refetch()} /> : children(data.items)}
    </section>
  );
}

export const Popular = () => (
  <LoadedPart title="지금 인기 있는 옷" note="많이 팔린 옷부터 모았어요" query={useProductList({ sort: "popular", limit: 5 })}>{([first, ...others]) => (
    <div className="lg:grid lg:grid-cols-[1.02fr_1fr] lg:gap-9">
      <article className="relative">
        <ProductLink product={first} className="block">
          <Photo product={first} className="aspect-[1.075]" />
          <span className="flex items-center gap-3.5 py-2 lg:gap-4.5 lg:pb-0">
            <b className="text-[62px] font-black leading-none lg:text-[76px]">1</b>
            <span className="min-w-0 flex-1 lg:flex lg:items-center lg:justify-between lg:gap-4"><span className="min-w-0"><span className="block truncate text-[15px] text-[#5c5650] max-lg:hidden">{first.brand}</span><span className="block truncate text-xl font-medium leading-[1.4] lg:text-[22px]">{first.name}</span></span><b className="shrink-0 text-xl leading-[1.4] lg:text-[22px]"><Price product={first} /></b></span>
          </span>
        </ProductLink>
        <WishButton product={first} />
      </article>
      <ol start={2} className="flex flex-col border-b border-ink max-lg:mt-3">
        {others.map((product, index) => (
          <li key={product.id} className="relative flex flex-1 items-center border-t border-ink py-3">
            <ProductLink product={product} className="flex min-w-0 flex-1 items-center"><b aria-hidden className="w-11 shrink-0 text-[40px] font-black leading-none lg:w-[62px] lg:text-[53px]">{index + 2}</b><Photo product={product} className="aspect-[5/6] w-17 shrink-0 lg:w-21" /><span className="ml-4 min-w-0 flex-1 lg:ml-5"><Words product={product} /></span></ProductLink>
            {/* 사진 위에 놓되, 링크 안에 단추가 들어가지 않게 사진과 같은 자리의 층을 따로 겹친다. */}
            <span className="pointer-events-none absolute left-11 aspect-[5/6] w-17 lg:left-[62px] lg:w-21 [&>button]:pointer-events-auto"><WishButton product={product} small /></span>
          </li>
        ))}
      </ol>
    </div>
  )}</LoadedPart>
);

/** 휴대폰에서는 여섯 벌만 보여 준다. */
export const Fresh = () => (
  <LoadedPart title="새로 들어온 옷" note="최근에 올라온 순서예요" query={useProductList({ sort: "new", limit: 8 })}>{(products) => <ul className={gridStyle}>{products.map((product, index) => <li key={product.id} className={index >= 6 ? "max-lg:hidden" : ""}><Card product={product} /></li>)}</ul>}</LoadedPart>
);
