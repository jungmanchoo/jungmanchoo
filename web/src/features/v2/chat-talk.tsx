"use client";
import { ChevronUp } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { won } from "@/features/catalog/sample-products";
import { useMyName } from "@/features/shell/shop-store";
import { AskBox } from "./ask-box";
import { ChatListPanel } from "./chat-list";
import { chipStyle, PanelFrame, PickRow, ProductPanel, SampleHeart } from "./chat-product";
import { newChat, useChatList, useSampleWishes } from "./chat-store";
import { Clerk } from "./clerk";
import { questions } from "./home-parts";
import { answerTo, colorsOf, moreQuestions, productOf, productQuestions, sizesOf, titleOf, triedOn, type Turn } from "./sample-chat";
import { TopBar } from "./shell";

const wide = "(min-width: 1024px)";
const useIsWide = () => useSyncExternalStore((onChange) => { const query = matchMedia(wide); query.addEventListener("change", onChange); return () => query.removeEventListener("change", onChange); }, () => matchMedia(wide).matches, () => true);

const headingStyle = "mb-2.5 mt-7 text-[15px] text-[#5c5650] lg:mt-8.5";

/** 옷에 대해 묻기 시작한 자리에 그 옷을 보여 준다. */
function AskedProduct({ id, onOpen }: { id: string; onOpen: (id: string) => void }) {
  const product = productOf(id);
  const isMember = useMyName() !== null;
  return (
    <div className="relative mb-4.5 mt-6.5 max-w-[400px] rounded-2xl border border-ink/20">
      <button type="button" aria-haspopup="dialog" onClick={() => onOpen(id)} className="press-card flex w-full items-center gap-4 p-[9px] pr-13 text-left">
        <img src={product.photo} alt="" className="h-25 w-21 rounded-lg object-cover" />
        <span><span className="block font-medium">{product.name}</span><b className="block">{won(product.salePrice)}</b><span className="mt-0.5 block text-[15px] text-[#5c5650]">{colorsOf(product)[0][0]}{isMember && ` · ${sizesOf(product.kind)[1] ?? "FREE"} 추천`}</span></span>
      </button>
      <SampleHeart product={product} className="right-3 top-3 size-8 shadow-[inset_0_0_0_1px_#17130f1f]" />
    </div>
  );
}

const TurnPart = ({ turn, openId, onOpen }: { turn: Turn; openId?: string; onOpen: (id: string) => void }) => {
  const answer = answerTo(turn);
  return (
    <>
      <p className="ml-auto w-fit max-w-[78%] rounded-[19px_19px_6px_19px] bg-ink px-[17px] py-[11px] text-white lg:text-[17px]">{turn.text}</p>
      <div className="my-4.5 flex items-end gap-2.5"><Clerk className="size-10" /><p className="rounded-[19px_19px_19px_6px] bg-[#f2f2f2] px-4 py-3 leading-[1.45] lg:text-[17px]"><span className="sr-only">껄룩이: </span>{answer.text}</p></div>
      {answer.picks && <PickRow picks={answer.picks} openId={openId} onOpen={onOpen} className="w-[168px] lg:w-[172px]" />}
    </>
  );
};

function Tray({ turns, looked, onOpen, onJump, onClose }: { turns: Turn[]; looked: string[]; onOpen: (id: string) => void; onJump: (index: number) => void; onClose: () => void }) {
  const wishes = useSampleWishes();
  const talks = turns.map((turn, index) => ({ index, text: turn.text, picks: answerTo(turn).picks ?? [] })).filter(({ picks }) => picks.length > 0).reverse();
  const shown = [...new Set(talks.flatMap(({ picks }) => picks.map(({ id }) => id)))];
  const tried = triedOn.filter(({ ids }) => ids.every((id) => shown.includes(id)));
  const title = "mb-3 text-[17px] font-bold tracking-[-0.03em] lg:text-[19px]";
  const row = (ids: string[]) => <PickRow picks={ids.map((id) => ({ id, reason: "" }))} onOpen={onOpen} hasReason={false} className="w-[124px] lg:w-32" />;
  const group = (name: string, ids: string[]) => ids.length > 0 && <section><h3 className={title}>{name} {ids.length}</h3>{row(ids)}</section>;
  return (
    <PanelFrame title="이 대화의 옷" onClose={onClose}>
      <div className="min-h-0 flex-1 space-y-6.5 overflow-y-auto overscroll-contain px-4 pb-7.5 pt-4 lg:px-6 lg:pt-5">
        {group("찜한 옷", shown.filter((id) => wishes.includes(id)))}
        {tried.length > 0 && <section><h3 className={title}>입어본 옷 {tried.length}</h3><ul className="no-bar -mx-4 flex gap-2.5 overflow-x-auto px-4 lg:-mx-6 lg:gap-4 lg:px-6">
          {tried.map(({ ids, note, photo, backdrop, style }) => <li key={photo} className="w-[156px] shrink-0"><div className="relative mb-2.5 h-[190px] overflow-hidden" style={{ background: backdrop }}><img src={photo} alt="" className="absolute left-1/2 max-w-none -translate-x-1/2 drop-shadow-[12px_8px_12px_#00000038]" style={style} /></div><p className="font-medium leading-[1.35]">{ids.map((id) => productOf(id).name).join(" + ")}</p><p className="mt-0.5 text-[15px] text-[#5c5650]">{note}</p></li>)}
        </ul></section>}
        {group("살펴본 옷", looked.filter((id) => !wishes.includes(id)))}
        {talks.length > 0 && <section><h3 className={title}>추천받은 옷</h3>{talks.map(({ index, text, picks }) => <div key={index} className="mb-7"><div className="mb-3 flex items-baseline justify-between gap-3 text-[#5c5650]"><p>{text}</p><button type="button" onClick={() => onJump(index)} className="whitespace-nowrap font-medium text-ink underline underline-offset-4">대화로 이동</button></div>{row(picks.map(({ id }) => id))}</div>)}</section>}
      </div>
    </PanelFrame>
  );
}

