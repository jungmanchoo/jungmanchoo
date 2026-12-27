"use client";
import { Camera, ChevronRight, CloudSun, Gift, RotateCw, ScanFace, Shirt, Sparkles, Ticket } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useRef, useState } from "react";
import type { Product } from "@/features/catalog/catalog-types";
import { PriceLine, ProductCard, ProductGrid, ProductPicture, ProductRow } from "@/features/catalog/product-card";
import { useBrands, usePersonalize, useProductList, useRecentProducts } from "@/api/queries";
import { SERVER } from "@/api/server";
import { sampleProducts, won } from "@/features/catalog/sample-products";
import { BrandBadges } from "@/features/find/brand-badges";
import { bestFit } from "@/features/fit/fit-rules";
import { PostCard } from "@/features/community/community-page";
import { useLife } from "@/features/shell/life-store";
import { BoxLoading, LoadFailed, ProductsLoading } from "@/features/shell/loading";
import { Later, usePlace } from "@/features/shell/place";
import { useShop } from "@/features/shell/shop-store";
import { KindList, KindShortcuts } from "@/features/shell/site-nav";
import { Choices, Toggle } from "@/features/shell/ui";
import { type Taste, tastes } from "@/features/today/taste-page";
import { useAutoNext } from "./auto-next";
import { Banner } from "./banner";
import { NewShopStrip, useNewShop } from "./new-shop";

function Section({ title, more, children }: { title: string; more?: string; children: ReactNode }) {
  return (
    <section className="mt-16">
      <div className="mb-5 flex items-center justify-between gap-4">
        <h2 className="text-2xl font-black sm:text-[28px]">{title}</h2>
        {more && <Link href={more} aria-label={`${title} 더 보기`} className="press inline-flex min-h-11 items-center gap-0.5 whitespace-nowrap rounded-lg text-stone-600">더 보기<ChevronRight size={18} /></Link>}
      </div>
      {children}
    </section>
  );
}

/** 구역마다 따로 받아 와서, 하나가 늦거나 실패해도 나머지는 보인다. */
function Loaded({ query, loading = <ProductsLoading />, children }: { query: ReturnType<typeof useProductList>; loading?: ReactNode; children: (products: Product[]) => ReactNode }) {
  if (query.isPending) return loading;
  if (!query.data) return <LoadFailed what="옷을" error={query.error} onRetry={() => void query.refetch()} />;
  return children(query.data.items);
}

/** 두 벌씩 보여 주고, 단추를 누르면 그 자리에서 다음 두 벌로 바뀐다. beside는 옆 구역의 옷이고, 여기서는 빼고 보여 준다. */
function PairSection({ title, more, query, beside }: { title: string; more: string; query: ReturnType<typeof useProductList>; beside?: ReturnType<typeof useProductList> }) {
  const [page, setPage] = useState(0);
  const loading = <ProductsLoading count={2} className="grid grid-cols-2 gap-4 lg:gap-5" />;
  return (
    <div className="min-w-0">
      <Section title={title} more={more}>
        {beside?.isPending ? loading : <Loaded query={query} loading={loading}>{(all) => {
          const others = all.filter(({ id }) => !beside?.data?.items.some((product) => product.id === id));
          // 옷이 몇 벌 없는 가게에서는 빈칸보다 겹치는 편이 낫다.
          const products = others.length < 2 ? all : others;
          const pages = Math.max(1, Math.min(3, Math.floor(products.length / 2)));
          const current = page % pages;
          return <>
            <div key={current} className="enter grid grid-cols-2 gap-4 lg:gap-5">{products.slice(current * 2, current * 2 + 2).map((product) => <ProductCard key={product.id} product={product} />)}</div>
            {pages > 1 && <button type="button" onClick={() => setPage(current + 1)} className="mt-6 flex min-h-13 w-full items-center justify-center gap-2 rounded-xl border border-stone-300 font-medium hover:border-ink"><RotateCw size={17} />다른 옷 보기 <span className="tabular-nums text-stone-600">{current + 1} / {pages}</span></button>}
          </>;
        }}</Loaded>}
      </Section>
    </div>
  );
}

