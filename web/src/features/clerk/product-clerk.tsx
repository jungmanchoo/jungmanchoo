"use client";
import type { GarmentKind, Product } from "@/features/catalog/catalog-types";
import { useWork } from "@/features/seller/work-store";
import { Button } from "@/features/shell/ui";
import { callClerk } from "./clerk-store";
import { productQuestions } from "./screen-questions";

/** 상품 화면의 질문 자리. 누르면 화면을 다니던 껄룩이가 답한다. */
export const AskClerk = ({ kind }: { kind: GarmentKind }) => (
  <div className="mt-4 flex flex-wrap gap-2">{productQuestions(kind).map((example) => <button key={example} type="button" onClick={() => callClerk(example)} className="min-h-11 rounded-full border-2 border-stone-300 px-4 hover:border-ink">{example}</button>)}<Button tone="yellow" className="!min-h-11 !rounded-full" onClick={() => callClerk()}>직접 물어보기</Button></div>
);

/** 판매자가 답해서 상품 정보에 들어간 질문 */
export function AnsweredQuestions({ product }: { product: Product }) {
  const answered = useWork((state) => state.questions).filter((item) => item.productId === product.id && item.answer);
  if (answered.length === 0) return null;
  return (
    <section className="mt-10">
      <h3 className="text-xl font-black">판매자가 답한 질문</h3>
      <dl className="mt-4 border-t-2 border-ink">
        {answered.map((item) => <div key={item.id} className="border-b border-stone-200 py-4"><dt className="font-bold">{item.title} {item.isMine && <span className="ml-1 rounded-full bg-sun px-2.5 py-0.5 text-[15px]">내가 물어본 질문</span>}</dt><dd className="mt-1 text-[17px]">{item.answer}</dd></div>)}
      </dl>
    </section>
  );
}
