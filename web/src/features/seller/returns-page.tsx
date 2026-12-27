"use client";
import { type ReactNode, useState } from "react";
import type { ReturnDecision, ReturnView } from "@/api/contract";
import { useDecideReturn, useSellerReturns } from "@/api/queries";
import { SERVER } from "@/api/server";
import type { Product, ProductColor, Size } from "@/features/catalog/catalog-types";
import { ProductPicture } from "@/features/catalog/product-card";
import { findProduct } from "@/features/catalog/products";
import { won } from "@/features/catalog/sample-products";
import { say, subject, topic } from "@/features/fit/fit-words";
import { BoxLoading, LoadFailed } from "@/features/shell/loading";
import { useShop } from "@/features/shell/shop-store";
import { Button, ButtonLink, Empty } from "@/features/shell/ui";
import { OwnerGate, SellerGate } from "./seller-gate";
import { reasonOf } from "./seller-types";
import { useWork } from "./work-store";

const whyOf = (item: Request) => item.misfit ? `${subject(item.misfit)} 안 맞아서` : { misfit: "사이즈가 안 맞아서", changed: "마음이 바뀌어서", defect: "불량이라서", wrong: "다른 옷이 와서" }[item.reason];
const undoClass = "min-h-11 font-bold underline underline-offset-4";

/** 연습 모드와 쇼핑몰 서버의 반품을 같은 카드로 보여 준다. */
type Request = Pick<ReturnView, "id" | "quantity" | "buyerName" | "reason" | "misfit" | "triedFit" | "status" | "question" | "answer" | "refusal" | "dispute" | "settledAt"> & { product: Product; size: Size; color?: ProductColor; price: number };

function ReturnCard({ item, acceptedNote, isPending, error, onClose, onDecide }: { item: Request; acceptedNote: string; isPending?: boolean; error?: Error | null; /** 그만두면 지난 오류를 지운다. */ onClose?: () => void; /** 저장까지 끝나면 onDone을 부른다. */ onDecide: (decision: ReturnDecision, onDone?: () => void) => void }) {
  const [draft, setDraft] = useState<{ kind: "question" | "refusal"; text: string } | null>(null);
  const text = draft?.text.trim() ?? "";
  const { product, size, color, quantity, price } = item;
  const answerLine = item.answer && <p className="mt-2 rounded-lg border-2 border-stone-300 bg-white px-4 py-3"><b>{item.buyerName} 님의 답</b><br /><span className="whitespace-pre-line">{item.answer}</span></p>;
  return (
    <li className={`grid grid-cols-[72px_minmax(0,1fr)] gap-4 rounded-xl border-2 p-5 sm:grid-cols-[96px_minmax(0,1fr)] ${item.status === "asked" ? "border-ink bg-sunlight" : "border-stone-300"}`}>
      <div className="h-24 rounded-lg bg-white p-2 sm:h-32"><ProductPicture product={product} color={color} className="size-full" /></div>
      <div className="min-w-0 wrap-anywhere">
        <h2 className="text-xl font-black">{product.name} {size}, {whyOf(item)} 반품해요</h2>
        <p>{item.buyerName} 님, {color?.name} {quantity}벌, {won(price * quantity)}</p>
        {item.settledAt ? <p className="mt-2"><b>{item.status === "accepted" ? `운영자가 반품을 받으라고 정했어요. ${acceptedNote}` : "운영자도 거절이 맞다고 정했어요."}</b></p>
          : item.status === "disputed" ? <p className="mt-2"><b>손님이 운영자에게 확인을 부탁했어요. 운영자가 보고 있어요.</b><br /><span className="whitespace-pre-line">{item.dispute}</span></p>
          : item.status === "refused" ? <p className="mt-2"><b>거절했어요.</b> <button type="button" disabled={isPending} className={undoClass} onClick={() => onDecide({ status: "asked" })}>되돌리기</button><br /><span className="whitespace-pre-line">{item.refusal}</span></p>
          : item.status === "accepted" ? <p className="mt-2"><b>반품을 받기로 했어요. {acceptedNote}</b> <button type="button" disabled={isPending} className={undoClass} onClick={() => onDecide({ status: "asked" })}>되돌리기</button></p>
          : item.status === "question" ? <p className="mt-2"><b>물어봤어요. 답을 기다리고 있어요.</b> <button type="button" disabled={isPending} className={undoClass} onClick={() => onDecide({ status: "asked" })}>되돌리기</button><br /><span className="whitespace-pre-line">{item.question}</span></p>
          : <>
            <p className="mt-2 text-lg">{item.misfit && item.triedFit && `떼껄룩에서 입어 봤을 때 ${topic(item.misfit)} ${say(item.triedFit, "quote")} 나왔어요. `}회수 주소는 주문한 곳과 같아요.</p>
            {answerLine}
            {draft === null ? (
              <div className="mt-4 flex flex-wrap justify-end gap-2">
                <Button tone="line" onClick={() => setDraft({ kind: "refusal", text: "" })}>거절하기</Button>
                <Button tone="line" onClick={() => setDraft({ kind: "question", text: item.misfit ? `${subject(item.misfit)} 어떻게 안 맞았는지 알려 주시겠어요?` : "" })}>손님에게 물어보기</Button>
                <Button disabled={isPending} onClick={() => onDecide({ status: "accepted" })}>반품 받기</Button>
              </div>
            ) : (
              <form className="mt-4" onSubmit={(event) => { event.preventDefault(); if (text) onDecide(draft.kind === "question" ? { status: "question", question: text } : { status: "refused", refusal: text }, () => setDraft(null)); }}>
                <label htmlFor={`question-${item.id}`} className="font-bold">{draft.kind === "question" ? "물어볼 말" : "거절하는 이유"}<textarea id={`question-${item.id}`} maxLength={200} value={draft.text} onChange={(event) => setDraft({ ...draft, text: event.target.value })} className="field mt-1 !h-24 py-3" /></label>
                {draft.kind === "refusal" && <p className="mt-2">손님에게 그대로 보여요. 손님은 운영자에게 확인을 부탁할 수 있어요.</p>}
                <div className="mt-3 flex justify-end gap-2"><Button tone="line" disabled={isPending} onClick={() => { setDraft(null); onClose?.(); }}>그만두기</Button><Button type="submit" disabled={!text || isPending}>보내기</Button></div>
              </form>
            )}
          </>}
        {error && <p role="alert" className="mt-2 font-bold text-alert">{error.message}</p>}
      </div>
    </li>
  );
}

