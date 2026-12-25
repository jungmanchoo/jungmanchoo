"use client";
import { Camera, ChevronRight, Search, Store, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useSuggestions } from "@/api/queries";
import { useLife } from "@/features/shell/life-store";

/* 추천 키워드와 급상승 검색어는 서버가 생기기 전까지 정해 둔 값이다. 숫자는 한 시간 전보다 오르내린 칸 수. */
const suggested = ["코트", "재킷", "와이드", "니트", "플리츠 스커트", "느린오후"];
const rising: [string, number][] = [["싱글 롱 코트", 3], ["코듀로이 팬츠", 5], ["라운드 니트", 0], ["와이드 데님", -1], ["크롭 재킷", 2], ["브이넥 니트", -2], ["일자 슬랙스", 0], ["플리츠 스커트", 1], ["셔츠 재킷", -3], ["옥스퍼드 셔츠", 0]];

const Moved = ({ by }: { by: number }) => by === 0
  ? <span aria-label="그대로" className="hidden w-7 text-center text-stone-500 sm:block">-</span>
  : <span aria-label={`${Math.abs(by)}칸 ${by > 0 ? "오름" : "내림"}`} className={`hidden w-7 text-center text-sm sm:block font-bold tabular-nums ${by > 0 ? "text-alert" : "text-[#1d5fb8]"}`}>{by > 0 ? "▲" : "▼"}{Math.abs(by)}</span>;

/** 찾는 말과 같은 글자를 도드라지게 한다. */
function Matched({ text, word }: { text: string; word: string }) {
  const at = text.indexOf(word);
  return at < 0 ? text : <>{text.slice(0, at)}<b className="text-alert">{word}</b>{text.slice(at + word.length)}</>;
}

/** 위쪽 검색창. 누르면 최근 검색어, 추천 키워드, 급상승 검색어가 열리고, 적는 동안 상품과 브랜드를 보여 준다. */
export function SearchBox() {
  const router = useRouter();
  const params = useSearchParams();
  const path = usePathname();
  const search = path === "/search" ? params.get("q") ?? "" : "";
  const { searches, put } = useLife();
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

  const typed = text.trim();
  const go = (word: string) => {
    setIsOpen(false);
    setText(word);
    if (word) put({ searches: [word, ...searches.filter((item) => item !== word)].slice(0, 5) });
    router.push(word ? `/search?q=${encodeURIComponent(word)}` : "/list/all");
  };
  const row = "flex min-h-12 w-full items-center gap-3 rounded-lg px-3 text-left hover:bg-stone-100";

  return (
    <form role="search" className="relative order-last w-full md:order-none md:max-w-xl md:flex-1"
      onFocus={() => setIsOpen(true)} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setIsOpen(false); }}
      onKeyDown={(event) => event.key === "Escape" && setIsOpen(false)} onSubmit={(event) => { event.preventDefault(); go(typed); }}>
      <div className="flex h-12 items-center rounded-full border-2 border-ink pl-5 pr-1 focus-within:ring-4 focus-within:ring-sun">
        <label htmlFor="site-search" className="sr-only">상품 검색</label>
        <input id="site-search" autoComplete="off" value={text} onChange={(event) => { setText(event.target.value); setIsOpen(true); }} placeholder="슬랙스, 니트, 브랜드 이름" className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-stone-500" />
        <Link href="/photo" aria-label="사진으로 찾기" className="press grid size-10 place-items-center rounded-full hover:bg-stone-100"><Camera size={22} /></Link>
        <button type="submit" aria-label="검색" className="grid size-10 place-items-center rounded-full hover:bg-stone-100"><Search size={21} strokeWidth={2.4} /></button>
      </div>
      {isOpen && (!typed || brands.length + names.length > 0) && (
        // Safari는 단추를 눌러도 포커스를 주지 않아서, 상자가 포커스를 받아야 고르기 전에 닫히지 않는다.
        <div tabIndex={-1} className="no-bar absolute inset-x-0 top-full z-40 mt-2 max-h-[70vh] overflow-y-auto rounded-2xl border border-stone-300 bg-white shadow-xl">
          {typed ? <ul className="p-2">
            {brands.map((brand) => <li key={brand}><Link href={`/brand/${encodeURIComponent(brand)}`} onClick={() => setIsOpen(false)} className={row}><Store size={18} className="shrink-0 text-stone-500" /><span className="flex-1"><Matched text={brand} word={typed} /></span><span className="flex items-center text-sm text-stone-600">브랜드관<ChevronRight size={16} /></span></Link></li>)}
            {names.map((name) => <li key={name}><button type="button" onClick={() => go(name)} className={row}><Search size={18} className="shrink-0 text-stone-500" /><span className="flex-1"><Matched text={name} word={typed} /></span></button></li>)}
          </ul> : <div className="grid gap-7 p-5 sm:p-6">
            {searches.length > 0 && <section>
              <div className="flex min-h-11 items-center justify-between"><h2 className="text-lg font-black">최근 검색어</h2><button type="button" onClick={() => put({ searches: [] })} className="min-h-11 px-1 text-[15px] text-stone-600 underline underline-offset-4">전체 삭제</button></div>
              <ul className="mt-1 flex flex-wrap gap-2">{searches.map((word) => <li key={word} className="flex items-center rounded-full border border-stone-300 hover:border-ink"><button type="button" onClick={() => go(word)} className="min-h-11 pl-4 pr-1">{word}</button><button type="button" aria-label={`${word} 지우기`} onClick={() => put({ searches: searches.filter((item) => item !== word) })} className="grid h-11 w-10 place-items-center text-stone-500"><X size={16} /></button></li>)}</ul>
            </section>}
            <section>
              <h2 className="text-lg font-black">추천 키워드</h2>
              <ul className="mt-2 flex flex-wrap gap-2">{suggested.map((word) => <li key={word}><button type="button" onClick={() => go(word)} className="min-h-11 rounded-full bg-sunlight px-4 font-medium hover:bg-sun">{word}</button></li>)}</ul>
            </section>
            <section>
              <div className="flex items-baseline justify-between"><h2 className="text-lg font-black">급상승 검색어</h2><span className="text-sm text-stone-600">오늘 21:00 기준</span></div>
              <ol className="mt-2 grid grid-flow-col grid-cols-2 grid-rows-5 gap-x-2 sm:gap-x-5">{rising.map(([word, moved], index) => <li key={word}><button type="button" onClick={() => go(word)} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-1 sm:gap-3 text-left hover:bg-stone-100"><b className={`w-6 text-center text-lg tabular-nums ${index < 3 ? "text-alert" : ""}`}>{index + 1}</b><span className="min-w-0 flex-1 truncate">{word}</span><Moved by={moved} /></button></li>)}</ol>
            </section>
          </div>}
        </div>
      )}
    </form>
  );
}