/** 대화 하나. first는 이 대화를 연 말이고, openFirst는 열자마자 보여 줄 옷이다. */
export function Talk({ first, openFirst }: { first: string; openFirst?: string }) {
  const [turns, setTurns] = useState<Turn[]>([{ text: first }]);
  // 상품 창에서 다른 옷으로 넘어가면 쌓아 두고, 뒤로를 누르면 하나씩 돌아간다.
  const [opened, setOpened] = useState<string[]>(openFirst ? [openFirst] : []);
  const [hasTray, setHasTray] = useState(false);
  const [looked, setLooked] = useState<string[]>(opened);
  const isWide = useIsWide();
  const list = useChatList();
  const panel = useRef<HTMLElement>(null);
  const talk = useRef<HTMLOListElement>(null);

  // 웹에서 채팅 목록을 열면 자리가 좁아서 창을 가린다.
  const isListOpen = isWide && list.isOpen;
  const openId = isListOpen ? undefined : opened.at(-1);
  const isOpen = !isListOpen && (hasTray || openId !== undefined);
  const isCovered = isOpen && !isWide;

  const close = () => { setOpened([]); setHasTray(false); };
  const show = (ids: string[]) => { list.setOpen(false); setHasTray(false); setOpened(ids); setLooked((before) => [...new Set([...before, ids.at(-1)!])]); };
  const jump = (index: number, behavior?: ScrollBehavior) => talk.current?.children[index]?.scrollIntoView({ behavior });
  const ask = (text: string, about?: string) => { setTurns([...turns, { text, about }]); if (!isWide) close(); };

  useEffect(() => { if (turns.length > 1) jump(turns.length - 1); }, [turns.length]);
  useEffect(() => {
    if (!isOpen) return;
    const opener = document.activeElement;
    panel.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape" && !event.isComposing) close(); };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); if (opener instanceof HTMLElement) opener.focus({ preventScroll: true }); };
  }, [isOpen]);
  useEffect(() => {
    if (!isCovered) return;
    document.documentElement.style.overflow = "hidden";
    return () => { document.documentElement.style.overflow = ""; };
  }, [isCovered]);

  const about = (isWide ? openId : undefined) ?? turns.at(-1)?.about;
  const asked = about ? turns.filter((turn) => turn.about === about).map(({ text }) => text) : [];
  const title = titleOf(first);
  const more = moreQuestions(turns);
  return (
    <div className="lg:flex">
      <ChatListPanel />
      <div inert={isCovered} className={`flex min-h-dvh min-w-0 flex-1 flex-col ${isOpen ? "lg:mr-[max(43vw,520px)]" : ""}`}>
        <TopBar title={title} backTo="/v2/chat" />
        <header className="sticky top-0 z-10 flex h-17 shrink-0 items-center gap-2 border-b border-ink/12 bg-white px-7 max-lg:hidden">
          <h1 className="min-w-0 flex-1 truncate text-lg font-bold tracking-[-0.03em]">{title}</h1>
          <button type="button" aria-haspopup="dialog" onClick={() => { list.setOpen(false); setOpened([]); setHasTray(true); }} className="press h-11 shrink-0 rounded-full border border-ink px-4.5 font-bold hover:bg-ink/6">이 대화의 옷</button>
        </header>
        <div className="mx-auto w-full max-w-[832px] flex-1 px-4 pb-8 pt-5 lg:px-7 lg:pt-8.5">
          <ol ref={talk} aria-live="polite">
            {turns.map((turn, index) => <li key={index} className="scroll-mt-19 not-first:mt-7.5 lg:scroll-mt-22">{turn.about && turns[index - 1]?.about !== turn.about && <AskedProduct id={turn.about} onOpen={(id) => show([id])} />}<TurnPart turn={turn} openId={openId} onOpen={(id) => show([id])} /></li>)}
          </ol>
          {about
            ? <><h2 className={headingStyle}>{productOf(about).name}에 대해 {asked.length > 0 && "더 "}물어보기</h2><div className="flex flex-wrap gap-2 max-lg:flex-col max-lg:items-start">{productQuestions.filter((text) => !asked.includes(text)).map((text) => <button key={text} type="button" onClick={() => ask(text, about)} className={chipStyle}>{text}</button>)}</div></>
            : more.length > 0 && <><h2 className={headingStyle}>이어서 물어보기</h2><div className="flex flex-wrap gap-2">{more.map(({ text, photo }) => <button key={text} type="button" onClick={() => ask(text)} className={`${chipStyle} gap-2 whitespace-nowrap tracking-[-0.03em] lg:h-12 lg:rounded-[10px] lg:pr-3 lg:text-[15px] ${isOpen ? "lg:pl-3" : "lg:pl-[5px]"}`}><img src={photo} alt="" className={`size-[38px] rounded-md object-cover object-[50%_30%] max-lg:hidden ${isOpen ? "hidden" : ""}`} />{text}</button>)}</div></>}
          <p className="mt-7 text-[15px] text-[#5c5650]">새로 만드는 중인 화면이에요. 대화와 옷은 예시예요.</p>
        </div>
        <div className="pointer-events-none sticky bottom-0 z-10 px-3 pb-[calc(12px+env(safe-area-inset-bottom))] *:pointer-events-auto lg:bg-linear-to-t lg:from-white lg:from-70% lg:px-7 lg:pb-5.5">
          <button type="button" aria-haspopup="dialog" onClick={() => { setOpened([]); setHasTray(true); }} className="mb-3 flex h-11 items-center gap-2 rounded-full border border-ink bg-white pl-[17px] pr-4 font-bold shadow-[0_8px_22px_#00000024] lg:hidden">이 대화의 옷<ChevronUp size={16} /></button>
          <AskBox label="더 물어보기" canAttach={!isWide || !about} onAsk={(text) => ask(text, isWide ? about : undefined)} hint={!isWide ? "무엇이든 물어보세요" : about ? `${productOf(about).name}에 대해 물어보세요` : "더 궁금한 걸 물어보세요"}
            className="mx-auto h-15 max-w-[776px] rounded-full border border-ink shadow-[0_10px_30px_#0000002e] lg:h-17 lg:rounded-2xl lg:px-[11px] lg:shadow-[0_12px_34px_#0000001f]" />
        </div>
      </div>
      {isOpen && <>
        <button type="button" aria-label="닫기" onClick={close} className="fixed inset-0 z-30 bg-ink/55 lg:hidden" />
        <section ref={panel} tabIndex={-1} role="dialog" aria-modal={isCovered} aria-label={hasTray ? "이 대화의 옷" : "상품 상세"} className="fixed inset-x-0 bottom-0 top-14 z-30 flex flex-col overflow-hidden rounded-t-[22px] bg-white outline-none transition-transform duration-[280ms] ease-out motion-reduce:transition-none max-lg:starting:translate-y-20 lg:left-auto lg:top-0 lg:z-10 lg:w-[max(43vw,520px)] lg:rounded-none lg:border-l lg:border-ink/12">
          {openId
            ? <ProductPanel key={openId} product={productOf(openId)} onBack={() => setOpened(opened.slice(0, -1))} onOpen={(id) => show([...opened, id])} onAsk={(text) => ask(text, openId)} />
            : <Tray turns={turns} looked={looked} onOpen={(id) => show([id])} onClose={close} onJump={(index) => { if (!isWide) close(); window.setTimeout(() => jump(index, "smooth")); }} />}
        </section>
      </>}
    </div>
  );
}

/** 휴대폰의 새 대화. 웹은 큰 그림에서 시작한다. */
export function PhoneNewChat() {
  const router = useRouter();
  return (
    <div className="lg:hidden">
      <TopBar title="새 채팅" backTo="/v2/chat" />
      <div className="px-4 pb-10 pt-6">
        <h2 className="mb-5 text-[28px] font-bold leading-[1.28] tracking-[-0.045em]">어떤 옷을 찾으세요?<br />편하게 말해주세요</h2>
        <AskBox label="AI에게 물어보기" hint="무엇이든 물어보세요" canAttach onAsk={(text) => router.replace(newChat(text))} className="h-15 rounded-full border border-ink shadow-[0_10px_30px_#0000002e]" />
        <div className="mt-4 flex flex-wrap gap-2">{questions.map(({ text }) => <button key={text} type="button" onClick={() => router.replace(newChat(text))} className={chipStyle}>{text}</button>)}</div>
      </div>
    </div>
  );
}
