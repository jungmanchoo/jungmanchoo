"use client";
import { ArrowLeft, UserRound, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { useCart } from "@/api/queries";
import { useMyName, useShop } from "@/features/shell/shop-store";
import { Logo } from "@/features/shell/site-shell";
import { openChat, useChatList, useChatWindow, useSkipClosedChat } from "./chat-store";
import { ChatWindow } from "./chat-window";
import { Clerk } from "./clerk";
import { Icon } from "./icon";
import { Notice, tellUnready } from "./notice";
import { useMeSample } from "./sample-me";

const places = [
  { label: "홈", icon: "home", href: "/v2" },
  { label: "채팅", icon: "chat", href: "/v2/chat" },
  { label: "내 옷장", icon: "closet", href: "/v2/closet" },
  { label: "내 스타일", icon: "style", href: "/v2/style" },
  { label: "룩로그", icon: "looklog", href: "/v2/looklog" },
] as const;

const itemStyle = "flex w-full items-center rounded-[10px] font-medium hover:bg-ink/6 aria-[current]:bg-ink aria-[current]:text-white";

const isChat = (path: string) => path === "/v2/chat" || path.startsWith("/v2/chat/");
const isProduct = (path: string) => path.startsWith("/v2/products/");
/** 장바구니, 주문, 주문 완료, 마이페이지는 위쪽 줄을 그 화면에서 그리고, 피그마대로 AI 채팅 단추를 두지 않는다. */
const isOrdering = (path: string) => ["/v2/cart", "/v2/checkout", "/v2/orders/", "/v2/me"].some((start) => path.startsWith(start));
/** 로그인, 가입과 가입한 뒤의 화면도 위쪽 줄을 그 화면에서 그리고 AI 채팅 단추를 두지 않는다. */
const isAccount = (path: string) => path === "/v2/login" || path.startsWith("/v2/join");
/** 내 스타일과 그 안의 리포트. 위쪽 줄을 그 화면에서 그리고, 피그마대로 AI 채팅 단추와 창을 띄우지 않는다. 리포트의 넘기는 단추를 가리기 때문이다. */
const isStyle = (path: string) => path.startsWith("/v2/style");
/** 룩로그는 위쪽 줄을 그 화면에서 그린다. 피그마대로 목록에만 AI 채팅 단추를 두고, 룩 상세와 올리기에서는 창도 띄우지 않는다. */
const isLooklog = (path: string) => path === "/v2/looklog" || path.startsWith("/v2/looklog/");
/** 코디는 위쪽 줄을 그 화면에서 그린다. */
const isOutfit = (path: string) => path.startsWith("/v2/outfits/");
const isHere = (path: string, href: string) => (href === "/v2/chat" ? isChat(path) : href === "/v2/style" ? isStyle(path) : href === "/v2/looklog" ? isLooklog(path) : path === href || (href === "/v2" && (isProduct(path) || isOutfit(path))));

function PlaceItem({ place, folded, className = "" }: { place: (typeof places)[number]; folded?: boolean; className?: string }) {
  const path = usePathname();
  const inside = <><Icon name={place.icon} /><span className={folded ? "sr-only" : "whitespace-nowrap"}>{place.label}</span></>;
  return <Link href={place.href} title={folded ? place.label : undefined} aria-current={isHere(path, place.href) ? "page" : undefined} className={`press ${itemStyle} ${folded ? "justify-center" : "gap-3 px-3"} ${className}`}>{inside}</Link>;
}

const useCartCount = () => useCart().data?.reduce((sum, item) => sum + item.quantity, 0) ?? 0;

/** 로그인을 마치면 보던 화면으로 돌아온다. 로그인이나 가입 화면에서 눌렀으면 그 전에 보던 화면을 그대로 둔다. */
const rememberPage = () => { const { pathname, search } = window.location; if (!isAccount(pathname)) useShop.getState().set({ returnTo: pathname + search }); };
export function LoginLink({ className = "rounded-[10px] bg-ink text-white" }: { className?: string }) {
  return <Link href="/v2/login" onClick={rememberPage} className={`press flex items-center justify-center font-bold ${className}`}>로그인 / 회원가입</Link>;
}

/** 손님의 사진을 받는 곳이 없어서 이름의 첫 글자를 보여 준다. 마이페이지에서 기본 이미지로 바꾸면 껄룩이가 나온다. */
export function Face({ name, size = "size-10" }: { name: string | null; size?: string }) {
  const isBasic = useMeSample((state) => state.isBasicFace);
  if (name && isBasic) return <Clerk className={size} />;
  return <span aria-hidden className={`grid ${size} shrink-0 place-items-center rounded-full font-bold ${name ? "bg-sun" : "bg-ink/6"}`}>{name ? name[0] : <UserRound size={20} />}</span>;
}

/** 손님이 메뉴를 접거나 편 것. 화면을 옮기거나 새로고침해도 이어진다. */
const useMenu = create<{ folded: boolean }>()(persist((): { folded: boolean } => ({ folded: false }), { name: "v2-menu", storage: createJSONStorage(() => localStorage) }));

function SideMenu() {
  const path = usePathname();
  const inChat = isChat(path);
  const folded = useMenu((state) => state.folded);
  const list = useChatList();
  const name = useMyName();
  const cartCount = useCartCount();
  const line = <hr className="mx-3 my-3 border-ink/12" />;
  return (
    <aside className={`sticky top-0 flex h-dvh shrink-0 flex-col overflow-y-auto overflow-x-hidden border-r border-ink/12 px-3.5 pb-4 pt-5.5 max-lg:hidden ${folded ? "w-[77px]" : "w-[241px]"}`}>
      <div className={`mb-6 flex h-10 shrink-0 items-center ${folded ? "justify-center" : "justify-between pl-2.5"}`}>
        {!folded && <Logo href="/v2" />}
        <button type="button" aria-label={folded ? "메뉴 펼치기" : "메뉴 접기"} aria-expanded={!folded} onClick={() => useMenu.setState({ folded: !folded })} className="grid size-10 shrink-0 place-items-center rounded-[10px] hover:bg-ink/6"><Icon name="fold" className="size-5" /></button>
      </div>
      <nav aria-label="메뉴">
        <PlaceItem place={places[0]} folded={folded} className="h-12" />
        {/* 채팅 안에서 다시 누르면 보던 대화를 둔 채 옆에 채팅 목록을 여닫는다. */}
        {inChat
          ? <button type="button" title={folded ? "채팅" : undefined} aria-current="page" aria-expanded={list.isOpen} onClick={() => list.setOpen(!list.isOpen)} className={`h-12 ${itemStyle} ${folded ? "justify-center" : "gap-3 px-3"}`}><Icon name="chat" /><span className={folded ? "sr-only" : ""}>채팅</span></button>
          : <PlaceItem place={places[1]} folded={folded} className="h-12" />}
        {line}
        {places.slice(2).map((place) => <PlaceItem key={place.label} place={place} folded={folded} className="h-12" />)}
        {line}
        <Link href="/v2/cart" title={folded ? "장바구니" : undefined} aria-current={path === "/v2/cart" ? "page" : undefined} className={`press relative h-12 ${itemStyle} ${folded ? "justify-center" : "gap-3 px-3"}`}>
          <Icon name="bag" /><span className={folded ? "sr-only" : ""}>장바구니</span>
          {cartCount > 0 && <span className={`grid h-6 min-w-6 place-items-center rounded-full bg-ink px-1.5 text-[15px] leading-none text-white ${folded ? "absolute right-0 top-0 scale-75" : "ml-auto"}`}>{cartCount}</span>}
        </Link>
      </nav>
      <div className="mt-auto border-t border-ink/12 pt-3.5">
        {name ? <Link href="/v2/me" aria-label="마이페이지" aria-current={path === "/v2/me" ? "page" : undefined} className={`press py-1.5 ${itemStyle} ${folded ? "justify-center" : "gap-3 px-2"}`}><Face name={name} />{!folded && <span className="min-w-0 flex-1 truncate">{name}</span>}</Link>
          : folded ? <Link href="/v2/login" onClick={rememberPage} aria-label="로그인 / 회원가입" className="press flex justify-center rounded-[10px]"><Face name={name} /></Link>
          : <LoginLink className="mx-2 h-12.5 rounded-[10px] bg-ink text-white" />}
      </div>
    </aside>
  );
}

function PhoneMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const path = usePathname();
  const dialog = useRef<HTMLDialogElement>(null);
  const name = useMyName();
  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);
  return (
    <dialog ref={dialog} aria-label="메뉴" onClose={onClose} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
      className="phone-menu m-0 h-dvh max-h-none w-[min(332px,86vw)] max-w-none rounded-r-[20px] bg-white text-ink transition-transform duration-[280ms] ease-out motion-reduce:transition-none backdrop:bg-black/50 open:translate-x-0 starting:open:-translate-x-full">
      <div className="flex h-full flex-col overflow-y-auto px-3.5 pb-[calc(16px+env(safe-area-inset-bottom))] pt-3.5">
        <div className="mb-7 flex h-11 shrink-0 items-center justify-between pl-2.5"><Logo href="/v2" /><button type="button" aria-label="메뉴 닫기" onClick={onClose} className="grid size-11 place-items-center"><X size={24} /></button></div>
        {/* 지금 있는 화면을 눌러도 닫히게, 주소가 아니라 누른 것을 보고 닫는다. */}
        <nav aria-label="메뉴" onClick={onClose}>{places.map((place) => <PlaceItem key={place.label} place={place} className="h-13.5" />)}</nav>
        <div className="mt-auto border-t border-ink/12 pt-3.5">
          {!name && <LoginLink className="mb-3 h-12.5 rounded-[10px] bg-ink text-white" />}
          <Link href="/v2/me" onClick={onClose} aria-current={path === "/v2/me" ? "page" : undefined} className={`press gap-3 px-2 py-1.5 ${itemStyle}`}><Face name={name} /><span>마이페이지</span></Link>
        </div>
      </div>
    </dialog>
  );
}