function RankingList({ products }: { products: Product[] }) {
  const [picked, setPicked] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  useAutoNext(box, picked, () => setPicked((picked + 1) % products.length));
  const product = products[picked];
  if (!product) return null;
  return (
    <div ref={box} className="grid grid-cols-1 gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] md:gap-10">
      <Link href={`/products/${product.id}`} className="press-card flex items-center gap-5 rounded-2xl bg-[#f1efec] p-5">
        <ProductPicture key={product.id} product={product} className="enter h-52 w-2/5 shrink-0 sm:h-64" />
        <span className="min-w-0"><span className="block text-stone-600">{product.brand}</span><b className="mb-1 line-clamp-3 text-xl">{product.name}</b><PriceLine product={product} /></span>
      </Link>
      <ol>
        {products.map((item, index) => (
          <li key={item.id}><button type="button" aria-pressed={picked === index} onClick={() => setPicked(index)} className="flex min-h-14 w-full items-center gap-4 rounded-xl border-2 border-transparent px-4 text-left hover:bg-stone-100 aria-pressed:border-ink aria-pressed:font-bold"><b className="w-5 text-xl tabular-nums">{index + 1}</b><span className="min-w-0 flex-1 truncate">{item.brand} {item.name}</span><span className="tabular-nums">{won(item.salePrice)}</span></button></li>
        ))}
      </ol>
    </div>
  );
}

const Ranking = () => <Loaded query={useProductList({ sort: "popular", limit: 5 })} loading={<BoxLoading />}>{(products) => <RankingList products={products} />}</Loaded>;

function BrandRow({ brand }: { brand: string }) {
  return <Loaded query={useProductList({ brand: [brand], limit: 8 })}>{(products) => <ProductRow products={products} />}</Loaded>;
}
function Brands() {
  const query = useBrands();
  const names = query.data ?? [];
  const [picked, setPicked] = useState("");
  const brand = picked || names[0];
  if (query.isError && !query.data) return <LoadFailed what="브랜드를" error={query.error} onRetry={() => void query.refetch()} />;
  if (!brand) return <BoxLoading />;
  return (
    <>
      <Choices hideLegend legend="브랜드" value={brand} onChange={setPicked} options={names.map((name) => ({ value: name, label: name }))} />
      <div key={brand} className="enter mt-5"><div className="mb-5"><BrandBadges brand={brand} count={4} /></div><BrandRow brand={brand} /><Link href={`/brand/${encodeURIComponent(brand)}`} className="press mt-3 inline-flex min-h-11 items-center font-bold underline underline-offset-4">{brand} 모두 보기</Link></div>
    </>
  );
}
const OnSale = () => <Loaded query={useProductList({ onSale: true, sort: "sale", limit: 4 })}>{(products) => <ProductGrid products={products} />}</Loaded>;

const pictureOf = (id: string) => sampleProducts.find((product) => product.id === id)!;

const shortcuts = [
  { href: "/today", label: "오늘 뭐 입지", icon: CloudSun }, { href: "/photo", label: "사진으로 찾기", icon: Camera }, { href: "/taste", label: "추구미 찾기", icon: Sparkles }, { href: "/styles", label: "스타일 입기", icon: Shirt },
  { href: "/mirror", label: "거울로 보기", icon: ScanFace }, { href: "/gift/knit", label: "선물하기", icon: Gift }, { href: "/me/coupons", label: "쿠폰", icon: Ticket },
];

