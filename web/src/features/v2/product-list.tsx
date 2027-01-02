"use client";
import { ChevronDown } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";
import type { ColorFamily } from "@/api/contract";
import { useProductPages } from "@/api/queries";
import { colorFamilies } from "@/features/catalog/color-family";
import { kindNames } from "@/features/catalog/listing";
import { guessesGirth } from "@/features/fit/body";
import { replaceQuery } from "@/features/shell/address";
import { LoadFailed, ProductsLoading } from "@/features/shell/loading";
import { useNear, usePlace } from "@/features/shell/place";
import { useShop } from "@/features/shell/shop-store";
import { priceBands, readList, sortedSizes, sortNames, tabs, type V2Sort } from "./list-query";
import { tellUnready } from "./notice";
import { Card, gridStyle } from "./product-card";

const chip = "press flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-4 text-[15px] font-medium";
const blackButton = "min-h-14 rounded-[10px] bg-ink px-6.5 text-[17px] font-bold text-white";

/** 펼치는 조건 단추. 고른 값이 있으면 노랗게 칠한다. */
const FilterChip = ({ label, picked, open, onClick }: { label: string; picked: string[]; open: boolean; onClick: () => void }) => (
  <button type="button" aria-expanded={open} onClick={onClick} className={`${chip} ${picked.length ? "border-ink bg-sun" : open ? "border-ink" : "border-[#8b847c]"}`}>
    {picked.length > 1 ? `${label} ${picked.length}` : picked[0] ?? label}<ChevronDown size={15} aria-hidden className={open ? "rotate-180" : ""} />
  </button>
);

const Option = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) => (
  <button type="button" aria-pressed={on} onClick={onClick} className={`${chip} border-transparent shadow-[0_1px_4px_#0000000f] ${on ? "bg-ink text-white" : "bg-white hover:border-ink/20"}`}>{children}</button>
);

type Panel = "kind" | "size" | "color" | "price" | "sort";

