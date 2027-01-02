"use client";
import { Bell, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, Suspense, useEffect, useState, ViewTransition } from "react";
import { useCart, useLogout, useMe } from "@/api/queries";
import { SERVER } from "@/api/server";
import { Clerk } from "@/features/clerk/clerk";
import { SearchBox } from "@/features/find/search-box";
import { useWork } from "@/features/seller/work-store";
import { useMyName, useShop } from "./shop-store";
import { BottomNav, MenuRow } from "./site-nav";
import { shows } from "./unready";
import { WishAlert } from "./wish-alert";

const Ear = ({ flip }: { flip?: boolean }) => (
  <svg viewBox="0 0 20 24" aria-hidden className={`absolute -top-[0.12em] left-1/2 h-[0.58em] ${flip ? "translate-x-[-32%] -scale-x-100" : "translate-x-[-68%]"}`}>
    <path d="M5 2.5L2.5 21.5 17.5 17Z" fill="#ffa9bd" stroke="currentColor" strokeWidth="4" strokeLinejoin="round" />
  </svg>
);

export function Logo({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} aria-label="Take a Look 홈" className="font-logo relative whitespace-nowrap text-[27px] font-bold leading-none">
      <span aria-hidden>Take a L<span className="relative inline-block">o<Ear /></span><span className="relative inline-block">o<Ear flip /></span>k</span>
    </Link>
  );
}

const workMenus = {
  seller: [["/seller", "할 일"], ["/seller/orders", "주문과 배송"], ["/seller/returns", "반품"], ["/seller/questions", "질문"], ["/seller/reviews", "후기"], ["/seller/insights", "입어 본 기록"], ["/seller/deals", "할인과 예약"], ["/seller/brand", "브랜드 페이지"], ["/seller/partners", "협력업체"]],
  ops: [["/ops", "할 일"], ["/ops/deals", "이상 거래"], ["/ops/reports", "신고"], ["/ops/members", "회원"], ["/ops/events", "쿠폰과 새 가게"]],
};

/** 쇼핑몰 서버에 이은 일하는 화면 */
const connected = ["/seller", "/seller/new", "/seller/orders", "/seller/returns", "/ops"];

function WorkHeader({ isSeller, path, logoutButton, logoutError }: { isSeller: boolean; path: string; logoutButton: ReactNode; logoutError: ReactNode }) {
  const sampleShop = useWork((state) => state.shop);
  const isExample = !!SERVER && !connected.includes(path);
  const myShop = useMe().data?.shop;
  // 예시 화면에서도 위쪽 이름은 로그인한 판매자의 브랜드로 둔다. 예시 가게의 이름은 아래 안내에 적는다.
  const shop = SERVER ? myShop : sampleShop;
  return (
    <header className="bg-ink text-white"><div className="wrap flex min-h-16 flex-wrap items-center gap-x-4 py-2"><Logo href={isSeller ? "/seller" : "/ops"} /><b className="text-lg">{isSeller ? "판매자 센터" : "운영자 센터"}</b><div className="ml-auto flex items-center gap-x-5">{isSeller && shop && <Link href="/seller" className="inline-flex min-h-11 items-center">{shop.name}</Link>}{logoutButton}</div>{logoutError && <p role="alert" className="w-full text-right font-bold text-sun">{logoutError}</p>}</div>
      <nav aria-label="일하는 메뉴" className="border-b-2 border-ink bg-white text-ink"><ul className="wrap no-bar flex gap-1 overflow-x-auto">{workMenus[isSeller ? "seller" : "ops"].map(([href, label]) => <li key={href}><Link href={href} aria-current={path === href ? "page" : undefined} className="press flex h-13 items-center whitespace-nowrap border-b-3 border-transparent px-3 font-bold text-stone-600 hover:text-ink aria-[current]:border-ink aria-[current]:text-ink">{label}</Link></li>)}</ul></nav>
      {isExample && <p className="border-b-2 border-ink bg-sunlight py-2.5 text-ink"><span className="wrap block font-bold">{isSeller && sampleShop ? `이 화면은 예시 가게 "${sampleShop.name}"의 모습이에요.` : "이 화면은 아직 예시예요."} 고친 것은 이 브라우저에만 남아요.</span></p>}
    </header>
  );
}

const footerLinks: [string, [string, string][]][] = [
  ["고객센터", [...(shows.askSeller ? [["/me/questions", "상품 문의"] as [string, string]] : []), ["/me/orders", "주문과 배송 조회"], ["/care", "수선"]]],
  ["쇼핑", [["/list/new", "신상품"], ["/list/ranking", "랭킹"], ...(SERVER ? [] : [["/me/coupons", "쿠폰"] as [string, string]])]],
  ["입점", [["/seller", "판매자 센터"]]],
];