export function HomePage() {
  const place = usePlace();
  const newShop = useNewShop();
  const posts = useLife((state) => state.posts);
  const taste = useLife((state) => state.taste);
  const { member, account, personalized } = useShop();
  const personalize = usePersonalize();
  const wantsFit = !SERVER && !!member && personalized;
  // 몸에 맞는 옷이 한 벌도 없으면 빈칸 대신 인기 상품을 보여 준다.
  const fitting = useProductList({ sort: "popular", fit: wantsFit ? "only" : undefined, limit: 6 });
  const isPersonal = wantsFit && fitting.data?.items.length !== 0;
  const newest = useProductList({ sort: "new", limit: 24 });
  const chosen = useProductList({ sort: "popular", fit: isPersonal ? "only" : undefined, limit: 6 });
  const { seen, alike: found } = useRecentProducts().data ?? { seen: [], alike: [] };
  // 몸에 안 맞는 옷은 닮았어도 권하지 않는다. 치수를 몰라 잴 수 없는 옷은 남긴다.
  const fitsMe = (product: Product) => { const fit = member && bestFit(member.body, product, member.preference); return !fit?.known || fit.wearable; };
  const alike = personalized ? found.filter(fitsMe).slice(0, 8) : [];
  // 본 옷이 쌓이기 전에는 가입할 때 고른 추구미로 고른다.
  const forTaste = alike.length > 0 || !taste || !personalized ? alike : (newest.data?.items ?? []).filter(({ detail }) => tastes[taste as Taste].details.includes(detail)).slice(0, 8);

  return (
    <>
      <div className="lg:border-b lg:border-stone-300">
        <h1 className="sr-only">Take a Look 홈</h1>
        <div className="mx-auto max-w-[1240px] lg:flex lg:px-7">
          <KindList className="hidden w-52 shrink-0 content-center border-x border-stone-300 px-2 lg:grid" />
          {newest.data?.items.length ? <Banner products={newest.data.items} member={member} personalized={personalized} place={place} /> : <div className="min-h-[430px] flex-1 bg-sun">{newest.isError && <div className="p-8"><LoadFailed what="새 옷을" error={newest.error} onRetry={() => void newest.refetch()} /></div>}</div>}
        </div>
      </div>
      <KindShortcuts />
      <div className="wrap pt-8">
        <ul className="no-bar -mx-4 mb-8 flex gap-2 overflow-x-auto px-4 lg:mx-0 lg:grid lg:grid-cols-7 lg:px-0">{shortcuts.map(({ href, label, icon: Icon }) => <li key={href}><Link href={href} className="press flex min-h-13 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-stone-100 px-4 font-bold hover:bg-stone-200"><Icon size={21} />{label}</Link></li>)}</ul>
        <div className="-mt-6 grid gap-x-12 lg:grid-cols-2">
          <PairSection title={isPersonal ? `${member.name} 님 맞춤 추천` : "인기 상품"} more={isPersonal ? "/list/all?fit=only" : "/list/ranking"} query={chosen} />
          <PairSection title="신상품" more="/list/new" query={newest} beside={chosen} />
        </div>
        {forTaste.length > 0 && <Section title="취향 맞춤 추천"><ProductRow products={forTaste} /></Section>}
        <Later place={place} name="ranking" height={430}><Section title="베스트 랭킹" more="/list/ranking"><Ranking /></Section></Later>
        {newShop?.place === "홈 신규 입점" && <Section title="신규 입점"><NewShopStrip /></Section>}
        <Later place={place} name="posts" height={560}><Section title="룩로그" more="/community"><ul className="diary no-bar -mx-4 flex items-start gap-6 overflow-x-auto px-5 py-8 lg:mx-0 lg:grid lg:grid-cols-4 lg:rounded-2xl lg:px-7">{posts.slice(0, 4).map((post) => <li key={post.id} className="w-[62%] shrink-0 sm:w-[34%] lg:w-auto"><PostCard post={post} /></li>)}</ul></Section></Later>
        {!SERVER && <Later place={place} name="brands" height={560}><Section title="인기 브랜드"><Brands /></Section></Later>}
        <Later place={place} name="sale" height={480}><Section title="세일 특가" more="/list/sale"><OnSale /></Section></Later>
        {seen.length > 0 && <Later place={place} name="seen" height={460}><Section title="최근 본 상품"><ProductRow products={seen} /></Section></Later>}
        {(member || account) && <div className="mt-14 border-t border-stone-300 pt-4"><Toggle label="맞춤 추천받기" checked={personalized} onChange={(value) => personalize.mutate(value)} />{personalize.error && <p role="alert" className="font-bold text-alert">바꾸지 못했어요. {personalize.error.message}</p>}</div>}
      </div>
    </>
  );
}
