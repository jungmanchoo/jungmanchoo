"use client";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { won } from "@/features/catalog/sample-products";
import { usePlace } from "@/features/shell/place";
import { useMyName } from "@/features/shell/shop-store";
import { chipStyle, type Choice, Colors, Facts, Others, Picture, Sizes } from "./chat-product";
import { openChat } from "./chat-store";
import { tell } from "./notice";
import { columnsStyle, Lookbook, pageStyle, PartTabs, sectionStyle, smallTitle, titleStyle } from "./product-page";
import { colorsOf, goesWith, productOf, productQuestions, reviewsOf, samplePage, similarTo, sizesOf } from "./sample-chat";
import { goBack, TopBar } from "./shell";

/** 임시: 홈과 채팅에 나오는 예시 옷의 상품 상세. 값은 모두 피그마의 예시다. 추천을 서버의 상품으로 바꾸면 이 화면과 주소를 지운다. */
export function SampleProductPage({ id }: { id: string }) {
  usePlace();
  const router = useRouter();
  const isMember = useMyName() !== null;
  const product = productOf(id);
  const sizes = sizesOf(product.kind);
  const [choice, setChoice] = useState<Choice>({ color: colorsOf(product)[0][0], size: isMember ? sizes[1] ?? sizes[0] : sizes.length === 1 ? sizes[0] : undefined });
  const [asksSize, setAsksSize] = useState(false);
  const chooser = { product, choice, onChoose: (next: Choice) => { setChoice(next); setAsksSize(false); } };
  const open = (next: string) => router.push(samplePage(next));
  const reviews = reviewsOf(product.kind);
  const asked = asksSize && <p role="alert" className="mb-2.5 font-bold">사이즈를 골라주세요</p>;
  const cannot = (what: string) => { if (choice.size) tell(`예시 상품이라 ${what} 수 없어요`); else setAsksSize(true); };
  // 예시 옷은 담거나 살 수 없다. 사이즈를 고르게 하는 것까지만 실제 상품과 같다.
  const actions = (
    <div className="flex gap-2 lg:gap-2.5">
      <button type="button" onClick={() => cannot("담을")} className="h-13.5 flex-1 rounded-[10px] border border-ink bg-white font-bold hover:bg-[#f2f2f2] lg:h-15 lg:text-[17px]">장바구니 담기</button>
      <button type="button" onClick={() => cannot("구매할")} className="h-13.5 flex-1 rounded-[10px] bg-[#c94a18] font-bold text-white hover:bg-[#b34114] lg:h-15 lg:text-[17px]">구매하기</button>
    </div>
  );
  return (
    <>
      <TopBar title="상품 상세" backTo="/v2" toLast />
      <div className={pageStyle}>
        <Link href="/v2" onNavigate={goBack} className="press -ml-1 mb-3.5 inline-flex h-11 items-center gap-2.5 font-medium max-lg:hidden"><ArrowLeft size={21} />돌아가기</Link>
        <div className={columnsStyle}>
          <Picture product={product} className="h-[340px] lg:h-[660px]" />
          <div className="flex min-w-0 flex-col max-lg:mt-5.5 lg:pt-0.5">
            <p className="text-[15px] text-[#5c5650] lg:text-base">{product.brand}</p>
            <div className="lg:flex lg:items-baseline lg:justify-between lg:gap-5">
              <h1 className="text-2xl font-bold leading-[1.4] tracking-[-0.04em] lg:text-[32px]">{product.name}</h1>
              <p className="shrink-0 text-xl font-bold leading-[1.4] tracking-[-0.03em] lg:text-2xl">{won(product.salePrice)}</p>
            </div>
            <p className="mt-1 text-[15px] text-[#5c5650]">예시 상품이에요. 가격과 치수, 추천 사이즈, 리뷰는 실제 값이 아니에요.</p>
            <div className="rounded-[10px] bg-[#f2f2f2] px-4.5 py-4.5 max-lg:order-last max-lg:mt-7 lg:mb-2 lg:mt-5 lg:px-5.5"><p className="text-[15px] text-[#5c5650]">추천 이유</p><p className="mt-1 text-lg font-bold leading-[1.35] tracking-[-0.035em] lg:text-[19px]">{product.reason}</p></div>
            <div><Colors {...chooser} /><Sizes {...chooser} /><div className="mt-7 max-lg:hidden">{asked}{actions}</div></div>
          </div>
        </div>

        <PartTabs reviewCount={reviews.length} />
        <section id="info" className={sectionStyle}><h2 className={`mb-4 ${titleStyle}`}>정보</h2><div className={`${columnsStyle} max-lg:space-y-6 lg:items-start`}><Facts product={product} /></div></section>
        <section id="reviews" className={sectionStyle}>
          <h2 className={`mb-4 ${titleStyle}`}>리뷰 {reviews.length}</h2>
          <ul className="grid gap-3 lg:grid-cols-3">{reviews.map(({ who, text }) => <li key={who} className="rounded-[10px] border border-ink/20 px-4.5 pb-5 pt-4.5"><p className="mb-1.5 text-[15px] text-[#5c5650]">{who}</p><p>{text}</p></li>)}</ul>
        </section>
        <Lookbook sampleId={product.id} />
        <section id="questions" className={sectionStyle}>
          <h2 className={`mb-4 ${titleStyle}`}>문의</h2>
          <h3 className={`${smallTitle} mb-3.5!`}>누르면 AI가 바로 답해줘요</h3>
          <div className="flex flex-wrap gap-2">{productQuestions.map((text) => <button key={text} type="button" onClick={() => openChat(text)} className={chipStyle}>{text}</button>)}</div>
        </section>
        <div className={`mt-11 border-t border-ink/12 pt-8.5 max-lg:space-y-8.5 lg:mt-14 ${columnsStyle}`}><Others title="세트로 입기 좋은 옷" ids={goesWith(product)} onOpen={open} /><Others title="비슷한 옷" ids={similarTo(product)} onOpen={open} /></div>
      </div>
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-ink/12 bg-white px-4 pb-[calc(11px+env(safe-area-inset-bottom))] pt-[11px] lg:hidden">{asked}{actions}</div>
    </>
  );
}
