import { usePathname } from "next/navigation";
import { create } from "zustand";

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

/** 물어본 말로 새 대화를 여는 주소 */
export const newChat = (text: string) => `/v2/chat/new?q=${encodeURIComponent(text)}`;
