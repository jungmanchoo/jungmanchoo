"use client";
import { useMyName } from "@/features/shell/shop-store";
import { PickRow } from "./chat-product";
import { Clerk } from "./clerk";
import { answerTo, type Turn } from "./sample-chat";

/** 손님의 말 한 번과 껄룩이의 답. before는 바로 앞의 말이다. 실제 상품을 보며 물었으면 그 이름을 한 번만 적는다. */
export function TurnPart({ turn, before, openId, onOpen }: { turn: Turn; before?: Turn; openId?: string; onOpen: (id: string) => void }) {
  const answer = answerTo(turn, useMyName() !== null);
  return (
    <>
      {turn.product && turn.product.id !== before?.product?.id && <p className="mb-1.5 text-right text-[15px] text-[#5c5650]">{turn.product.name}</p>}
      <p className="ml-auto w-fit max-w-[78%] rounded-[19px_19px_6px_19px] bg-ink px-[17px] py-[11px] text-white lg:text-[17px]">{turn.text}</p>
      <div className="my-4.5 flex items-end gap-2.5"><Clerk className="size-10" /><p className="rounded-[19px_19px_19px_6px] bg-[#f2f2f2] px-4 py-3 leading-[1.45] lg:text-[17px]"><span className="sr-only">껄룩이: </span>{answer.text}</p></div>
      {answer.picks && <PickRow picks={answer.picks} openId={openId} onOpen={onOpen} className="w-[168px] lg:w-[172px]" />}
    </>
  );
}
