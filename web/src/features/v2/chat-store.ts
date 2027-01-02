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
const useAdded = create<{ turns: Record<string, Turn[]>; /** 새로고침하기 직전에 보던 자리 */ place?: { chat: string; top: number } }>()(persist(() => ({ turns: {} }), { name: "v2-chat-turns", storage: createJSONStorage(() => sessionStorage) }));
const none: Turn[] = [];
export const useAddedTurns = (chat: string) => useAdded((state) => state.turns[chat] ?? none);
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
export const startNewChat = (text: string) => useAdded.setState(({ turns }) => ({ turns: { ...turns, [newChatKey(text)]: none } }));

/** 물어본 말로 새 대화를 여는 주소 */
export const newChat = (text: string) => `/v2/chat/new?q=${encodeURIComponent(text)}`;
