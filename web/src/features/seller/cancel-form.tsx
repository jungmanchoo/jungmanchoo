"use client";
import { useId, useState } from "react";
import { Button } from "@/features/shell/ui";

/** 보내지 못하는 주문을 판매자가 까닭을 적어 취소한다. 연습 모드와 서버의 주문이 같이 쓴다. */
export function CancelForm({ isPending = false, error, onClose, onCancel }: { isPending?: boolean; error?: Error | null; /** 그만두면 지난 오류를 지운다. */ onClose?: () => void; onCancel: (reason: string) => void }) {
  const [reason, setReason] = useState<string | null>(null);
  const id = useId();
  if (reason === null) return <button type="button" onClick={() => setReason("")} className="min-h-11 font-bold underline underline-offset-4">보낼 수 없어요</button>;
  return (
    <form className="mt-4 w-full border-t border-stone-200 pt-4" onSubmit={(event) => { event.preventDefault(); if (reason.trim() && !isPending) onCancel(reason.trim()); }}>
      <label htmlFor={id} className="font-bold">취소하는 이유<textarea id={id} autoFocus maxLength={200} value={reason} onChange={(event) => setReason(event.target.value)} className="field mt-1 !h-24 py-3" /></label>
      <p className="mt-2">손님에게 그대로 보여요. 취소하면 되돌릴 수 없어요. 재고는 적어 둔 수 그대로 두니, 옷이 없으면 판매자 홈에서 재고도 고쳐 주세요.</p>
      {error && <p role="alert" className="error">{error.message}</p>}
      <div className="mt-3 flex justify-end gap-2"><Button tone="line" disabled={isPending} onClick={() => { setReason(null); onClose?.(); }}>그만두기</Button><Button type="submit" disabled={!reason.trim() || isPending}>주문 취소하기</Button></div>
    </form>
  );
}
