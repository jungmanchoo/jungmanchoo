"use client";
import { Fragment } from "react";
import { useLife } from "@/features/shell/life-store";
import { useMyName, useShop } from "@/features/shell/shop-store";
import { Fresh, HeroPart, KindBar, Looks, Popular, sectionStyle, ShelfPart, TestBanner } from "./home-parts";
import { guestHome, memberHome, testedHome } from "./sample-home";

export function HomePage() {
  const name = useMyName();
  const taste = useLife((state) => state.taste);
  const personalized = useShop((state) => state.personalized);
  // 맞춤 추천을 끈 손님에게는 취향으로 고른 것을 보여 주지 않는다.
  const home = !name ? guestHome : taste && personalized ? testedHome(name) : memberHome(name);
  return (
    <div className="pb-28 lg:pb-30">
      <HeroPart hero={home.hero} />
      <KindBar />
      <Looks title={home.looksTitle} looks={home.looks} />
      {home.shelves.map((shelf, index) => <Fragment key={shelf.title}><ShelfPart shelf={shelf} />{home.testAfter === index && <TestBanner />}</Fragment>)}
      <Popular shelf={home.popular} />
      <Fresh shelf={home.fresh} />
      <p className={`${sectionStyle} text-[15px] text-[#5c5650]`}>새로 만드는 중인 화면이에요. 상품, 날씨, 추천은 모두 예시예요.</p>
    </div>
  );
}
