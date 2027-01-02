"use client";
import { Maximize, Maximize2, Minimize2, Plus, X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useEffect, useRef } from "react";
import { useProduct } from "@/api/queries";
import type { Product } from "@/features/catalog/catalog-types";
import { bestFit, UNKNOWN_FIT } from "@/features/fit/fit-rules";
import { fitReason, problemOf } from "@/features/fit/fit-words";
import { useShop } from "@/features/shell/shop-store";
import { AskBox } from "./ask-box";
import { chipStyle } from "./chat-product";
import { addTurn, closeChat, newChat, startNewChat, useAddedTurns, useChatWindow, useFirstTurn } from "./chat-store";
import { TurnPart } from "./chat-turn";
import { questions } from "./home-parts";
import { type ChatProduct, hasProduct, moreQuestions, needsBody, newChatKey, productOf, productQuestions, realProductQuestions, titleOf, type Turn } from "./sample-chat";

const sizeQuestion = productQuestions[0];

/** 실제 상품의 사이즈는 예시로 답하지 않고 지금 핏 계산으로 답한다. */
function useSizeAnswer(product?: Product) {
  const { member, personalized } = useShop();
  if (!product) return;
  if (!member) return `${needsBody}.`;
  if (!personalized) return "맞춤 추천을 꺼 두어서 사이즈를 추천하지 않아요.";
  const best = bestFit(member.body, product, member.preference);
  if (!best.known) return `${UNKNOWN_FIT}. 사이즈표를 보고 골라주세요.`;
  return best.wearable ? `${best.garment.size} 사이즈를 추천해요. ${fitReason(best)}` : `맞는 사이즈가 없어요. ${best.garment.size} 사이즈는 ${problemOf(best)}.`;
}

const nameOf = (turn?: Turn) => turn?.product?.name ?? (turn?.about && productOf(turn.about).name);

