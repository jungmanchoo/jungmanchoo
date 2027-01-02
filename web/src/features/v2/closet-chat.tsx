import { ArrowUp, Mic, X } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { Clerk } from "./clerk";
import { Bagged } from "./closet-room";
import { tellUnready } from "./notice";
import { type ClosetLook, firstQuestion, sampleAnswer } from "./sample-closet";

const said = "max-w-full rounded-[19px_19px_19px_6px] bg-(--milk) px-3.5 py-2.5 leading-[1.45] lg:text-[17px]";
const answerRow = "flex items-end gap-2";

/** 입은 옷을 두고 나누는 대화. 웹은 껄룩이 위에 뜨는 창, 휴대폰은 옷장 자리에 나온다. 옷을 갈아입으면 key로 새로 시작한다. */
export function ClosetChat({ worn, isFolded, isBagged, onUndo, onClose, onSimilar }: { worn: ClosetLook; isFolded: boolean; isBagged: boolean; onUndo: () => void; onClose: () => void; onSimilar: () => void }) {
  const [asked, setAsked] = useState<string[]>([]);
  const [text, setText] = useState("");
  const panel = useRef<HTMLElement>(null);
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const opener = document.activeElement;
    panel.current?.focus({ preventScroll: true });
    return () => { if (opener instanceof HTMLElement) opener.focus({ preventScroll: true }); };
  }, []);
  useEffect(() => { if (asked.length > 0) log.current?.scrollTo({ top: log.current.scrollHeight, behavior: "smooth" }); }, [asked.length]);
  const ask = (question: string) => { if (question.trim()) setAsked([...asked, question.trim()]); setText(""); };
  const submit = (event: FormEvent) => { event.preventDefault(); ask(text); };
  const mine = (question: string) => <p className="ml-auto w-fit max-w-[85%] rounded-[19px_19px_6px_19px] bg-ink px-3.5 py-2.5 leading-[1.45] text-white lg:text-[17px]">{question}</p>;
  const chip = "h-11 flex-auto whitespace-nowrap rounded-full bg-(--milk) px-2.5 font-semibold tracking-[-0.03em] shadow-[0_1px_4px_#0000001f] hover:bg-white";
  return (
    <section ref={panel} tabIndex={-1} role="dialog" aria-label="껄룩이와 대화" onKeyDown={(event) => { if (event.key === "Escape" && !event.nativeEvent.isComposing) onClose(); }}
      className={`enter absolute inset-x-0 bottom-0 z-4 flex h-(--sheet) flex-col rounded-t-[26px] bg-(--pane) px-4 pb-[calc(14px+env(safe-area-inset-bottom))] pt-7.5 outline-none lg:inset-x-auto lg:bottom-26 lg:z-3 lg:h-auto lg:max-h-[min(504px,calc(100%-124px))] lg:w-[372px] lg:rounded-[28px] lg:bg-(--pane)/92 lg:pb-4 lg:pt-2.5 lg:shadow-[inset_0_0_0_1px_#ffffff80,0_18px_50px_#00000040] lg:backdrop-blur-[30px] ${isFolded ? "lg:right-5" : "lg:right-85"}`}>
      <button type="button" aria-label="대화 닫기" onClick={onClose} className="absolute left-1/2 top-0 grid h-7.5 w-30 -translate-x-1/2 justify-center pt-2 lg:hidden"><span className="h-1 w-10.5 rounded-full bg-ink/40" /></button>
      <header className="flex h-11 shrink-0 items-center justify-between max-lg:hidden"><h2 className="text-lg font-bold">껄룩이</h2><button type="button" aria-label="대화 닫기" onClick={onClose} className="-mr-0.5 grid size-9 place-items-center rounded-full bg-(--milk) hover:bg-white"><X size={22} strokeWidth={1.6} /></button></header>
      <div ref={log} tabIndex={0} aria-live="polite" className="mb-3 min-h-0 flex-1 space-y-2.5 overflow-y-auto overscroll-contain [scrollbar-width:thin] lg:mt-1">
        <p className="text-[#48433e] max-lg:sr-only">지금 입은 옷을 보고 답해드려요</p>
        <div className={answerRow}><Clerk className="size-9" /><div className={said}>
          <p className="mb-1 font-bold">{worn.pieces[0].name}</p>
          <dl className="text-[15px] lg:text-base">{[["리뷰", worn.review], ["소재", worn.cloth], ["세탁", worn.wash]].map(([name, value]) => <div key={name} className="flex gap-2.5"><dt className="shrink-0 text-[#48433e]">{name}</dt><dd>{value}</dd></div>)}</dl>
        </div></div>
        {mine(firstQuestion)}
        <div className={answerRow}><Clerk className="size-9" /><p className={said}>{worn.advice}</p></div>
        {asked.map((question, index) => <div key={index} className="space-y-2.5">{mine(question)}<div className={answerRow}><Clerk className="size-9" /><p className={said}>{sampleAnswer(worn, question)}</p></div></div>)}
      </div>
      {isBagged && <div role="status" className="mb-2.5 shrink-0 rounded-[18px] bg-(--milk) px-4 py-2.5"><Bagged onUndo={onUndo} /></div>}
      <div className="mb-2.5 flex shrink-0 gap-1.5">{!asked.includes(worn.question) && <button type="button" onClick={() => ask(worn.question)} className={chip}>{worn.question}</button>}<button type="button" onClick={onSimilar} className={chip}>비슷한 옷 추천해줘</button></div>
      <form onSubmit={submit} className="flex h-14 shrink-0 items-center rounded-full border border-ink/35 bg-(--milk) pl-5 pr-1.5 focus-within:border-ink">
        <input value={text} onChange={(event) => setText(event.target.value)} aria-label="껄룩이에게 묻기" placeholder="옷이나 핏을 물어보세요" enterKeyHint="send" className="h-full min-w-0 flex-1 bg-transparent outline-none placeholder:text-[#48433e] lg:text-[17px]" />
        <button type="button" aria-label="말로 묻기" onClick={() => tellUnready("말로 묻기는")} className="grid size-10.5 place-items-center rounded-full hover:bg-white"><Mic size={22} strokeWidth={1.6} /></button>
        <button aria-label="보내기" className="grid size-10.5 place-items-center rounded-full bg-ink text-white"><ArrowUp size={22} /></button>
      </form>
    </section>
  );
}
