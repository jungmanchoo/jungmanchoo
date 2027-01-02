"use client";
import { ChevronLeft, ChevronRight, Copy, LayoutGrid, List } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { replaceQuery } from "@/features/shell/address";
import { sampleNote } from "./sample-style";
import { TopBar } from "./shell";
import { reportPages } from "./style-report-pages";

const last = reportPages.length;
/** 목차에서 누르면 첫 장으로 간다. short는 웹의 목차 단추에 적는 이름이다. */
const chapters = [
  { name: "내 체형", pages: [2, 3] },
  { name: "어울리는 옷", pages: [4] },
  { name: "같은 체형의 연예인", short: "연예인", pages: [5, 6] },
  { name: "끌린 룩", pages: [7, 8, 9] },
];

const toPage = (text: string | null) => { const asked = Number(text ?? 1); return Number.isInteger(asked) && asked >= 1 && asked <= last ? asked : 1; };
/** 보는 장을 주소에 적는다. 장을 넘겨도 방문 기록은 쌓지 않아서, 뒤로 가면 리포트를 열기 전 화면으로 간다. */
function show(next: number) {
  if (next < 1 || next > last) return;
  replaceQuery(new URLSearchParams({ page: String(next) }));
  window.scrollTo(0, 0);
}
/** 빠르게 이어서 넘기면 화면이 아직 앞 장일 수 있어서, 그린 장이 아니라 주소의 장에서 센다. */
const move = (by: 1 | -1) => show(toPage(new URLSearchParams(window.location.search).get("page")) + by);

function Contents({ page, onPick }: { page: number; onPick: (page: number) => void }) {
  const row = "flex h-12 w-full items-center gap-2.5 rounded-[10px] px-3.5 text-left text-[17px] font-medium hover:bg-ink/6 aria-[current]:bg-ink aria-[current]:font-bold aria-[current]:text-white";
  return (
    <nav aria-label="스타일 리포트 목차" className="w-59 rounded-[18px] bg-white p-2 text-ink shadow-[0_18px_50px_#0000003d]">
      <Link href="/v2/style" className={row}><LayoutGrid size={18} />스타일 리포트</Link>
      <hr className="mx-3.5 my-1.5 border-ink/12" />
      {chapters.map(({ name, pages }) => <button key={name} type="button" aria-current={pages.includes(page) ? "true" : undefined} onClick={() => onPick(pages[0])} className={row}>{name}</button>)}
      <p className="px-3.5 pb-1.5 pt-2 text-[13px] leading-normal text-[#5c5650]">{sampleNote}</p>
    </nav>
  );
}

/** 새 디자인의 스타일 리포트. 열 장을 옆으로 넘겨 본다. 아직 모양만 있다(docs/specs/web-v2.md의 "내 스타일"). */
export function StyleReport() {
  const page = toPage(useSearchParams().get("page"));
  const [isOpen, setIsOpen] = useState(false);
  const contents = useRef<HTMLDivElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const chapter = chapters.find(({ pages }) => pages.includes(page));
  const here = chapter?.short ?? chapter?.name ?? "목차";
  const turn = (next: number) => { setIsOpen(false); show(next); };
  const turnBy = (by: 1 | -1) => { setIsOpen(false); move(by); };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      // 휴대폰 메뉴나 AI 채팅 창을 쓰는 동안에는 넘기지 않는다.
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || (event.target as Element).closest("input, textarea, dialog")) return;
      if (event.key === "Escape") setIsOpen(false);
      if (!isOpen && event.key === "ArrowLeft") move(-1);
      if (!isOpen && event.key === "ArrowRight") move(1);
    };
    const onPress = (event: PointerEvent) => { if (!contents.current?.contains(event.target as Node)) setIsOpen(false); };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPress);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("pointerdown", onPress); };
  });

  const arrow = "absolute top-[calc(50dvh-25px)] grid size-12.5 place-items-center rounded-full bg-white text-ink shadow-[0_6px_20px_#0000002b] hover:bg-ink hover:text-white max-lg:hidden";
  const smallArrow = "press grid h-11 w-10 place-items-center disabled:opacity-25";
  const Page = reportPages[page - 1];
  return (
    <>
      <TopBar title="내 스타일" hasCart={false} />
      {/* 휴대폰의 장은 글이 양옆 끝까지 차 있어서, 넘기는 단추를 글을 가리지 않는 위쪽 줄의 오른쪽에 둔다. */}
      <div className="fixed right-1 top-0 z-20 flex h-14 items-center lg:hidden">
        <button type="button" aria-label="이전 장" disabled={page === 1} onClick={() => turnBy(-1)} className={smallArrow}><ChevronLeft size={22} /></button>
        <span aria-hidden className="min-w-9 text-center text-[13px] tabular-nums text-[#5c5650]">{page}/{last}</span>
        <button type="button" aria-label="다음 장" disabled={page === last} onClick={() => turnBy(1)} className={smallArrow}><ChevronRight size={22} /></button>
      </div>
      <h1 className="sr-only max-lg:hidden">스타일 리포트</h1>
      <div className="sticky top-14 z-10 h-0 lg:top-0">
        {page > 1 && <button type="button" aria-label="이전 장" onClick={() => turnBy(-1)} className={`${arrow} left-2.5`}><ChevronLeft size={20} /></button>}
        {page < last && <button type="button" aria-label="다음 장" onClick={() => turnBy(1)} className={`${arrow} right-2.5`}><ChevronRight size={20} /></button>}
        <div ref={contents} className="absolute right-4 top-3 flex flex-col items-end gap-2 lg:right-14 lg:top-5">
          <button type="button" aria-expanded={isOpen} aria-label={`목차, 지금은 ${here} ${last}장 가운데 ${page}장`} onClick={() => setIsOpen(!isOpen)}
            className={`flex size-11 items-center justify-center gap-2.5 whitespace-nowrap rounded-full bg-white text-[17px] text-ink shadow-[0_0_0_1px_#17130f1f,0_4px_14px_#0000001f] lg:h-12.5 lg:w-auto lg:pl-4 lg:pr-5 lg:shadow-[0_6px_20px_#0000002b] ${isOpen ? "max-lg:hidden" : ""}`}>
            <Copy size={21} className="-scale-x-100 lg:hidden" /><List size={20} className="max-lg:hidden" /><b className="max-lg:hidden">{here}</b><span className="text-[#5c5650] max-lg:hidden">{page} / {last}</span>
          </button>
          {isOpen && <Contents page={page} onPick={turn} />}
        </div>
      </div>
      <div onTouchStart={(event) => { const { clientX: x, clientY: y } = event.touches[0]; touch.current = event.touches.length === 1 ? { x, y } : null; }}
        onTouchEnd={(event) => {
          const start = touch.current, end = event.changedTouches[0];
          touch.current = null;
          if (!start || isOpen) return;
          const across = end.clientX - start.x;
          if (Math.abs(across) > 50 && Math.abs(across) > 1.5 * Math.abs(end.clientY - start.y)) move(across < 0 ? 1 : -1);
        }}
        className="@container flex min-h-[calc(100dvh-56px)] touch-pan-y flex-col lg:min-h-dvh">
        <section key={page} aria-label={`${last}장 가운데 ${page}장`} className="flex flex-1 flex-col"><Page onTurn={turn} /></section>
      </div>
    </>
  );
}
