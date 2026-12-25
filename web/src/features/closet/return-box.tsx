"use client";
import { useState } from "react";
import { type SizeFit, UNKNOWN_PART } from "@/features/fit/fit-rules";
import { say, subject, topic } from "@/features/fit/fit-words";
import { useWork } from "@/features/seller/work-store";
import { type Choice, sameChoice, useShop } from "@/features/shell/shop-store";
import { Button } from "@/features/shell/ui";

const CHANGED_MIND = "마음이 바뀌었어요";

/** 산 옷의 반품 신청. 주문, 사이즈, 입어 본 핏은 이미 알고 있어서 이유만 묻는다. */
export function ReturnBox({ choice, fit }: { choice: Choice; fit: SizeFit }) {
  const { member, orders } = useShop();
  const { returns, askReturn, updateReturn, cancelReturn } = useWork();
  const [isOpen, setIsOpen] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const [answer, setAnswer] = useState("");
  const line = orders.filter((order) => !order.isSample && !order.canceled).flatMap((order) => order.lines).find((item) => sameChoice(item, choice));
  if (!line || !member || choice.hemCutCm > 0) return null;

  const request = returns.find((item) => item.line.id === line.id);
  if (request) {
    return (
      <div className="mt-5 rounded-lg border-2 border-stone-300 px-4 py-3">
        {request.status === "accepted" ? <b>판매자가 반품을 받기로 했어요.</b> : <>
          <b>{request.status === "question" ? "판매자가 물어봤어요" : "판매자가 반품 신청을 보고 있어요."}</b>
          {request.status === "question" && (
            <form onSubmit={(event) => { event.preventDefault(); if (answer.trim()) { updateReturn(request.id, { status: "asked", answer: answer.trim() }); setAnswer(""); } }}>
              <label htmlFor="return-answer">{request.question}<textarea id="return-answer" maxLength={200} value={answer} onChange={(event) => setAnswer(event.target.value)} className="field mt-2 !h-24 py-3" /></label>
              <div className="mt-2 flex justify-end"><Button type="submit" disabled={!answer.trim()}>답 보내기</Button></div>
            </form>
          )}
          <button type="button" className="block min-h-11 underline underline-offset-4" onClick={() => cancelReturn(request.id)}>반품 신청 취소하기</button>
        </>}
      </div>
    );
  }
  if (!isOpen) return <button type="button" onClick={() => setIsOpen(true)} className="mt-3 min-h-11 font-bold underline underline-offset-4">반품 신청하기</button>;

  const misfit = fit.lines.find(({ label }) => label === reason);
  return (
    <fieldset className="mt-5 rounded-lg border-2 border-ink px-4 pb-4">
      <legend className="px-1 text-lg font-black">왜 반품하세요?</legend>
      {[...fit.lines.map(({ label }) => ({ value: label, text: `${subject(label)} 안 맞아요` })), { value: CHANGED_MIND, text: CHANGED_MIND }].map(({ value, text }) => (
        <label key={value} className="flex min-h-11 items-center gap-3"><input type="radio" name="return-reason" checked={reason === value} onChange={() => setReason(value)} className="size-5 accent-ink" />{text}</label>
      ))}
      {misfit && misfit.text !== UNKNOWN_PART && <p className="mt-1 text-[15px] text-stone-700">입어 봤을 때 {topic(misfit.label)} {say(misfit.text, "quote")} 나온 결과를 판매자에게 함께 보내요.</p>}
      <div className="mt-3 flex justify-end gap-2">
        <Button tone="line" onClick={() => setIsOpen(false)}>그만두기</Button>
        <Button disabled={!reason} onClick={() => {
          const { id, productId, size, colorName, quantity } = line;
          askReturn({ id: crypto.randomUUID(), line: { id, productId, size, colorName, quantity }, buyerName: member.name, misfit: misfit?.label ?? null, triedFit: misfit?.text ?? null, status: "asked", question: "", answer: "" });
          setIsOpen(false);
        }}>신청하기</Button>
      </div>
    </fieldset>
  );
}