/** 탭이나 검색으로 찾은 상품. 탭이나 찾는 말이 바뀌면 부르는 쪽에서 새로 시작한다. */
export function ProductList() {
  usePlace();
  const params = useSearchParams();
  const { account, member, personalized, set } = useShop();
  const [open, setOpen] = useState<Panel | null>(null);
  const list = readList(params, { hasBody: !!member, canRecommend: !!member && personalized });
  const { q, tab, tabKinds, kind, sizes, colors, band, onlyFit, sort, query } = list;
  // 고를 수 있는 사이즈도 옷을 모두 받아야 안다.
  const needsAll = list.picksHere || open === "size";
  // 몸에 맞는 옷을 고를 때는 api가 스스로 모두 받는다. 그때 limit을 적으면 거기서 잘린다.
  const { data, error, isPending, isPlaceholderData, isFetchNextPageError, hasNextPage, isFetchingNextPage, fetchNextPage, refetch } = useProductPages(needsAll && !query.fit ? { ...query, limit: 50 } : query);
  useEffect(() => { if (needsAll && hasNextPage && !isFetchingNextPage && !isFetchNextPageError) void fetchNextPage(); }, [needsAll, hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage]);

  const received = (data?.pages.flatMap(({ items }) => items) ?? []).filter((product) => tabKinds.includes(product.kind));
  const products = sizes.length ? received.filter((product) => product.sizes.some(({ size }) => sizes.includes(size))) : received;
  const isCounted = !isPending && !isPlaceholderData && (!list.picksHere || !hasNextPage);
  const total = list.picksHere ? products.length : data?.pages[0].total ?? 0;
  const more = useNear(() => { if (!isFetchingNextPage) void fetchNextPage(); }, !needsAll && hasNextPage && !isFetchNextPageError, products.length);

  const change = (key: string, values: string[]) => {
    const next = new URLSearchParams(params);
    next.delete(key);
    values.forEach((value) => next.append(key, value));
    replaceQuery(next);
  };
  const flip = (key: string, values: string[], value: string) => change(key, values.includes(value) ? values.filter((item) => item !== value) : [...values, value]);
  const clear = () => { const next = new URLSearchParams(params); ["fit", "kind", "size", "color", "price"].forEach((key) => next.delete(key)); setOpen(null); replaceQuery(next); };
  /** 로그인하거나 체형을 넣고 돌아오면 내 사이즈만 보이게 한다. */
  const comeBack = () => { const next = new URLSearchParams(params); next.set("fit", "only"); set({ returnTo: `${window.location.pathname}?${next}` }); };
  const toggle = (panel: Panel) => setOpen(open === panel ? null : panel);

  const isFiltered = onlyFit || !!kind || sizes.length > 0 || colors.length > 0 || !!band;
  const title = q ? `‘${q}’ 검색 결과` : tabs[tab].name;
  const count = isCounted ? `${total}개` : "";

  if (q && !isFiltered && isCounted && data && total === 0) return (
    <section className="px-4 pt-9 lg:px-10 lg:pt-16">
      <h1 className="text-2xl font-bold tracking-[-0.04em] lg:text-[30px]">{title}</h1>
      <p className="mt-1.5 text-[#5c5650] lg:text-[17px]">맞는 상품이 없어요. AI에게 말하면 비슷한 옷을 찾아드려요</p>
      <button type="button" onClick={() => tellUnready("AI 채팅은")} className={`mt-5 ${blackButton}`}>AI에게 물어보기</button>
    </section>
  );

  const sortButton = <button type="button" aria-label={`정렬: ${sortNames[sort]}`} aria-expanded={open === "sort"} onClick={() => toggle("sort")} className="flex min-h-11 shrink-0 items-center gap-1.5 text-[15px] font-medium">{sortNames[sort]}<ChevronDown size={15} aria-hidden className={open === "sort" ? "rotate-180" : ""} /></button>;
  const panels: Record<Panel, ReactNode> = {
    kind: tabKinds.map((item) => <Option key={item} on={kind === item} onClick={() => change("kind", kind === item ? [] : [item])}>{kindNames[item]}</Option>),
    size: sortedSizes([...sizes, ...received.flatMap((product) => product.sizes.map(({ size }) => size))]).map((size) => <Option key={size} on={sizes.includes(size)} onClick={() => flip("size", sizes, size)}>{size}</Option>),
    color: (Object.keys(colorFamilies) as ColorFamily[]).map((color) => <Option key={color} on={colors.includes(color)} onClick={() => flip("color", colors, color)}>{colorFamilies[color].label}</Option>),
    price: (Object.keys(priceBands) as (keyof typeof priceBands)[]).map((key) => <Option key={key} on={band === key} onClick={() => change("price", band === key ? [] : [key])}>{priceBands[key].label}</Option>),
    sort: (Object.keys(sortNames) as V2Sort[]).filter((key) => key !== "recommended" || list.firstSort === key).map((key) => <Option key={key} on={sort === key} onClick={() => { change("sort", key === list.firstSort ? [] : [key]); setOpen(null); }}>{sortNames[key]}</Option>),
  };

  return (
    <section aria-label={title} className="min-h-[70vh] px-4 pt-4.5 lg:px-10 lg:pt-6.5">
      <div className="flex items-center gap-4">
        <div role="group" aria-label="필터" className="no-bar flex min-w-0 flex-1 gap-2 overflow-x-auto max-lg:-mx-4 max-lg:px-4">
          {member ? <button type="button" aria-pressed={onlyFit} onClick={() => change("fit", onlyFit ? [] : ["only"])} className={`${chip} ${onlyFit ? "border-ink bg-sun" : "border-[#8b847c]"}`}>내 사이즈만</button>
            : <Link href={account ? "/join" : "/login"} onClick={comeBack} className={`${chip} border-[#8b847c]`}>내 사이즈만</Link>}
          {tabKinds.length > 1 && <FilterChip label="종류" picked={kind ? [kindNames[kind]] : []} open={open === "kind"} onClick={() => toggle("kind")} />}
          <FilterChip label="사이즈" picked={sizes} open={open === "size"} onClick={() => toggle("size")} />
          <FilterChip label="색상" picked={colors.map((color) => colorFamilies[color].label)} open={open === "color"} onClick={() => toggle("color")} />
          <FilterChip label="가격" picked={band ? [priceBands[band].label] : []} open={open === "price"} onClick={() => toggle("price")} />
          {isFiltered && <button type="button" onClick={clear} className="min-h-11 shrink-0 px-2 text-[15px] font-medium underline underline-offset-4">초기화</button>}
        </div>
        <div className="max-lg:hidden">{sortButton}</div>
      </div>
      {open && <div role="group" aria-label={open === "sort" ? "정렬" : "고를 수 있는 값"} className="enter mt-3 flex flex-wrap gap-2 rounded-xl bg-[#f2f2f2] p-3">{panels[open]}{open === "size" && hasNextPage && <span role="status" className="self-center px-2 text-[15px] text-[#5c5650]">사이즈를 찾는 중</span>}</div>}
      <div className="mt-2 flex items-center justify-between lg:hidden"><p aria-live="polite" className="text-[15px] text-[#5c5650]">{count}</p>{sortButton}</div>

      <div className="mb-4.5 mt-5 lg:mb-6 lg:mt-9.5">
        <h1 className="text-2xl font-bold leading-[1.25] tracking-[-0.04em] lg:text-[30px]">{title}</h1>
        <p className="mt-1.5 min-h-6 text-[17px] text-[#5c5650] max-lg:hidden">{count}</p>
        {onlyFit && <p className="mt-1.5 text-[15px] text-[#5c5650]">{member && guessesGirth(member) && "짐작한 치수로 골랐어요. "}치수를 모르는 옷과 원피스는 뺐어요.</p>}
      </div>
      <div className={isPlaceholderData ? "opacity-50 transition-opacity delay-100" : ""}>
        {products.length > 0 ? <ul className={gridStyle}>{products.map((product) => <li key={product.id}><Card product={product} /></li>)}</ul>
          : isPending || (list.picksHere && hasNextPage && !isFetchNextPageError) ? <ProductsLoading count={8} className={gridStyle} />
          : !data ? <LoadFailed what="옷을" error={error} onRetry={() => void refetch()} />
          : !isFetchNextPageError && <div><p className="lg:text-[17px]">조건에 맞는 상품이 없어요</p>{isFiltered && <button type="button" onClick={clear} className={`mt-4 ${blackButton}`}>필터 초기화</button>}</div>}
      </div>
      {isFetchNextPageError ? <div className="mt-9"><LoadFailed what="다음 옷을" error={error} onRetry={() => void fetchNextPage()} /></div>
        : hasNextPage && !needsAll && <div key={products.length} ref={more} className="mt-9"><ProductsLoading className={gridStyle} /></div>}
    </section>
  );
}
