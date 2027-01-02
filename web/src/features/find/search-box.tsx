"use client";
import { Camera, ChevronRight, Search, Store, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api } from "@/api/client";
import { usePopularSearches, useSuggestions } from "@/api/queries";
import { useLife } from "@/features/shell/life-store";
import { shows } from "@/features/shell/unready";
import { tellUnready } from "@/features/v2/notice";

/* 임시: 서버가 추천 키워드를 줄 때까지 정해 둔 값이다. 검색은 상품 이름에 그대로 적힌 말만 찾으므로, 바꿀 때는 찾는 옷이 있는지 먼저 검색해 본다. */
const suggested = ["재킷", "데님", "니트", "셔츠", "스커트"];
/** 이보다 적으면 순위로 보이지 않아서 보여 주지 않는다. */
const MIN_POPULAR = 5;

/** 찾는 말과 같은 글자를 도드라지게 한다. */
function Matched({ text, word }: { text: string; word: string }) {
  const at = text.toLowerCase().indexOf(word.toLowerCase());
  return at < 0 ? text : <>{text.slice(0, at)}<b className="text-alert">{text.slice(at, at + word.length)}</b>{text.slice(at + word.length)}</>;
}

/** 위쪽 검색창. 누르면 최근 검색어, 추천 키워드, 인기 검색어가 열리고, 적는 동안 상품과 브랜드를 보여 준다. v2는 새 디자인의 모양과 주소를 쓴다. 원래 주소로 옮기면 지운다. */
export function SearchBox({ v2 }: { v2?: boolean }) {
  const router = useRouter();
  const params = useSearchParams();
  const path = usePathname();
  const search = path === (v2 ? "/v2" : "/search") ? params.get("q") ?? "" : "";
  const { searches, counted, put } = useLife();
  const [text, setText] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  useEffect(() => setText(search), [search]);
  useEffect(() => setIsOpen(false), [path]);
  // 글자를 칠 때마다 묻지 않고 잠깐 멈추면 묻는다.
  const [asked, setAsked] = useState("");
  useEffect(() => {
    const timer = window.setTimeout(() => setAsked(text.trim()), 150);
    return () => window.clearTimeout(timer);
  }, [text]);
  const { brands, names } = useSuggestions(asked).data ?? { brands: [], names: [] };
  const popular = usePopularSearches(isOpen).data ?? [];

  const typed = text.trim();
  const go = (word: string) => {
    setIsOpen(false);
    setText(word);
    if (word) put({ searches: [word, ...searches.filter((item) => item !== word)].slice(0, 5) });
    const q = encodeURIComponent(word);
    // 검색을 닫으면 보던 탭으로 돌아가게 탭도 주소에 남긴다.
    const tab = params.get("tab");
    if (v2) router.push(word ? `/v2?q=${q}${tab ? `&tab=${encodeURIComponent(tab)}` : ""}` : "/v2?tab=all", { scroll: false });
    else router.push(word ? `/search?q=${q}` : "/list/all");
  };
  /** 직접 적어서 찾은 말만 센다. 추천 키워드나 순위를 누른 것까지 세면 이미 보이는 말만 계속 올라간다. 누른 말이 검색창에 채워진 채로 Enter를 눌러도 세지 않는다. */
  const count = (word: string) => {
    const day = new Date().toDateString();
    const words = counted.day === day ? counted.words : [];
    if (!word || words.includes(word)) return;
    put({ counted: { day, words: [...words, word] } });
    // 세지 못해도 검색은 그대로 된다.
    void api.countSearch(word).catch(() => {});
  };
  /** 지운 검색어는 센 말에서도 지워 브라우저에 남기지 않는다. */
  const forget = (word: string) => put({ searches: searches.filter((item) => item !== word), counted: { ...counted, words: counted.words.filter((item) => item !== word) } });
  const row = "flex min-h-12 w-full items-center gap-3 rounded-lg px-3 text-left hover:bg-stone-100";

  return (
    <form role="search" className={`relative w-full ${v2 ? "" : "order-last md:order-none md:max-w-xl md:flex-1"}`}
      onFocus={() => setIsOpen(true)} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setIsOpen(false); }}
      onKeyDown={(event) => event.key === "Escape" && setIsOpen(false)} onSubmit={(event) => { event.preventDefault(); if (typed !== search) count(typed); go(typed); }}>
      <div className={`flex items-center ${v2 ? "h-11 flex-row-reverse rounded-[10px] border border-[#8b847c] pl-1 pr-3 focus-within:border-ink lg:h-[46px]" : "h-12 rounded-full border-2 border-ink pl-5 pr-1 focus-within:ring-4 focus-within:ring-sun"}`}>
        <label htmlFor="site-search" className="sr-only">상품 검색</label>
        <input id="site-search" autoComplete="off" value={text} onChange={(event) => { setText(event.target.value); setIsOpen(true); }} placeholder={v2 ? "상품 검색" : "니트, 데님, 브랜드 이름"} className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-stone-500" />
        {shows.photoSearch && !v2 && <Link href="/photo" aria-label="사진으로 찾기" className="press grid size-10 place-items-center rounded-full hover:bg-stone-100"><Camera size={22} /></Link>}
        <button type="submit" aria-label="검색" className="grid size-10 place-items-center rounded-full hover:bg-stone-100"><Search size={21} strokeWidth={v2 ? 1.8 : 2.4} /></button>
      </div>
      {isOpen && (!typed || brands.length + names.length > 0) && (
        // Safari는 단추를 눌러도 포커스를 주지 않아서, 상자가 포커스를 받아야 고르기 전에 닫히지 않는다.
        <div tabIndex={-1} className="no-bar absolute inset-x-0 top-full z-40 mt-2 max-h-[70vh] overflow-y-auto rounded-2xl border border-stone-300 bg-white shadow-xl">
          {typed ? <ul className="p-2">
            {brands.map((brand) => {
              const inside = <><Store size={18} className="shrink-0 text-stone-500" /><span className="flex-1"><Matched text={brand} word={typed} /></span><span className="flex items-center text-sm text-stone-600">브랜드관<ChevronRight size={16} /></span></>;
              return <li key={brand}>{v2 ? <button type="button" onClick={() => { setIsOpen(false); tellUnready("브랜드관은"); }} className={row}>{inside}</button> : <Link href={`/brand/${encodeURIComponent(brand)}`} onClick={() => setIsOpen(false)} className={row}>{inside}</Link>}</li>;
            })}
            {names.map((name) => <li key={name}><button type="button" onClick={() => go(name)} className={row}><Search size={18} className="shrink-0 text-stone-500" /><span className="flex-1"><Matched text={name} word={typed} /></span></button></li>)}
          </ul> : <div className="grid gap-7 p-5 sm:p-6">
            {searches.length > 0 && <section>
              <div className="flex min-h-11 items-center justify-between"><h2 className="text-lg font-black">최근 검색어</h2><button type="button" onClick={() => put({ searches: [], counted: { day: "", words: [] } })} className="min-h-11 px-1 text-[15px] text-stone-600 underline underline-offset-4">전체 삭제</button></div>
              <ul className="mt-1 flex flex-wrap gap-2">{searches.map((word) => <li key={word} className="flex items-center rounded-full border border-stone-300 hover:border-ink"><button type="button" onClick={() => go(word)} className="min-h-11 pl-4 pr-1">{word}</button><button type="button" aria-label={`${word} 지우기`} onClick={() => forget(word)} className="grid h-11 w-10 place-items-center text-stone-500"><X size={16} /></button></li>)}</ul>
            </section>}
            <section>
              <h2 className="text-lg font-black">추천 키워드</h2>
              <ul className="mt-2 flex flex-wrap gap-2">{suggested.map((word) => <li key={word}><button type="button" onClick={() => go(word)} className="min-h-11 rounded-full bg-sunlight px-4 font-medium hover:bg-sun">{word}</button></li>)}</ul>
            </section>
            {popular.length >= MIN_POPULAR && <section>
              <div className="flex items-baseline justify-between"><h2 className="text-lg font-black">인기 검색어</h2><span className="text-sm text-stone-600">최근 7일</span></div>
              <ol className="mt-2 grid grid-flow-col grid-cols-2 grid-rows-5 gap-x-2 sm:gap-x-5">{popular.map((word, index) => <li key={word}><button type="button" onClick={() => go(word)} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-1 sm:gap-3 text-left hover:bg-stone-100"><b className={`w-6 text-center text-lg tabular-nums ${index < 3 ? "text-alert" : ""}`}>{index + 1}</b><span className="min-w-0 flex-1 truncate">{word}</span></button></li>)}</ol>
            </section>}
          </div>}
        </div>
      )}
    </form>
  );
}
