"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useLogout } from "@/api/queries";
import { SERVER } from "@/api/server";
import { useMyName } from "@/features/shell/shop-store";
import { AlertText, noSave } from "./account-parts";
import { forgetChats } from "./chat-store";
import { Addresses, Cards, Graphics, Profile, Settings } from "./me-account";
import { useLooklog } from "./looklog-store";
import { MyReviews, Orders } from "./me-orders";
import { smallLine } from "./me-parts";
import { PageTitle, pageStyle, quiet, sunButton } from "./order-parts";
import { sampleLogin } from "./sample-account";
import { useMeSample } from "./sample-me";
import { LoginLink, TopBar } from "./shell";

/** note는 모양만 있는 탭의 안내. 서버에 이으면 지운다. */
const tabs = [
  { key: "orders", name: "주문 내역", Body: Orders },
  { key: "reviews", name: "내가 쓴 후기", Body: MyReviews },
  { key: "addresses", name: "배송지 관리", Body: Addresses, note: noSave },
  { key: "cards", name: "결제 정보", Body: Cards, note: "예시 카드예요. 바꾼 것은 서버에 저장되지 않아요." },
  { key: "profile", name: "개인정보 수정", Body: Profile, note: noSave },
  { key: "settings", name: "설정", Body: Settings, note: "모양만 있는 화면이에요. 바꾼 것은 서버에 저장되지 않아요." },
];

/** 휴대폰에서는 옆으로 밀고, 더 있는 쪽의 끝을 흐리게 한다. */
function Tabs({ now }: { now: string }) {
  const nav = useRef<HTMLElement>(null);
  const [more, setMore] = useState({ left: false, right: false });
  const look = () => { const { scrollLeft, clientWidth, scrollWidth } = nav.current!; setMore({ left: scrollLeft > 4, right: scrollLeft + clientWidth < scrollWidth - 4 }); };
  useEffect(() => {
    const here = nav.current?.querySelector<HTMLElement>("[aria-current]");
    if (nav.current && here) nav.current.scrollLeft = here.offsetLeft - (nav.current.clientWidth - here.offsetWidth) / 2;
    look();
    window.addEventListener("resize", look);
    return () => window.removeEventListener("resize", look);
  }, [now]);
  return (
    <div className="mt-5 border-b border-[#cfc9c2] lg:mt-6">
      <nav ref={nav} aria-label="마이페이지" onScroll={look} style={{ maskImage: `linear-gradient(90deg, ${more.left ? "transparent" : "#000"}, #000 32px calc(100% - 32px), ${more.right ? "transparent" : "#000"})` }} className="no-bar relative -mb-px flex gap-5.5 overflow-x-auto lg:gap-7.5">
        {tabs.map(({ key, name }) => <Link key={key} replace scroll={false} href={key === "orders" ? "/v2/me" : `/v2/me?tab=${key}`} aria-current={key === now ? "page" : undefined} className={`flex h-12 shrink-0 items-center whitespace-nowrap border-b-3 border-transparent font-medium hover:text-ink aria-[current]:border-ink aria-[current]:font-bold aria-[current]:text-ink lg:text-[17px] ${quiet}`}>{name}</Link>)}
      </nav>
    </div>
  );
}

/** 로그아웃하면 이 탭에만 둔 것을 비운다. 다음 손님에게 보이면 안 된다. */
const forgetCustomer = () => { useMeSample.setState(useMeSample.getInitialState(), true); useLooklog.setState(useLooklog.getInitialState(), true); forgetChats(); };

function Guest() {
  return (
    <div className="max-w-130">
      <p className={quiet}>로그인하면 주문 내역과 내가 쓴 후기를 볼 수 있어요</p>
      <LoginLink className={`${sunButton} mt-5 h-14`} />
      <h2 className="mb-1 mt-6 text-lg font-bold">설정</h2>
      <Graphics />
    </div>
  );
}

function Mine({ name }: { name: string }) {
  const asked = useSearchParams().get("tab");
  const { key, Body, note } = tabs.find((tab) => tab.key === asked) ?? tabs[0];
  const logout = useLogout("/v2", forgetCustomer);
  return (
    <>
      <div className="flex items-center justify-between gap-4">
        {/* 임시: 서버가 이메일을 주지 않아서 연습할 때만 예시를 보여 준다. */}
        <div className="min-w-0"><PageTitle>마이페이지</PageTitle><p className="truncate text-lg font-bold lg:hidden">{name}</p><p className={`truncate max-lg:text-[15px] lg:mt-1 ${quiet}`}><span className="max-lg:hidden">{name}{!SERVER && ", "}</span>{!SERVER && sampleLogin.email}</p></div>
        <button type="button" disabled={logout.isPending} onClick={() => logout.mutate()} className={`${smallLine} shrink-0`}>로그아웃</button>
      </div>
      {logout.error && <AlertText>{`로그아웃하지 못했어요. ${logout.error.message}`}</AlertText>}
      <Tabs now={key} />
      {note && <p className="mt-4 max-w-130 rounded-[14px] bg-ink/6 px-4 py-3 text-[15px]">{note}</p>}
      <Body key={key} />
    </>
  );
}

/** 새 디자인의 마이페이지. 탭은 주소(tab)에 적는다. 명세는 docs/specs/web-v2.md의 "마이페이지" */
export function MePage() {
  const name = useMyName();
  return (
    <>
      <TopBar title="마이페이지" />
      <div className={`${pageStyle} pb-16`}>{name ? <Mine name={name} /> : <><PageTitle>마이페이지</PageTitle><div className="lg:mt-4"><Guest /></div></>}</div>
    </>
  );
}
