"use client";
import { ChevronUp } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { won } from "@/features/catalog/sample-products";
import { useMyName } from "@/features/shell/shop-store";
import { AskBox } from "./ask-box";
import { ChatListPanel } from "./chat-list";
import { chipStyle, PanelFrame, PickRow, ProductPanel, SampleHeart } from "./chat-product";
import { addTurn, newChat, startNewChat, useAddedTurns, useChatList, useKeptScroll, useSampleWishes } from "./chat-store";
import { Clerk } from "./clerk";
import { questions } from "./home-parts";
import { answerTo, chatOf, colorsOf, hasProduct, moreQuestions, productOf, productQuestions, sizesOf, titleOf, triedOn, type Turn } from "./sample-chat";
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
  const answer = answerTo(turn, useMyName() !== null);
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
        {tried.length > 0 && <section><h3 className={title}>입어본 옷 {tried.length}</h3><ul className="no-bar -mx-4 flex gap-2.5 overflow-x-auto overflow-y-hidden px-4 lg:-mx-6 lg:gap-4 lg:px-6">
          {tried.map(({ ids, note, photo, backdrop, style }) => <li key={photo} className="w-[156px] shrink-0"><div className="relative mb-2.5 h-[190px] overflow-hidden" style={{ background: backdrop }}><img src={photo} alt="" className="absolute left-1/2 max-w-none -translate-x-1/2 drop-shadow-[12px_8px_12px_#00000038]" style={style} /></div><p className="font-medium leading-[1.35]">{ids.map((id) => productOf(id).name).join(" + ")}</p><p className="mt-0.5 text-[15px] text-[#5c5650]">{note}</p></li>)}
        </ul></section>}
        {group("살펴본 옷", looked.filter((id) => !wishes.includes(id)))}
        {talks.length > 0 && <section><h3 className={title}>추천받은 옷</h3>{talks.map(({ index, text, picks }) => <div key={index} className="mb-7"><div className="mb-3 flex items-baseline justify-between gap-3 text-[#5c5650]"><p>{text}</p><button type="button" onClick={() => onJump(index)} className="whitespace-nowrap font-medium text-ink underline underline-offset-4">대화로 이동</button></div>{row(picks.map(({ id }) => id))}</div>)}</section>}
      </div>
    </PanelFrame>
  );
}

/** 열린 창을 주소에 적어, 브라우저의 뒤로 가기로 창이 하나씩 닫힌다. 기록에는 창을 몇 번 열었는지 함께 적어 한꺼번에 닫을 때 쓴다. */
function usePanel() {
  const params = useSearchParams();
  const id = params.get("open");
  const openId = id !== null && hasProduct(id) ? id : undefined;
  const hasTray = !openId && params.has("tray");
  const depth = () => (window.history.state as { panelDepth?: number } | null)?.panelDepth ?? 0;
  const address = (name?: "open" | "tray", value = "") => { const url = new URL(window.location.href); url.searchParams.delete("open"); url.searchParams.delete("tray"); if (name) url.searchParams.set(name, value); return url; };
  return {
    openId, hasTray,
    /** isNext면 지금 창 위에 쌓고, 아니면 지금 창을 바꾼다. */
    show: (name: "open" | "tray", value?: string, isNext = false) => {
      if ((openId || hasTray) && !isNext) window.history.replaceState({ panelDepth: depth() }, "", address(name, value));
      else window.history.pushState({ panelDepth: depth() + 1 }, "", address(name, value));
    },
    back: () => { if (depth() > 0) window.history.back(); else window.history.replaceState(null, "", address()); },
    close: () => { if (depth() > 0) window.history.go(-depth()); else window.history.replaceState(null, "", address()); },
  };
}

