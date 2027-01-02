"use client";
import { useSearchParams } from "next/navigation";
import { Fragment } from "react";
import { useLife } from "@/features/shell/life-store";
import { usePlace } from "@/features/shell/place";
import { useMyName, useShop } from "@/features/shell/shop-store";
import { Fresh, HeroPart, KindBar, Looks, Popular, sectionStyle, ShelfPart, TestBanner } from "./home-parts";
import { tabOf } from "./list-query";
import { ProductList } from "./product-list";
import { guestHome, type HomeSample, memberHome, testedHome } from "./sample-home";

function Recommended({ home }: { home: HomeSample }) {
  usePlace();
  return (
    <>
      <Looks title={home.looksTitle} looks={home.looks} />
      {home.shelves.map((shelf, index) => <Fragment key={shelf.title}><ShelfPart shelf={shelf} />{home.testAfter === index && <TestBanner />}</Fragment>)}
      <Popular />
      <Fresh />
      <p className={`${sectionStyle} text-[15px] text-[#5c5650]`}>새로 만드는 중인 화면이에요. 코디와 날씨, 그에 맞춘 추천 옷은 예시예요.</p>
    </>
  );
}

/** 손님에 따라 고른 홈의 예시. 맞춤 추천을 끈 손님에게는 취향으로 고른 것을 보여 주지 않는다. */
export function useHomeSample() {
  const name = useMyName();
  const taste = useLife((state) => state.taste);
  const personalized = useShop((state) => state.personalized);
  return !name ? guestHome : taste && personalized ? testedHome(name) : memberHome(name);
}

/** 큰 그림과 탭은 그대로 두고, 탭이나 검색에 따라 아래만 바꾼다. */
export function HomePage() {
  const params = useSearchParams();
  const tab = tabOf(params);
  const q = params.get("q")?.trim() ?? "";
  const home = useHomeSample();
  return (
    <div className="pb-28 lg:pb-30">
      <HeroPart hero={home.hero} />
      <KindBar tab={tab} q={q} />
      {/* 새로 찾을 때마다 새로 시작해서, 뒤로 가면 앞서 보던 목록의 그 자리로 돌아간다. */}
      {tab || q ? <ProductList key={`${q} ${tab}`} /> : <Recommended home={home} />}
    </div>
  );
}
