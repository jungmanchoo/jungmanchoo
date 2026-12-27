"use client";
import { useState } from "react";
import { ProductPicture } from "@/features/catalog/product-card";
import { findProduct } from "@/features/catalog/products";
import { won } from "@/features/catalog/sample-products";
import { say, subject, topic } from "@/features/fit/fit-words";
import { useShop } from "@/features/shell/shop-store";
import { Button, ButtonLink, Empty } from "@/features/shell/ui";
import { SellerGate } from "./seller-gate";
import { reasonOf, type ReturnRequest } from "./seller-types";
import { useWork } from "./work-store";

const whyOf = (item: ReturnRequest) => item.misfit ? `${subject(item.misfit)} 안 맞아서` : { misfit: "사이즈가 안 맞아서", changed: "마음이 바뀌어서", defect: "불량이라서", wrong: "다른 옷이 와서" }[reasonOf(item)];
const undoClass = "min-h-11 font-bold underline underline-offset-4";

function ReturnCard({ item }: { item: ReturnRequest }) {
  const updateReturn = useWork((state) => state.updateReturn);
  const [draft, setDraft] = useState<string | null>(null);
  const product = findProduct(item.line.productId)!;
  const { size, colorName, quantity } = item.line;
  const paid = useShop((state) => state.orders.flatMap(({ lines }) => lines).find(({ id }) => id === item.line.id)?.paidPrice) ?? product.price;
  const answerLine = item.answer && <p className="mt-2 rounded-lg border-2 border-stone-300 bg-white px-4 py-3"><b>{item.buyerName} 님의 답</b><br />{item.answer}</p>;
  return (
    <li className={`grid grid-cols-[72px_minmax(0,1fr)] gap-4 rounded-xl border-2 p-5 sm:grid-cols-[96px_minmax(0,1fr)] ${item.status === "asked" ? "border-ink bg-sunlight" : "border-stone-300"}`}>
      <div className="h-24 rounded-lg bg-white p-2 sm:h-32"><ProductPicture product={product} color={product.colors.find(({ name }) => name === colorName)} className="size-full" /></div>
      <div className="min-w-0">
        <h2 className="text-xl font-black">{product.name} {size}, {whyOf(item)} 반품해요</h2>
        <p>{item.buyerName} 님, {colorName} {quantity}벌, {won(paid * quantity)}</p>
        {item.status === "accepted" ? <p className="mt-2"><b>반품을 받기로 했어요. 재고와 받을 돈도 고쳤어요.</b> <button type="button" className={undoClass} onClick={() => updateReturn(item.id, { status: "asked" })}>되돌리기</button></p>
          : item.status === "question" ? <p className="mt-2"><b>물어봤어요. 답을 기다리고 있어요.</b> <button type="button" className={undoClass} onClick={() => updateReturn(item.id, { status: "asked", question: "" })}>되돌리기</button><br />{item.question}</p>
          : <>
            <p className="mt-2 text-lg">{item.misfit && item.triedFit && `떼껄룩에서 입어 봤을 때 ${topic(item.misfit)} ${say(item.triedFit, "quote")} 나왔어요. `}회수 주소는 주문한 곳과 같아요.</p>
            {answerLine}
            {draft === null ? (
              <div className="mt-4 flex flex-wrap justify-end gap-2">
                <Button tone="line" onClick={() => setDraft(item.misfit ? `${subject(item.misfit)} 어떻게 안 맞았는지 알려 주시겠어요?` : "")}>손님에게 물어보기</Button>
                <Button onClick={() => updateReturn(item.id, { status: "accepted" })}>반품 받기</Button>
              </div>
            ) : (
              <form className="mt-4" onSubmit={(event) => { event.preventDefault(); if (draft.trim()) { updateReturn(item.id, { status: "question", question: draft.trim(), answer: "" }); setDraft(null); } }}>
                <label htmlFor={`question-${item.id}`} className="font-bold">물어볼 말<textarea id={`question-${item.id}`} maxLength={200} value={draft} onChange={(event) => setDraft(event.target.value)} className="field mt-1 !h-24 py-3" /></label>
                <div className="mt-3 flex justify-end gap-2"><Button tone="line" onClick={() => setDraft(null)}>그만두기</Button><Button type="submit" disabled={!draft.trim()}>보내기</Button></div>
              </form>
            )}
          </>}
      </div>
    </li>
  );
}

function Returns() {
  const { shop, listings, returns } = useWork();
  const mine = returns.filter((item) => listings.some((listing) => listing.id === item.line.productId && listing.shopName === shop?.name));
  const left = mine.filter((item) => item.status === "asked").length;
  if (mine.length === 0) return <div className="wrap max-w-5xl pt-10"><Empty title="들어온 반품 신청이 없어요"><ButtonLink href="/seller">판매자 홈으로</ButtonLink></Empty></div>;
  return (
    <div className="wrap max-w-5xl pt-10">
      <h1 className="title">{left > 0 ? `반품 신청 ${left}건` : "새 반품 신청이 없어요"}</h1>
      <ul className="mt-6 grid gap-4">{mine.map((item) => <ReturnCard key={item.id} item={item} />)}</ul>
      <div className="mt-6"><ButtonLink href="/seller" tone="line">판매자 홈으로</ButtonLink></div>
    </div>
  );
}
export const ReturnsPage = () => <SellerGate><Returns /></SellerGate>;