/** 대화 하나. first는 이 대화를 연 말이고, chat은 이어 물은 말을 남길 이름이다. */
export function Talk({ chat, first }: { chat: string; first: string }) {
  const added = useAddedTurns(chat);
  const turns: Turn[] = [{ text: first }, ...added];
  const shown = usePanel();
  const [looked, setLooked] = useState<string[]>([]);
  const isWide = useIsWide();
  const list = useChatList();
  const panel = useRef<HTMLElement>(null);
  const talk = useRef<HTMLOListElement>(null);
  const justAsked = useRef(false);

  /** 채팅 목록의 "대화에서 본 옷"으로 왔으면 그 옷을 추천한 곳으로 옮긴다. 대화 안에서 연 창은 기록에 panelDepth가 있어서 옮기지 않는다. */
  const findPick = () => {
    if (!shown.openId || (window.history.state as { panelDepth?: number } | null)?.panelDepth) return false;
    const pick = talk.current?.querySelector(`[data-pick="${CSS.escape(shown.openId)}"]`);
    pick?.scrollIntoView({ block: "center", inline: "center" });
    return !!pick;
  };
  // 나눈 대화는 마지막 대화부터, 방금 시작한 대화는 위에서부터 보여 준다.
  useKeptScroll(chat, () => { if (!findPick() && (added.length > 0 || chatOf(chat))) window.scrollTo(0, document.documentElement.scrollHeight); });
  // 보고 있는 대화의 옷을 목록에서 누르면 화면이 그대로라서 따로 옮긴다.
  const lastOpen = useRef(shown.openId);
  useEffect(() => {
    if (lastOpen.current === shown.openId) return;
    lastOpen.current = shown.openId;
    const frame = requestAnimationFrame(findPick);
    return () => cancelAnimationFrame(frame);
  }, [shown.openId]);

  // 웹에서 채팅 목록을 열면 자리가 좁아서 창을 가린다.
  const isListOpen = isWide && list.isOpen;
  const openId = isListOpen ? undefined : shown.openId;
  const hasTray = !isListOpen && shown.hasTray;
  const isOpen = hasTray || openId !== undefined;
  const isCovered = isOpen && !isWide;

  const { close } = shown;
  const open = (id: string, isNext?: boolean) => { list.setOpen(false); shown.show("open", id, isNext); setLooked((before) => [...new Set([...before, id])]); };
  const openTray = () => { list.setOpen(false); shown.show("tray"); };
  const jump = (index: number, behavior?: ScrollBehavior) => talk.current?.children[index]?.scrollIntoView({ behavior });
  const ask = (text: string, about?: string) => { addTurn(chat, { text, about }); justAsked.current = true; if (isCovered) close(); };

  // 휴대폰에서는 창이 닫힌 다음에 옮긴다. 브라우저가 뒤로 가며 앞의 자리로 되돌리기 때문이다.
  useEffect(() => {
    if (!justAsked.current || isCovered) return;
    justAsked.current = false;
    const frame = requestAnimationFrame(() => jump(turns.length - 1));
    return () => cancelAnimationFrame(frame);
  }, [turns.length, isCovered]);
  useEffect(() => {
    if (!isOpen) return;
    const opener = document.activeElement;
    panel.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape" && !event.isComposing && !event.defaultPrevented) close(); };
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("keydown", onKey); if (opener instanceof HTMLElement) opener.focus({ preventScroll: true }); };
  }, [isOpen]);
  useEffect(() => {
    if (!isCovered) return;
    document.documentElement.style.overflow = "hidden";
    return () => { document.documentElement.style.overflow = ""; };
  }, [isCovered]);

  // 웹은 창이 열린 동안만 그 옷에 대해 묻는다. 휴대폰은 물으면 창이 닫혀서, 방금 물은 옷의 질문을 이어서 보여 준다.
  const about = isWide ? openId : turns.at(-1)?.about;
  const left = about ? productQuestions.filter((text) => !turns.some((turn) => turn.about === about && turn.text === text)) : [];
  const title = titleOf(first);
  const more = moreQuestions(turns);
  return (
    <div className="lg:flex">
      <ChatListPanel />
      <div inert={isCovered} className={`flex min-h-dvh min-w-0 flex-1 flex-col ${isOpen ? "lg:mr-[max(43vw,520px)]" : ""}`}>
        <TopBar title={title} backTo="/v2/chat" />
        <header className="sticky top-0 z-10 flex h-17 shrink-0 items-center gap-2 border-b border-ink/12 bg-white px-7 max-lg:hidden">
          <h1 className="min-w-0 flex-1 truncate text-lg font-bold tracking-[-0.03em]">{title}</h1>
          <button type="button" aria-haspopup="dialog" onClick={openTray} className="press h-11 shrink-0 rounded-full border border-ink px-4.5 font-bold hover:bg-ink/6">이 대화의 옷</button>
        </header>
        <div className="mx-auto w-full max-w-[832px] flex-1 px-4 pb-8 pt-5 lg:px-7 lg:pt-8.5">
          <ol ref={talk} aria-live="polite">
            {turns.map((turn, index) => <li key={index} className="scroll-mt-19 not-first:mt-7.5 lg:scroll-mt-22">{turn.about && turns[index - 1]?.about !== turn.about && <AskedProduct id={turn.about} onOpen={open} />}<TurnPart turn={turn} openId={openId} onOpen={open} /></li>)}
          </ol>
          {about && left.length > 0
            ? <><h2 className={headingStyle}>{productOf(about).name}에 대해 {left.length < productQuestions.length && "더 "}물어보기</h2><div className="flex flex-wrap gap-2 max-lg:flex-col max-lg:items-start">{left.map((text) => <button key={text} type="button" onClick={() => ask(text, about)} className={chipStyle}>{text}</button>)}</div></>
            : more.length > 0 && <><h2 className={headingStyle}>이어서 물어보기</h2><div className="flex flex-wrap gap-2">{more.map(({ text, photo }) => <button key={text} type="button" onClick={() => ask(text)} className={`${chipStyle} gap-2 whitespace-nowrap tracking-[-0.03em] lg:h-12 lg:rounded-[10px] lg:pr-3 lg:text-[15px] ${isOpen ? "lg:pl-3" : "lg:pl-[5px]"}`}><img src={photo} alt="" className={`size-[38px] rounded-md object-cover object-[50%_30%] max-lg:hidden ${isOpen ? "hidden" : ""}`} />{text}</button>)}</div></>}
          <p className="mt-7 text-[15px] text-[#5c5650]">새로 만드는 중인 화면이에요. 대화와 옷은 예시예요.</p>
        </div>
        <div className="pointer-events-none sticky bottom-0 z-10 px-3 pb-[calc(12px+env(safe-area-inset-bottom))] *:pointer-events-auto lg:bg-linear-to-t lg:from-white lg:from-70% lg:px-7 lg:pb-5.5">
          <button type="button" aria-haspopup="dialog" onClick={openTray} className="mb-3 flex h-11 items-center gap-2 rounded-full border border-ink bg-white pl-[17px] pr-4 font-bold shadow-[0_8px_22px_#00000024] lg:hidden">이 대화의 옷<ChevronUp size={16} /></button>
          <AskBox label="더 물어보기" canAttach={!isWide || !about} onAsk={(text) => ask(text, isWide ? about : undefined)} hint={!isWide ? "무엇이든 물어보세요" : about ? `${productOf(about).name}에 대해 물어보세요` : "더 궁금한 걸 물어보세요"}
            className="mx-auto h-15 max-w-[776px] rounded-full border border-ink shadow-[0_10px_30px_#0000002e] lg:h-17 lg:rounded-2xl lg:px-[11px] lg:shadow-[0_12px_34px_#0000001f]" />
        </div>
      </div>
      {isOpen && <>
        <button type="button" aria-label="닫기" onClick={close} className="fixed inset-0 z-30 bg-ink/55 lg:hidden" />
        <section ref={panel} tabIndex={-1} role="dialog" aria-modal={isCovered} aria-label={hasTray ? "이 대화의 옷" : "상품 상세"} className="fixed inset-x-0 bottom-0 top-14 z-30 flex flex-col overflow-hidden rounded-t-[22px] bg-white outline-none transition-transform duration-[280ms] ease-out motion-reduce:transition-none max-lg:starting:translate-y-20 lg:left-auto lg:top-0 lg:z-10 lg:w-[max(43vw,520px)] lg:rounded-none lg:border-l lg:border-ink/12">
          {openId
            ? <ProductPanel key={openId} product={productOf(openId)} onBack={shown.back} onOpen={(id) => open(id, true)} onAsk={(text) => ask(text, openId)} />
            : <Tray turns={turns} looked={looked} onOpen={(id) => open(id, true)} onClose={close} onJump={(index) => { if (!isWide) close(); window.setTimeout(() => jump(index, "smooth"), isWide ? 0 : 100); }} />}
        </section>
      </>}
    </div>
  );
}

/** 휴대폰의 새 대화. 웹은 큰 그림에서 시작한다. */
export function PhoneNewChat() {
  const router = useRouter();
  const ask = (text: string) => { startNewChat(text); router.replace(newChat(text)); };
  return (
    <div className="lg:hidden">
      <TopBar title="새 채팅" backTo="/v2/chat" />
      <div className="px-4 pb-10 pt-6">
        <h2 className="mb-5 text-[28px] font-bold leading-[1.28] tracking-[-0.045em]">어떤 옷을 찾으세요?<br />편하게 말해주세요</h2>
        <AskBox label="AI에게 물어보기" hint="무엇이든 물어보세요" canAttach onAsk={ask} className="h-15 rounded-full border border-ink shadow-[0_10px_30px_#0000002e]" />
        <div className="mt-4 flex flex-wrap gap-2">{questions.map(({ text }) => <button key={text} type="button" onClick={() => ask(text)} className={chipStyle}>{text}</button>)}</div>
      </div>
    </div>
  );
}
