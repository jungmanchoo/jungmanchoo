"use client";
import Link from "next/link";
import { useState } from "react";
import type { OrderItem, ReturnReason, ReturnView } from "@/api/contract";
import { useAnswerReturn, useAskReturn, useCancelReturn, useDisputeReturn, type useReturns } from "@/api/queries";
import { measureFit, UNKNOWN_PART } from "@/features/fit/fit-rules";
import { say, topic } from "@/features/fit/fit-words";
import { useShop } from "@/features/shell/shop-store";
import { Button, Choices, Sheet } from "@/features/shell/ui";

export const reasons: Record<ReturnReason, string> = { misfit: "사이즈가 안 맞아요", changed: "마음이 바뀌었어요", defect: "불량이에요", wrong: "다른 옷이 왔어요" };
const lineClass = "min-h-11 underline underline-offset-4";

/** products는 다시 주문할 상품 화면의 주소 앞부분 */
export function Request({ request, products = "/products" }: { request: ReturnView; products?: string }) {
  const [text, setText] = useState("");
  const answer = useAnswerReturn();
  const cancel = useCancelReturn();
  const dispute = useDisputeReturn();
  const failure = answer.error ?? cancel.error ?? dispute.error;
  const canDispute = request.status === "refused" && !request.settledAt;
  const inputId = `answer-${request.id}`;
  return (
    <div className="w-full rounded-lg border-2 border-stone-300 px-4 py-3 wrap-anywhere">
      <b>{{ asked: "판매자가 반품 신청을 보고 있어요", question: "판매자가 물어봤어요", accepted: request.settledAt ? "운영자가 확인하고 반품을 받기로 정했어요" : "판매자가 반품을 받기로 했어요", refused: request.settledAt ? "운영자가 확인했지만 반품할 수 없어요" : "판매자가 반품을 거절했어요", disputed: "운영자가 반품을 확인하고 있어요" }[request.status]}</b>
      <p className="text-stone-600">{request.quantity}벌, {reasons[request.reason]}</p>
      {request.status === "question" && (
        <form onSubmit={(event) => { event.preventDefault(); if (text.trim() && !answer.isPending) answer.mutate({ id: request.id, answer: text.trim() }); }}>
          <label htmlFor={inputId}><span className="whitespace-pre-line">{request.question}</span><textarea id={inputId} maxLength={200} value={text} onChange={(event) => setText(event.target.value)} className="field mt-2 !h-24 py-3" /></label>
          <div className="mt-2 flex justify-end"><Button type="submit" disabled={!text.trim() || answer.isPending}>답 보내기</Button></div>
        </form>
      )}
      {request.refusal && request.status !== "accepted" && <p className="mt-1">판매자가 적은 이유: <span className="whitespace-pre-line">{request.refusal}</span></p>}
      {canDispute && (
        <form className="mt-3" onSubmit={(event) => { event.preventDefault(); if (text.trim() && !dispute.isPending) dispute.mutate({ id: request.id, dispute: text.trim() }); }}>
          <label htmlFor={inputId}>받아들일 수 없으면 이유를 적어 운영자에게 한 번 부탁할 수 있어요.<textarea id={inputId} maxLength={200} value={text} onChange={(event) => setText(event.target.value)} className="field mt-2 !h-24 py-3" /></label>
          <div className="mt-2 flex justify-end"><Button type="submit" disabled={!text.trim() || dispute.isPending}>운영자에게 부탁하기</Button></div>
        </form>
      )}
      {failure && <p role="alert" className="mt-2 font-bold text-alert">{failure.message}</p>}
      <div className="flex flex-wrap gap-x-5">
        {request.reason !== "changed" && request.status !== "refused" && <Link href={`${products}/${request.item.productId}`} className={`inline-flex items-center font-bold ${lineClass}`}>다시 주문하기</Link>}
        {(request.status === "asked" || request.status === "question") && <button type="button" disabled={cancel.isPending} onClick={() => cancel.mutate(request.id)} className={lineClass}>반품 신청 취소</button>}
      </div>
    </div>
  );
}

