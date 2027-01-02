import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { newChatKey, type Turn } from "./sample-chat";

const useListChoice = create<{ path: string; isOpen: boolean }>()(() => ({ path: "", isOpen: false }));

/** 웹에서 왼쪽 메뉴 옆에 열리는 채팅 목록. 채팅 첫 화면에서는 열려 있고, 다른 대화로 옮기면 다시 정해진다. */
export function useChatList() {
  const path = usePathname();
  const choice = useListChoice();
  const setOpen = (isOpen: boolean) => useListChoice.setState({ path, isOpen });
  return {
    isOpen: choice.path === path ? choice.isOpen : path === "/v2/chat", setOpen,
    /** 지금 보는 대화를 다시 고르면 주소가 그대로라서 직접 닫는다. */
    closeFor: (href: string) => { if (path === href) setOpen(false); },
  };
}

/** 임시: 예시 옷은 저장할 수 없어서, 찜을 누른 것을 이 화면에서만 기억한다. 서버의 상품으로 바꾸면 지우고 WishButton을 쓴다. */
const useSampleWish = create<{ ids: string[] }>()(() => ({ ids: ["cream-knit", "half-coat", "corduroy", "chelsea"] }));
export const useSampleWishes = () => useSampleWish((state) => state.ids);
export const pressSampleWish = (id: string) => useSampleWish.setState(({ ids }) => ({ ids: ids.includes(id) ? ids.filter((wished) => wished !== id) : [...ids, id] }));

/** 임시: 이어서 물은 말을 이 탭에만 남겨, 새로고침하거나 나갔다 와도 보이게 한다. 서버가 대화를 저장하면 지운다. */
const useAdded = create<{ turns: Record<string, Turn[]>; /** 상품을 보며 시작한 대화의 첫 말 */ firsts: Record<string, Turn>; /** 새로고침하기 직전에 보던 자리 */ place?: { chat: string; top: number } }>()(persist(() => ({ turns: {}, firsts: {} }), { name: "v2-chat-turns", storage: createJSONStorage(() => sessionStorage) }));
const none: Turn[] = [];
export const useAddedTurns = (chat: string) => useAdded((state) => state.turns[chat] ?? none);
export const useFirstTurn = (chat: string) => useAdded((state): Turn | undefined => state.firsts[chat]);
export const addTurn = (chat: string, turn: Turn) => useAdded.setState(({ turns }) => ({ turns: { ...turns, [chat]: [...(turns[chat] ?? none), turn] } }));
/** 주소를 적어 나갔다가 다시 들어온 때는 보던 자리로 되돌리지 않는다. */
const isReloaded = () => (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined)?.type !== "navigate";
/** 새로고침하면 이어 물은 말은 화면이 처음 그려진 뒤에 나온다. 브라우저가 되돌릴 자리가 그때는 없어서, 보던 자리를 직접 기억했다가 되돌린다. 새로고침이 아니면 onEnter가 시작할 자리를 정한다. */
export function useKeptScroll(chat: string, onEnter: () => void) {
  const enter = useRef(onEnter);
  enter.current = onEnter;
  const top = useRef<number>(undefined);
  useEffect(() => {
    const { place } = useAdded.getState();
    if (place) { if (place.chat === chat && isReloaded()) top.current = place.top; useAdded.setState({ place: undefined }); }
    const frame = requestAnimationFrame(() => { if (top.current !== undefined) window.scrollTo(0, top.current); else enter.current(); top.current = undefined; });
    const save = () => useAdded.setState({ place: { chat, top: window.scrollY } });
    window.addEventListener("pagehide", save);
    return () => { cancelAnimationFrame(frame); window.removeEventListener("pagehide", save); };
  }, [chat]);
}
/** 같은 말로 새 대화를 열면 앞서 이어 물은 것 없이 시작한다. */
export const startNewChat = (text: string, first: Turn = { text }) => useAdded.setState(({ turns, firsts }) => ({ turns: { ...turns, [newChatKey(text)]: none }, firsts: { ...firsts, [newChatKey(text)]: first } }));

type ChatWindow = { isOpen: boolean; isBig: boolean; /** 창에서 나누는 대화를 연 말. 없으면 새 대화다. */ first?: string; /** 창이 열리면 바로 물을 말 */ asked?: string };
/** 다른 화면 위에 뜨는 AI 채팅 창. 화면을 옮겨도 대화가 이어진다. */
export const useChatWindow = create<ChatWindow>()(() => ({ isOpen: false, isBig: false }));
const isPushed = () => !!(window.history.state as { chatWindow?: boolean } | null)?.chatWindow;
/** 휴대폰에서는 뒤로 가기로 창만 닫히게 기록을 하나 쌓는다. 주소는 그대로다. */
export function openChat(asked?: string) {
  if (!useChatWindow.getState().isOpen && !matchMedia("(min-width: 1024px)").matches) window.history.pushState({ place: window.history.state?.place, chatWindow: true }, "");
  useChatWindow.setState({ isOpen: true, asked });
}
/** 창을 연 채 다른 화면으로 갔다가 돌아오면 창을 열 때 쌓은 기록이 남아 있다. 한 번 더 돌아가서 뒤로 가기가 헛돌지 않게 한다. */
export function useSkipClosedChat() {
  useEffect(() => {
    const skip = () => { if (isPushed()) window.history.back(); };
    // 개발 서버에서는 처음에 두 번 실행되므로, 걷힌 것이 돌아가지 않게 미룬다.
    const first = setTimeout(skip);
    window.addEventListener("popstate", skip);
    return () => { clearTimeout(first); window.removeEventListener("popstate", skip); };
  }, []);
}
export function closeChat() {
  useChatWindow.setState({ isOpen: false });
  if (isPushed()) window.history.back();
}

/** 로그아웃하면 나눈 대화와 찜한 예시 옷을 지운다. 다음 손님에게 보이면 안 된다. */
export function forgetChats() {
  useAdded.setState(useAdded.getInitialState(), true);
  useSampleWish.setState(useSampleWish.getInitialState(), true);
  useChatWindow.setState(useChatWindow.getInitialState(), true);
}

/** 물어본 말로 새 대화를 여는 주소 */
export const newChat = (text: string) => `/v2/chat/new?q=${encodeURIComponent(text)}`;
