"use client";
import { Check, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import type { ColorFamily, ProductQuery } from "@/api/contract";
import { useBrands, useProductPages } from "@/api/queries";
import { replaceQuery } from "@/features/shell/address";
import { useMark } from "@/features/shell/life-store";
import { LoadFailed, ProductsLoading } from "@/features/shell/loading";
import { useNear, usePlace } from "@/features/shell/place";
import { useShop } from "@/features/shell/shop-store";
import { RangeBar } from "@/features/shell/range-bar";
import { Button, Empty, Sheet, Toggle } from "@/features/shell/ui";
import { guessesGirth, type Sex } from "@/features/fit/body";
import { ClerkPanic } from "@/features/clerk/clerk-face";
import { NewShopStrip, useNewShop } from "@/features/home/new-shop";
import type { GarmentKind } from "./catalog-types";
import { colorFamilies } from "./color-family";
import { kindNames, kinds, lists, type Sort, sortKeys, sorts } from "./listing";
import { ProductGrid } from "./product-card";

/** 가격 막대의 오른쪽 끝. 끝까지 밀면 위쪽 제한이 없다. */
const topPrice = 150000;
const manWon = (value: number) => `${value / 10000}만원`;
/** 주소의 "20000-60000"을 막대가 쓰는 두 값으로 바꾼다. */
const readPrice = (value: string | null): [number, number] => {
  const [from, to] = (value ?? "").split("-").map(Number);
  return from >= 0 && to > from && to <= topPrice ? [from, to] : [0, topPrice];
};
const pick = <T extends string>(value: string | null, options: object): T | undefined => (value && value in options ? (value as T) : undefined);

/** 새로 찾을 때마다 새 화면으로 시작해서, 뒤로 가면 앞서 찾은 목록의 보던 자리로 돌아간다. */
export function ListPage({ name }: { name: string }) {
  const q = useSearchParams().get("q") ?? "";
  return <List key={`${name} ${q}`} name={name} q={q} />;
}

/** 상품 목록. 고른 조건은 모두 주소에 적어서, 새로 고치거나 주소를 보내도 같은 목록이 열린다. */
function List({ name, q }: { name: string; q: string }) {
  usePlace();
  const router = useRouter();
  const params = useSearchParams();
  const { account, member, bodyFirst, set } = useShop();
  const [worn, setWorn] = useMark("wornList");
  const newShop = useNewShop();
  const [filterOpen, setFilterOpen] = useState(false);
  const list = lists[name] ?? lists.all;
  const hasKindPath = !!list.kind || name === "all";

  const kind = list.kind ?? pick<GarmentKind>(params.get("kind"), kindNames) ?? null;
  const sort = pick<Sort>(params.get("sort"), sorts) ?? list.sort;
  const brands = params.getAll("brand");
  const [minPrice, maxPrice] = readPrice(params.get("price"));
  const hasPrice = minPrice > 0 || maxPrice < topPrice;
  const colors = params.getAll("color").filter((value): value is ColorFamily => value in colorFamilies);
  const onlyFit = !!member && params.get("fit") === "only";
  // 홈의 맞춤 추천에서 "더 보기"로 오면 홈처럼 손님의 성별에 맞는 옷만 보여 준다.
  const gender = onlyFit ? pick<Sex>(params.get("gender"), { female: true, male: true }) : undefined;
  const query: ProductQuery = {
    q: q || undefined, kind: kind ?? undefined, gender, brand: brands.length ? brands : undefined, minPrice: minPrice || undefined, maxPrice: maxPrice < topPrice ? maxPrice : undefined, color: colors.length ? colors : undefined,
    onSale: list.onlySale, fit: onlyFit ? "only" : member && bodyFirst ? "first" : undefined, sort,
  };
  const { data, error, isPending, isPlaceholderData, isFetchNextPageError, hasNextPage, isFetchingNextPage, fetchNextPage, refetch } = useProductPages(query);
  const allBrands = useBrands().data ?? [];
  const products = data?.pages.flatMap((page) => page.items) ?? [];
  const total = data?.pages[0].total ?? 0;
  const more = useNear(() => { if (!isFetchingNextPage) void fetchNextPage(); }, hasNextPage && !isFetchNextPageError, products.length);

  const change = (key: string, values: string[]) => {
    const next = new URLSearchParams(params);
    next.delete(key);
    values.forEach((value) => next.append(key, value));
    replaceQuery(next);
  };
  const setKind = (next: GarmentKind | null) => {
    if (hasKindPath) router.push(`/list/${next ?? "all"}${params.size > 0 ? `?${params}` : ""}`);
    else change("kind", next ? [next] : []);
  };
  /** 체형을 넣고 돌아오면 맞는 옷만 보이게 한다. */
  const comeBack = () => { const next = new URLSearchParams(params); next.set("fit", "only"); set({ returnTo: `${window.location.pathname}?${next}` }); };
  const clear = () => { const next = new URLSearchParams(); if (q) next.set("q", q); replaceQuery(next); };
  const filterCount = brands.length + Number(hasPrice) + colors.length + Number(onlyFit);
  const title = q ? `"${q}" 검색 결과` : list.title;

  const filters = (
    <div className="grid gap-6 lg:grid-cols-[auto_auto] lg:justify-start lg:gap-x-14">
      {allBrands.length > 0 && <fieldset>
        <legend className="mb-2 font-bold">브랜드</legend>
        <div className="flex flex-wrap gap-x-6">
          {allBrands.map((brand) => (
            <label key={brand} className="inline-flex min-h-11 cursor-pointer items-center gap-2.5">
              <input type="checkbox" name="brand" checked={brands.includes(brand)} className="size-5 accent-ink" onChange={(event) => change("brand", event.target.checked ? [...brands, brand] : brands.filter((item) => item !== brand))} />{brand}
            </label>
          ))}
        </div>
      </fieldset>}
      <RangeBar legend="가격" max={topPrice} step={10000} marks={[0, 50000, 100000, topPrice]} format={manWon} value={[minPrice, maxPrice]} onChange={([from, to]) => change("price", from === 0 && to === topPrice ? [] : [`${from}-${to}`])} />
      <fieldset className="min-w-0 lg:col-span-2">
        <legend className="mb-2 font-bold">색상</legend>
        <div className="grid grid-cols-5 gap-y-3 sm:flex sm:flex-wrap sm:gap-x-3">
          {(Object.keys(colorFamilies) as ColorFamily[]).map((key) => { const { label, hex } = colorFamilies[key]; const on = colors.includes(key); return (
            <label key={key} className="group flex w-14 cursor-pointer flex-col items-center gap-1.5 text-sm max-sm:w-auto">
              <input type="checkbox" name="color" checked={on} className="peer sr-only" onChange={() => change("color", on ? colors.filter((item) => item !== key) : [...colors, key])} />
              <span style={{ background: hex }} className="grid size-11 place-items-center rounded-full border border-black/15 ring-ink ring-offset-3 ring-offset-white transition-transform group-hover:scale-105 peer-checked:ring-2 peer-focus-visible:ring-4 peer-focus-visible:ring-sun lg:ring-offset-stone-100">
                {on && <Check size={21} strokeWidth={3} color={key === "white" || key === "beige" ? "#222" : "#fff"} />}
              </span>
              <span className={on ? "font-bold" : "text-stone-700"}>{label}</span>
            </label>
          ); })}
        </div>
      </fieldset>
      {member ? <div className="flex flex-wrap items-end gap-x-8"><Toggle label="내 몸에 맞는 옷만" checked={onlyFit} onChange={(on) => change("fit", on ? ["only"] : [])} /><Toggle label="내 몸에 맞는 옷 먼저" checked={bodyFirst} onChange={(value) => set({ bodyFirst: value })} /></div>
        : <p>키와 몸무게를 적으면 내 몸에 맞는 옷만 볼 수 있어요. {(account ? [["/join", "체형 입력"]] : [["/join", "회원가입"], ["/login", "로그인"]]).map(([href, label]) => <Link key={href} href={href} onClick={comeBack} className="press mr-3 inline-flex min-h-11 items-center font-bold underline underline-offset-4">{label}</Link>)}</p>}
    </div>
  );

  return (
    <div className="wrap pt-8 lg:pt-10">
      <h1 className="title">{title}</h1>
      {name === "new" && newShop?.place === "신상품 목록" && <div className="mt-5"><NewShopStrip /></div>}
      <div role="group" aria-label="종류" className="no-bar -mx-4 mt-5 flex overflow-x-auto px-4 max-lg:gap-2 lg:mx-0 lg:grid lg:grid-cols-5 lg:divide-x lg:divide-stone-300 lg:border lg:border-stone-300 lg:px-0">
        {[null, ...kinds].map((item) => (
          <button key={item ?? "all"} type="button" aria-pressed={kind === item} onClick={() => setKind(item)}
            className="min-h-11 shrink-0 bg-white px-5 font-medium hover:bg-stone-100 aria-pressed:bg-ink aria-pressed:font-bold aria-pressed:text-white max-lg:rounded-full max-lg:border max-lg:border-stone-300 lg:min-h-13 lg:text-left">
            {item ? kindNames[item] : "전체"}
          </button>
        ))}
      </div>
      <div className="mt-6 hidden rounded-2xl bg-stone-100 p-6 lg:block">{filters}</div>

      <div className="mb-6 mt-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-b border-ink pb-1">
        <div className="flex flex-wrap items-center gap-x-6"><p aria-live="polite" className="text-lg">옷 <b className="tabular-nums">{isPending ? "" : total}</b>벌</p>{member && <Toggle label="내가 입은 모습" checked={worn === "yes"} onChange={(value) => setWorn(value ? "yes" : "")} />}</div>
        <div className="flex items-center">
          <div role="group" aria-label="순서" className="hidden xl:flex">
            {sortKeys.map((key) => <button key={key} type="button" aria-pressed={sort === key} onClick={() => change("sort", key === list.sort ? [] : [key])} className="min-h-11 rounded-lg px-2.5 text-stone-600 hover:text-ink aria-pressed:font-bold aria-pressed:text-ink">{sorts[key].label}</button>)}
          </div>
          <select aria-label="순서" value={sort} onChange={(event) => change("sort", event.target.value === list.sort ? [] : [event.target.value])} className="min-h-11 bg-white px-1 font-medium xl:hidden">
            {sortKeys.map((key) => <option key={key} value={key}>{sorts[key].label}</option>)}
          </select>
          <button type="button" onClick={() => setFilterOpen(true)} className="ml-2 inline-flex min-h-11 items-center gap-2 rounded-lg px-2 font-bold lg:hidden"><SlidersHorizontal size={19} />필터{filterCount > 0 && ` ${filterCount}`}</button>
        </div>
      </div>
      {onlyFit && <p className="mb-6 text-stone-700">맞는 사이즈가 있는 옷만 모았어요. 치수를 모르는 옷과 원피스는 맞는지 알 수 없어서 뺐어요.{guessesGirth(member) && " 짐작한 치수로 골라서 실제와 다를 수 있어요."}{gender && <> 다른 성별의 옷도 뺐어요. <button type="button" onClick={() => change("gender", [])} className="min-h-11 font-bold text-ink underline underline-offset-4">다른 성별의 옷도 보기</button></>}</p>}
      <div className={isPlaceholderData ? "opacity-50 transition-opacity delay-100" : ""}>
        {isPending ? <ProductsLoading count={8} />
          : !data ? <LoadFailed what="옷을" error={error} onRetry={() => void refetch()} />
          : products.length > 0 ? <ProductGrid products={products} families={colors} worn={worn === "yes"} ranked={list.isRanking && sort === "popular" && !bodyFirst && !onlyFit} />
          : <Empty picture={<ClerkPanic className="w-52 sm:w-60" />} title={q && filterCount === 0 && !kind ? `"${q}"에 맞는 옷이 없어요` : "조건에 맞는 옷이 없어요"}><Button onClick={() => (q && filterCount === 0 && !kind ? router.push("/list/all") : clear())}>{q && filterCount === 0 && !kind ? "전체보기" : "조건 모두 지우기"}</Button></Empty>}
      </div>
      {isFetchNextPageError ? <div className="mt-9"><LoadFailed what="다음 옷을" error={error} onRetry={() => void fetchNextPage()} /></div> : hasNextPage && <div key={products.length} ref={more} className="mt-9"><ProductsLoading /></div>}

      <Sheet title="필터" open={filterOpen} onClose={() => setFilterOpen(false)} action={<Button className="w-full" onClick={() => setFilterOpen(false)}>옷 {total}벌 보기</Button>}>{filterOpen && filters}</Sheet>
    </div>
  );
}