/** 반품 신청에 적는 것. 안 맞은 곳을 고르면 입어 봤을 때의 결과도 함께 보낸다. */
export function useReturnForm(item: OrderItem, onDone: () => void) {
  const member = useShop((state) => state.member);
  const ask = useAskReturn();
  const [reason, setReason] = useState<ReturnReason | null>(null);
  const [misfit, setMisfit] = useState<string | null>(null);
  const [quantity, setQuantity] = useState("1");
  const garment = item.product.sizes.find(({ size }) => size === item.size);
  const lines = member && garment ? measureFit(member.body, garment, member.preference).lines : [];
  const tried = reason === "misfit" ? lines.find(({ label, text }) => label === misfit && text !== UNKNOWN_PART) : undefined;
  const send = () => reason && ask.mutate({ orderItemId: item.id, quantity: Number(quantity), reason, misfit: reason === "misfit" ? misfit : null, triedFit: tried?.text ?? null }, { onSuccess: onDone });
  return { ask, reason, setReason, misfit, setMisfit, quantity, setQuantity, lines, tried, send };
}

function AskSheet({ item, left, onClose }: { item: OrderItem; left: number; onClose: () => void }) {
  const { ask, reason, setReason, misfit, setMisfit, quantity, setQuantity, lines, tried, send } = useReturnForm(item, onClose);
  return (
    <Sheet title={`${item.name} 반품`} open onClose={onClose} action={<Button className="w-full" disabled={!reason || ask.isPending} onClick={send}>반품 신청</Button>}>
      <div className="grid gap-5">
        <Choices legend="왜 반품하세요?" value={reason} onChange={setReason} options={(Object.keys(reasons) as ReturnReason[]).map((value) => ({ value, label: reasons[value] }))} />
        {reason === "misfit" && lines.length > 0 && <Choices legend="어디가 안 맞았나요?" value={misfit} onChange={setMisfit} options={lines.map(({ label }) => ({ value: label, label }))} />}
        {tried && <p className="text-[15px] text-stone-700">입어 봤을 때 {topic(tried.label)} {say(tried.text, "quote")} 나온 결과를 판매자에게 함께 보내요.</p>}
        {left > 1 && <Choices legend="몇 벌을 반품하세요?" value={quantity} onChange={setQuantity} options={Array.from({ length: left }, (_, index) => ({ value: String(index + 1), label: `${index + 1}벌` }))} />}
        <p className="text-stone-600">다른 사이즈나 색은 반품을 신청하고 다시 주문해 주세요.</p>
        {ask.error && <p role="alert" className="font-bold text-alert">{ask.error.message}</p>}
      </div>
    </Sheet>
  );
}

/** 산 옷 한 줄의 반품. 신청한 것이 있으면 어떻게 되어 가는지 보여 준다. */
export function ItemReturn({ item, returns }: { item: OrderItem; returns: ReturnType<typeof useReturns> }) {
  const [isOpen, setIsOpen] = useState(false);
  if (item.hemCutCm > 0) return <p className="w-full text-stone-600">수선한 옷은 반품이 안 돼요.</p>;
  if (returns.error) return <p role="alert" className="w-full">반품 내역을 불러오지 못했어요. <button type="button" onClick={() => void returns.refetch()} className={`font-bold ${lineClass}`}>다시 불러오기</button></p>;
  if (!returns.data) return null;
  const mine = returns.data.filter((request) => request.item.id === item.id);
  const left = item.quantity - mine.reduce((sum, { quantity }) => sum + quantity, 0);
  return (
    <>
      {left > 0 && <Button tone="line" className="!min-h-11" onClick={() => setIsOpen(true)}>반품 신청</Button>}
      {mine.map((request) => <Request key={request.id} request={request} />)}
      {isOpen && <AskSheet item={item} left={left} onClose={() => setIsOpen(false)} />}
    </>
  );
}
