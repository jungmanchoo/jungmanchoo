"use client";
import { useState } from "react";
import { ProductPicture } from "@/features/catalog/product-card";
import { findProduct } from "@/features/catalog/products";
import type { QuestionGroup } from "@/features/clerk/clerk-types";
import { Button, ButtonLink, Empty } from "@/features/shell/ui";
import { SellerGate } from "./seller-gate";
import { useWork } from "./work-store";

function QuestionCard({ item }: { item: QuestionGroup }) {
  const answerQuestion = useWork((state) => state.answerQuestion);
  const [text, setText] = useState(item.answer);
  const [isEditing, setIsEditing] = useState(false);
  const product = findProduct(item.productId)!;
  const isOpen = !item.answer || isEditing;
  return (
    <li className={`grid grid-cols-[72px_minmax(0,1fr)] gap-4 rounded-xl border-2 p-5 sm:grid-cols-[96px_minmax(0,1fr)] ${item.answer ? "border-stone-300" : "border-ink bg-sunlight"}`}>
      <div className="h-24 rounded-lg bg-white p-2 sm:h-32"><ProductPicture product={product} className="size-full" /></div>
      <div className="min-w-0">
        <p>{product.name}</p>
        <h2 className="text-xl font-black">{item.title}</h2>
        <p className="mt-1">손님 {item.count}명이 물었어요. {item.phrases.map((phrase) => `“${phrase}”`).join(", ")}</p>
        {isOpen ? (
          <form className="mt-3" onSubmit={(event) => { event.preventDefault(); if (text.trim()) { answerQuestion(item.id, text.trim()); setIsEditing(false); } }}>
            <label htmlFor={`answer-${item.id}`} className="font-bold">답<textarea id={`answer-${item.id}`} maxLength={200} value={text} onChange={(event) => setText(event.target.value)} className="field mt-1 !h-24 py-3" /></label>
            <div className="mt-3 flex justify-end"><Button type="submit" disabled={!text.trim()}>답하기</Button></div>
          </form>
        ) : <p className="mt-3 text-lg"><b>{item.answer}</b><br />상품 정보에 넣었어요. 다음부터는 껄룩이가 바로 답해요. <button type="button" className="min-h-11 font-bold underline underline-offset-4" onClick={() => setIsEditing(true)}>고치기</button></p>}
      </div>
    </li>
  );
}

function Questions() {
  const { shop, listings, questions } = useWork();
  const mine = questions.filter((item) => listings.some((listing) => listing.id === item.productId && listing.shopName === shop?.name));
  const left = mine.filter((item) => !item.answer).length;
  if (mine.length === 0) return <div className="wrap max-w-5xl pt-10"><Empty title="새 질문이 없어요"><ButtonLink href="/seller">판매자 홈으로</ButtonLink></Empty></div>;
  return (
    <div className="wrap max-w-5xl pt-10">
      <h1 className="title">{left > 0 ? `새 질문 ${left}개` : "새 질문이 없어요"}</h1>
      <p className="mt-2 text-lg">껄룩이가 상품 정보에서 답을 찾지 못한 질문이에요. 뜻이 같은 질문은 하나로 묶었어요.</p>
      <ul className="mt-6 grid gap-4">{mine.map((item) => <QuestionCard key={item.id} item={item} />)}</ul>
      <div className="mt-6"><ButtonLink href="/seller" tone="line">판매자 홈으로</ButtonLink></div>
    </div>
  );
}
export const QuestionsPage = () => <SellerGate><Questions /></SellerGate>;