/** 앞에 보던 우리 화면이 있으면 그리로 돌아간다. 없으면 링크의 주소로 간다. */
export const goBack = (event: { preventDefault: () => void }) => { if (window.navigation?.canGoBack) { event.preventDefault(); window.history.back(); } };

/** 바로 앞 화면이 그 주소면 뒤로 가서 보던 자리까지 되살린다. 아니면 링크의 주소로 간다. */
export const backIfLast = (href: string) => (event: { preventDefault: () => void }) => {
  const { navigation } = window;
  const before = navigation?.entries()[(navigation.currentEntry?.index ?? 0) - 1]?.url;
  if (before === new URL(href, window.location.origin).href) { event.preventDefault(); window.history.back(); }
};

/** 휴대폰의 위쪽 줄. 채팅, 상품 상세, 장바구니, 주문은 제목이 있어서 그 화면에서 그린다. toLast면 뒤로를 눌렀을 때 바로 앞 화면으로 간다. */
export function TopBar({ title, backTo, toLast = false, hasCart = true }: { title?: string; backTo?: string; toLast?: boolean; hasCart?: boolean }) {
  const [isOpen, setIsOpen] = useState(false);
  const cartCount = useCartCount();
  return (
    <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b border-ink/12 bg-white px-1.5 lg:hidden">
      {backTo
        ? <Link href={backTo} onNavigate={toLast ? goBack : undefined} aria-label="뒤로" className="press grid size-11 shrink-0 place-items-center"><ArrowLeft size={25} /></Link>
        : <button type="button" aria-label="메뉴" aria-haspopup="dialog" onClick={() => setIsOpen(true)} className="grid size-11 shrink-0 place-items-center"><Icon name="menu" className="size-[25px]" /></button>}
      {title ? <h1 className="min-w-0 truncate px-2 text-[17px] font-bold">{title}</h1> : <Logo href="/v2" />}
      {!hasCart ? <span className="size-11" /> : <Link href="/v2/cart" aria-label={cartCount ? `장바구니 ${cartCount}개` : "장바구니"} className="press relative grid size-11 shrink-0 place-items-center">
        <Icon name="bag" className="size-[25px]" />
        {cartCount > 0 && <span className="absolute right-0 top-px grid h-[21px] min-w-[21px] place-items-center rounded-full bg-ink px-1 text-[13px] font-medium leading-none text-white">{cartCount}</span>}
      </Link>}
      <PhoneMenu open={isOpen} onClose={() => setIsOpen(false)} />
    </header>
  );
}