const HeadButton = ({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) => <button type="button" aria-label={label} title={label} onClick={onClick} className="grid h-11 w-10.5 shrink-0 place-items-center rounded-full hover:bg-ink/6">{children}</button>;

/** product는 지금 보고 있는 실제 상품, sample은 예시 옷이다. */
function Window({ product, sample }: { product?: Product; sample?: ChatProduct }) {
  const seen = product ?? sample;
  const router = useRouter();
  const { isBig, first, asked } = useChatWindow();
  const chat = newChatKey(first ?? "");
  const start = useFirstTurn(chat);
  const added = useAddedTurns(chat);
  const turns: Turn[] = first === undefined ? [] : [start ?? { text: first }, ...added];
  const sizeAnswer = useSizeAnswer(product);
  const box = useRef<HTMLElement>(null);
  const body = useRef<HTMLDivElement>(null);

  const ask = (text: string) => {
    const turn: Turn = { text, about: sample?.id, product: product && { id: product.id, name: product.name }, answer: text === sizeQuestion ? sizeAnswer : undefined };
    if (first !== undefined) return addTurn(chat, turn);
    startNewChat(text, turn);
    useChatWindow.setState({ first: text });
  };
  useEffect(() => {
    if (!asked || !useChatWindow.getState().asked) return;
    useChatWindow.setState({ asked: undefined });
    ask(asked);
  }, [asked]);

  // 열면 마지막 말부터, 물으면 방금 물은 말부터 보여 준다. 뒤의 화면은 움직이지 않는다.
  useEffect(() => {
    const last = body.current?.querySelector<HTMLElement>("ol > li:last-child");
    if (body.current && last) body.current.scrollTop = last.offsetTop - 20;
  }, [turns.length]);
  useEffect(() => {
    const opener = document.activeElement;
    box.current?.focus({ preventScroll: true });
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape" && !event.isComposing && !event.defaultPrevented && !document.querySelector("dialog[open]")) closeChat(); };
    const onBack = () => { if (!matchMedia("(min-width: 1024px)").matches) useChatWindow.setState({ isOpen: false }); };
    document.addEventListener("keydown", onKey);
    window.addEventListener("popstate", onBack);
    return () => { document.removeEventListener("keydown", onKey); window.removeEventListener("popstate", onBack); if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true }); };
  }, []);

  /** 나누던 대화를 채팅 화면에서 잇는다. 창을 열며 쌓은 기록은 바꿔서, 뒤로 가면 보던 화면으로 돌아온다. */
  const goFull = (openId?: string) => {
    const href = first === undefined ? "/v2/chat/new" : `${newChat(first)}${openId ? `&open=${openId}` : ""}`;
    if ((window.history.state as { chatWindow?: boolean } | null)?.chatWindow) router.replace(href); else router.push(href);
  };
  const left = seen ? (product ? realProductQuestions : productQuestions).filter((text) => !turns.some((turn) => (turn.product?.id ?? turn.about) === seen.id && turn.text === text))
    : turns.length > 0 ? moreQuestions(turns).map(({ text }) => text) : questions.map(({ text }) => text);
  const title = first === undefined ? "새 채팅" : nameOf(start) ?? titleOf(first);
  return (
    <section ref={box} tabIndex={-1} role="dialog" aria-label="AI 채팅" className={`fixed inset-x-0 bottom-0 z-30 flex flex-col overflow-hidden rounded-t-[20px] bg-white shadow-[0_18px_60px_#00000040] outline-none transition-[width,height,translate] duration-[280ms] ease-out motion-reduce:transition-none max-lg:starting:translate-y-20 lg:inset-x-auto lg:bottom-6 lg:right-6 lg:max-h-[calc(100dvh-48px)] lg:rounded-[20px] ${isBig ? "h-[calc(100dvh-104px)] lg:h-[900px] lg:w-[720px]" : "h-[min(520px,calc(100dvh-104px))] lg:h-[630px] lg:w-[408px]"}`}>
      <header className="flex h-15 shrink-0 items-center border-b border-ink/12 pl-4.5 pr-2 lg:pl-5.5">
        <h2 className="min-w-0 flex-1 truncate font-bold tracking-[-0.03em]">{title}</h2>
        <HeadButton label="새 채팅" onClick={() => useChatWindow.setState({ first: undefined })}><Plus size={22} /></HeadButton>
        <HeadButton label={isBig ? "작게 보기" : "크게 보기"} onClick={() => useChatWindow.setState({ isBig: !isBig })}>{isBig ? <Minimize2 size={20} /> : <Maximize2 size={20} />}</HeadButton>
        <HeadButton label="전체 화면으로 보기" onClick={() => goFull()}><Maximize size={20} /></HeadButton>
        <HeadButton label="닫기" onClick={closeChat}><X size={23} /></HeadButton>
      </header>
      <div ref={body} className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4 pt-5 lg:px-6">
        {turns.length === 0 && <p className="mb-5 text-xl font-bold leading-[1.35] tracking-[-0.04em]">{seen ? <>이 옷에 대해<br />무엇이 궁금하세요?</> : <>어떤 옷을 찾으세요?<br />편하게 말해주세요</>}</p>}
        <ol aria-live="polite">{turns.map((turn, index) => <li key={index} className="not-first:mt-7">{turn.about && turns[index - 1]?.about !== turn.about && <p className="mb-1.5 text-right text-[15px] text-[#5c5650]">{productOf(turn.about).name}</p>}<TurnPart turn={turn} before={turns[index - 1]} onOpen={goFull} /></li>)}</ol>
        <div className={`flex flex-wrap gap-2 ${turns.length > 0 ? "mt-4.5" : ""} ${isBig ? "" : "flex-col items-start"}`}>{left.map((text) => <button key={text} type="button" onClick={() => ask(text)} className={chipStyle}>{text}</button>)}</div>
        <p className="mt-6 text-[15px] text-[#5c5650]">새로 만드는 중이에요. 대화와 추천한 옷은 예시예요.</p>
      </div>
      {seen && <p className="shrink-0 truncate px-4.5 pt-3 text-[15px] text-[#5c5650] lg:px-6">보고 있는 상품 · {seen.name}</p>}
      <AskBox label="AI에게 물어보기" hint="무엇이든 물어보세요" onAsk={ask} className="mx-3 mb-[calc(12px+env(safe-area-inset-bottom))] mt-2.5 h-14 shrink-0 rounded-full border border-ink lg:mx-4 lg:mb-4" />
    </section>
  );
}

const ProductWindow = ({ id }: { id: string }) => <Window product={useProduct(id).data?.product} />;

/** 다른 화면 위에 뜨는 AI 채팅 창. 웹은 오른쪽 아래, 휴대폰은 화면 아래에 뜬다. 명세는 docs/specs/web-v2.md의 "AI 채팅 창" */
export function ChatWindow() {
  const [, isSample, id] = /^\/v2\/products\/(sample\/)?([^/]+)/.exec(usePathname()) ?? [];
  if (isSample) return <Window sample={hasProduct(id) ? productOf(id) : undefined} />;
  return id ? <ProductWindow id={decodeURIComponent(id)} /> : <Window />;
}
