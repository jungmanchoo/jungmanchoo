"use client";
import { ArrowLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { won } from "@/features/catalog/sample-products";
import { usePlace } from "@/features/shell/place";
import { useMyName } from "@/features/shell/shop-store";
import { SampleHeart } from "./chat-product";
import { CoverPicture } from "./home-parts";
import { pressSave, useLooklog } from "./looklog-store";
import { tell, tellUnready } from "./notice";
import { quiet } from "./order-parts";
import { columnsStyle } from "./product-page";
import { type Pick, productOf, samplePage } from "./sample-chat";
import { type Outfit, outfitOf, outfitPage, similarOutfits } from "./sample-outfits";
import { goBack, TopBar } from "./shell";

/** 뒤로 가면 나오는 화면의 이름. 바로 들어왔으면 홈이다. */
function useBackName() {
  const [name, setName] = useState("홈으로");
  useEffect(() => {
    const { navigation } = window;
    const before = navigation?.entries()[(navigation.currentEntry?.index ?? 0) - 1]?.url;
    const path = before ? new URL(before).pathname : "/v2";
    setName(path === "/v2" ? "홈으로" : path.startsWith("/v2/outfits/") ? "이전 코디로" : path.startsWith("/v2/looklog") ? "룩로그로" : path === "/v2/closet" ? "내 옷장으로" : "이전 화면으로");
  }, []);
  return name;
}

const Item = ({ pick: { id, reason } }: { pick: Pick }) => {
  const product = productOf(id);
  return (
    <li className="relative border-b border-ink/12">
      <Link href={samplePage(id)} className="press flex items-center gap-4 py-3 max-lg:pr-12 hover:bg-[#f8f8f8]">
        <img src={product.photo} alt="" className="h-[106px] w-[88px] shrink-0 bg-[#f2f2f2] object-cover" />
        <span className="min-w-0 leading-[1.4]"><span className={`block text-[15px] ${quiet}`}>{product.brand}</span><span className="block font-bold lg:text-[17px]">{product.name}</span><b className="block lg:text-[17px]">{won(product.salePrice)}</b><span className={`mt-0.5 block text-[15px] lg:text-base ${quiet}`}>{reason}</span></span>
      </Link>
      {/* 휴대폰에서는 줄의 오른쪽에, 웹에서는 사진 위에 둔다. */}
      <SampleHeart product={product} className="size-8 max-lg:right-1 max-lg:top-[calc(50%-16px)] max-lg:border-transparent! max-lg:bg-transparent! lg:left-[54px] lg:top-4 lg:size-7.5" />
    </li>
  );
};

const Similar = ({ outfit: { id, title, note, cover, color, light, from } }: { outfit: Outfit }) => (
  <li className="w-[234px] shrink-0 snap-start lg:w-auto">
    <Link href={outfitPage(id)} className={`press-card relative flex h-full flex-col ${light ? "text-white" : ""}`} style={{ background: color }}>
      <CoverPicture cover={cover} at="inPage" className="h-[238px] w-full lg:h-[350px]" />
      <span className="absolute left-3.5 top-3.5 rounded-md bg-white px-3 py-1.5 text-[15px] font-bold leading-[1.4] text-ink">{from}</span>
      <span className="block px-5 pb-5 pt-4 lg:px-6"><b className="block text-lg leading-snug tracking-[-0.03em] lg:text-[21px]">{title}</b><span className="lg:text-[17px]">{note}</span></span>
    </Link>
  </li>
);

/** 떼껄룩이 제안한 옷차림 한 벌. 코디와 옷은 모두 예시다. 명세는 docs/specs/web-v2.md의 "코디" */
export function OutfitPage({ id }: { id: string }) {
  usePlace();
  const outfit = outfitOf(id)!;
  const { title, note, cover, color, light, from, picks } = outfit;
  const isMember = useMyName() !== null;
  const isMine = from === "내 룩북";
  const isSaved = useLooklog((state) => state.saved.includes(id)) || isMine;
  const backName = useBackName();
  const similar = similarOutfits(outfit, isMember);
  return (
    <>
      <TopBar title="코디" backTo="/v2" toLast />
      <div className="pb-28 lg:px-10 lg:pb-30 lg:pt-6.5">
        <Link href="/v2" onNavigate={goBack} className="press -ml-1 mb-3.5 inline-flex h-11 items-center gap-2.5 font-medium max-lg:hidden"><ArrowLeft size={21} />{backName} 돌아가기</Link>
        <div className={columnsStyle}>
          <CoverPicture cover={cover} at="inPage" className="h-[434px] w-full lg:h-[740px]" />
          <div className="flex min-w-0 flex-col px-4 pt-5.5 lg:px-0 lg:pt-0.5">
            {from && <p className={`mb-1 text-[15px] font-medium ${quiet}`}>{from}</p>}
            <h2 className="text-balance text-2xl font-bold leading-[1.35] tracking-[-0.04em] lg:text-[36px]">{title}</h2>
            <p className={`mt-1 lg:text-lg ${quiet}`}>{note}</p>
            <div className="mt-5 lg:order-last lg:mt-6">
              <div className="grid grid-cols-[3fr_4fr] gap-2 lg:gap-2.5">
                <button type="button" aria-pressed={isSaved} onClick={() => { if (isMine) tell("이미 내 룩북에 있는 코디예요"); else pressSave(id); }} className="press h-13.5 rounded-[10px] border border-ink bg-white font-bold hover:bg-ink/6 aria-pressed:bg-sun lg:h-15 lg:text-[17px]">{isSaved ? "룩북에 있어요" : "룩북에 저장"}</button>
                <button type="button" onClick={() => tellUnready("한 번에 입어보기는")} className="press h-13.5 rounded-[10px] bg-ink font-bold text-white hover:bg-ink/85 lg:h-15 lg:text-[17px]">한 번에 입어보기</button>
              </div>
              {isSaved && <Link href="/v2/closet?tab=book" className={`mt-1 inline-flex h-11 items-center underline underline-offset-4 hover:text-ink ${quiet}`}>내 옷장에서 보기</Link>}
            </div>
            <section className="mt-6 lg:mt-8">
              <h3 className="border-b border-ink/12 pb-3 text-[17px] font-bold lg:text-lg">이 코디의 옷 {picks.length}</h3>
              <ul>{picks.map((pick) => <Item key={pick.id} pick={pick} />)}</ul>
            </section>
          </div>
        </div>
        {similar.length > 0 && (
          <section className="mt-11 lg:mt-16">
            <h3 className={`px-4 py-3 text-xl font-bold leading-[1.3] tracking-[-0.03em] lg:px-6 lg:py-3.5 lg:text-2xl ${light ? "text-white" : ""}`} style={{ background: color }}>비슷한 룩북</h3>
            <div className="flex items-center justify-between gap-3 py-3 max-lg:px-4 lg:py-4">
              <p className={`text-[15px] lg:text-base ${quiet}`}>입는 날과 스타일이 비슷한 코디예요</p>
              <Link href={`/v2/looklog?outfit=${id}`} className="press flex min-h-11 shrink-0 items-center gap-1 text-[15px] font-bold lg:text-base">룩 더 보기<ChevronRight size={18} strokeWidth={2.2} /></Link>
            </div>
            <ul className="no-bar flex snap-x scroll-px-4 gap-3 overflow-x-auto max-lg:px-4 lg:grid lg:grid-cols-3 lg:gap-4">{similar.map((other) => <Similar key={other.id} outfit={other} />)}</ul>
          </section>
        )}
        <p className={`mt-9 text-[15px] max-lg:px-4 ${quiet}`}>코디와 옷, 가격은 모두 예시예요.</p>
      </div>
    </>
  );
}