/** isRaised면 휴대폰에서, isOverOutfit이면 웹에서 그 화면의 단추 줄 위로 올린다. 창이 열린 동안은 숨긴다. */
const ChatButton = ({ isRaised, isOverOutfit, isHidden }: { isRaised: boolean; isOverOutfit: boolean; isHidden: boolean }) => (
  <button type="button" aria-haspopup="dialog" onClick={() => openChat()} className={`fixed ${isHidden ? "invisible" : ""} right-4 ${isRaised ? "bottom-[calc(92px+env(safe-area-inset-bottom))]" : "bottom-[calc(16px+env(safe-area-inset-bottom))]"} z-30 flex h-13.5 items-center gap-2.5 rounded-full bg-ink pl-[7px] pr-[18px] font-bold text-white shadow-[0_12px_30px_#00000045] ${isOverOutfit ? "lg:bottom-[118px]" : "lg:bottom-7"} lg:right-7 lg:h-15 lg:pl-2 lg:pr-[22px] lg:text-[17px]`}>
    <Clerk className="size-10 lg:size-11" />AI 채팅
  </button>
);

/** 새 디자인의 틀. 색 두 가지만 피그마 값으로 바꾸고 나머지는 지금 사이트의 모양을 쓴다. 원래 주소로 옮길 때 globals.css로 옮긴다. */
export function V2Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const inChat = isChat(path), inProduct = isProduct(path), inOrder = isOrdering(path) || isAccount(path), inStyle = isStyle(path) || path.startsWith("/v2/looklog/");
  useSkipClosedChat();
  const isChatOpen = useChatWindow((state) => state.isOpen);
  // 채팅 화면에 들어가거나 휴대폰에서 다른 화면으로 가면 창을 닫는다. 웹에서는 화면을 옮겨도 떠 있고, 창이 단추를 가리는 화면에서만 숨긴다.
  useEffect(() => { if (inChat || !matchMedia("(min-width: 1024px)").matches) useChatWindow.setState({ isOpen: false }); }, [path, inChat]);
  // 옷장은 화면을 모두 쓰고, 메뉴 대신 나가기 단추가 있다. 껄룩이와의 대화도 옷장 안에 따로 있어서 AI 채팅 창을 띄우지 않는다.
  if (path === "/v2/closet") return <div className="text-ink [--color-ink:#17130f] [--color-sun:#ffd23f]"><main>{children}</main><Notice /></div>;
  return (
    <div className="min-h-dvh bg-white text-ink [--color-ink:#17130f] [--color-sun:#ffd23f] lg:flex">
      <SideMenu />
      {!inChat && !inProduct && !inOrder && !inStyle && !isLooklog(path) && !isOutfit(path) && <TopBar />}
      <main className="min-w-0 flex-1">{children}</main>
      {!inChat && !inOrder && !inStyle && <ChatButton isRaised={inProduct} isOverOutfit={isOutfit(path)} isHidden={isChatOpen} />}
      {!inChat && !inOrder && !inStyle && isChatOpen && <ChatWindow />}
      <Notice />
    </div>
  );
}