function ReturnList({ left, children }: { left: number; children: ReactNode[] }) {
  if (children.length === 0) return <div className="wrap max-w-5xl pt-10"><Empty title="들어온 반품 신청이 없어요"><ButtonLink href="/seller">판매자 홈으로</ButtonLink></Empty></div>;
  return (
    <div className="wrap max-w-5xl pt-10">
      <h1 className="title">{left > 0 ? `반품 신청 ${left}건` : "새 반품 신청이 없어요"}</h1>
      <ul className="mt-6 grid gap-4">{children}</ul>
      <div className="mt-6"><ButtonLink href="/seller" tone="line">판매자 홈으로</ButtonLink></div>
    </div>
  );
}

function PracticeReturns() {
  const { shop, listings, returns, updateReturn } = useWork();
  const orders = useShop((state) => state.orders);
  const mine = returns.filter((item) => listings.some((listing) => listing.id === item.line.productId && listing.shopName === shop?.name));
  return (
    <ReturnList left={mine.filter(({ status }) => status === "asked").length}>
      {mine.map(({ line, ...item }) => {
        const product = findProduct(line.productId)!;
        const price = orders.flatMap(({ lines }) => lines).find(({ id }) => id === line.id)?.paidPrice ?? product.price;
        const request = { ...item, refusal: item.refusal ?? null, dispute: item.dispute ?? null, settledAt: item.settledAt ?? null, reason: reasonOf({ line, ...item }), product, size: line.size, color: product.colors.find(({ name }) => name === line.colorName), quantity: line.quantity, price };
        // 되돌리면 물은 말과 거절한 이유를, 새로 물으면 지난 답을 지운다.
        return <ReturnCard key={item.id} item={request} acceptedNote="재고와 받을 돈도 고쳤어요." onDecide={(decision, onDone) => { updateReturn(item.id, { ...decision, ...(decision.status === "question" && { answer: "" }), ...(decision.status === "asked" && item.status === "question" && { question: "" }), ...(decision.status === "asked" && { refusal: undefined }) }); onDone?.(); }} />;
      })}
    </ReturnList>
  );
}

function ServerReturns() {
  const { data: returns, error, refetch } = useSellerReturns();
  const decide = useDecideReturn();
  if (!returns) return <div className="wrap max-w-5xl pt-10">{error ? <LoadFailed what="반품을" error={error} onRetry={() => void refetch()} /> : <BoxLoading />}</div>;
  return (
    <ReturnList left={returns.filter(({ status }) => status === "asked").length}>
      {returns.map(({ item: { product, size, color, price }, ...request }) => (
        <ReturnCard key={request.id} item={{ ...request, product, size, color, price }} acceptedNote="옷이 돌아오면 판매자 홈에서 재고를 고쳐 주세요." isPending={decide.isPending}
          error={decide.variables?.id === request.id ? decide.error : null} onClose={decide.reset} onDecide={(decision, onDone) => decide.mutate({ id: request.id, ...decision }, { onSuccess: onDone })} />
      ))}
    </ReturnList>
  );
}
export const ReturnsPage = () => SERVER ? <OwnerGate><ServerReturns /></OwnerGate> : <SellerGate><PracticeReturns /></SellerGate>;