export function SiteShell({ children }: { children: ReactNode }) {
  const myName = useMyName();
  const cartCount = useCart().data?.reduce((sum, item) => sum + item.quantity, 0) ?? 0;
  const setShop = useShop((state) => state.set);
  const path = usePathname();
  const logout = useLogout();
  const { reset: clearLogoutError } = logout;
  useEffect(() => clearLogoutError(), [path, clearLogoutError]);
  const current = path.startsWith("/seller") ? "/seller" : path.startsWith("/ops") ? "/ops" : "/";
  // 저장된 값은 브라우저에서만 읽을 수 있어서, 서버가 그린 화면과 달라지지 않게 화면이 뜬 뒤에 보여 준다.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  // 상품 화면은 사는 단추가, 장바구니는 주문 단추가 아래쪽을 쓴다.
  const isProduct = /^\/products\/[^/]+$/.test(path);
  const hasMenuBar = current === "/" && !isProduct && !["/cart", "/checkout", "/join", "/login"].includes(path);
  useEffect(() => {
    // 휴대폰에서 지금 있는 메뉴가 화면 밖에 있으면 보이게 옮긴다.
    document.querySelectorAll<HTMLElement>("header .no-bar [aria-current]").forEach((link) => { const list = link.closest(".no-bar"); if (list) list.scrollLeft += link.getBoundingClientRect().left - list.clientWidth / 2; });
  }, [path, ready]);
  useEffect(() => {
    // iOS 사파리는 이 듣는 함수가 있어야 손가락으로 눌렀을 때 :active 모양을 보여 준다.
    const listen = () => {};
    document.addEventListener("touchstart", listen, { passive: true });
    return () => document.removeEventListener("touchstart", listen);
  }, []);
  // 새 디자인은 자기 틀을 쓴다(features/v2/shell.tsx). 모든 화면을 옮기면 이 틀을 지운다.
  if (path === "/v2" || path.startsWith("/v2/")) return ready ? children : null;
  // 카드를 눌러 상품 화면에 오면 사진이 먼저 자리를 잡고 나머지는 뒤이어 나타난다(globals.css의 after-photo).
  const page = <main key={path} className="enter flex-1">{ready ? children : null}</main>;
  // 로그인이나 가입을 마치면 보던 화면으로 돌아온다. 두 화면을 오갈 때는 처음에 보던 곳을 그대로 둔다. 검색어와 거르기도 함께 기억한다.
  const rememberPlace = () => { if (path !== "/login" && path !== "/join") setShop({ returnTo: window.location.pathname + window.location.search }); };
  const navLink = "press inline-flex min-h-11 items-center whitespace-nowrap hover:underline hover:underline-offset-4";
  const logoutButton = ready && myName && <button type="button" disabled={logout.isPending} onClick={() => logout.mutate()} className={navLink}>로그아웃</button>;
  const logoutError = logout.error && `로그아웃하지 못했어요. ${logout.error.message}`;

  return (
    <div className={`flex min-h-dvh flex-col ${isProduct || hasMenuBar ? "pb-(--bar) [--bar:calc(68px+env(safe-area-inset-bottom))] lg:[--bar:0px]" : "[--bar:0px]"}`}>
      {current === "/seller" || current === "/ops" ? <WorkHeader isSeller={current === "/seller"} path={path} logoutButton={logoutButton} logoutError={logoutError} /> : <header className="relative z-20 border-b-2 border-ink bg-white">
        <div className="wrap flex flex-wrap items-center gap-x-6 gap-y-2 py-3 lg:py-5">
          <Logo />
          <Suspense fallback={<div className="order-last h-12 w-full md:order-none md:max-w-xl md:flex-1" />}><SearchBox /></Suspense>
          <nav aria-label="내 메뉴" className="ml-auto flex items-center gap-4 font-medium sm:gap-5">
            {ready && myName ? <>{shows.alerts && <Link href="/alerts" aria-label="알림" className="press grid size-11 place-items-center"><Bell size={24} /></Link>}<Link href="/me" aria-label="마이페이지" className="press grid size-11 place-items-center max-lg:hidden"><UserRound size={25} /></Link></> : <><Link href="/login" onClick={rememberPlace} className={navLink}>로그인</Link><Link href="/join" onClick={rememberPlace} className={`${navLink} max-sm:hidden`}>회원가입</Link></>}
            <Link href="/closet" className={`${navLink} max-lg:hidden`}>내 옷장</Link>
            <Link href="/cart" className={navLink}>장바구니{ready && cartCount > 0 && <span className="ml-1.5 rounded-full border-2 border-ink bg-sun px-1.5 text-sm font-bold leading-5">{cartCount}</span>}</Link>
            {/* 좁은 화면에서는 아래 메뉴의 마이페이지에 있다. */}
            {logoutButton && <span className="max-lg:hidden">{logoutButton}</span>}
          </nav>
          {logoutError && <p role="alert" className="order-last w-full text-right font-bold text-alert max-lg:hidden">{logoutError}</p>}
        </div>
        <MenuRow path={path} />
      </header>}
      {isProduct ? <ViewTransition key={path} enter={{ "from-card": "after-photo", default: "none" }} default="none">{page}</ViewTransition> : page}
      {ready && hasMenuBar && <BottomNav path={path} />}
      {shows.alerts && ready && current === "/" && <WishAlert />}
      {ready && current === "/" && <Clerk />}
      <footer className="mt-20 bg-ink py-10 text-stone-300">
        <div className="wrap text-[15px]">
          {current === "/" && <nav aria-label="고객 안내" className="mb-7 grid grid-cols-2 gap-x-6 gap-y-7 border-b border-stone-600 pb-7 sm:grid-cols-3">
            {footerLinks.map(([title, links]) => <div key={title}><h2 className="mb-1 text-lg font-bold text-white">{title}</h2><ul>{links.map(([href, label]) => <li key={label}><Link href={href} className="inline-flex min-h-11 items-center hover:text-white hover:underline hover:underline-offset-4">{label}</Link></li>)}</ul></div>)}
          </nav>}
          <p className="flex flex-wrap gap-x-5"><span>이용약관</span><b className="text-white">개인정보처리방침</b></p>
          <p className="mt-3">Take a Look은 통신판매중개자이며 통신판매의 당사자가 아닙니다. 상품, 거래 정보, 거래에 대한 책임은 각 판매자에게 있습니다.</p>
          <p className="mt-3">© 2026 Take a Look</p>
        </div>
      </footer>
    </div>
  );
}
