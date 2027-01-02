"use client";
import { useRouter } from "next/navigation";
import { type MouseEvent, useRef, useState } from "react";
import { AccountFrame } from "./account-parts";
import { stylePairs } from "./sample-account";

/** 사진을 빠르게 두 번 누르면 아직 못 본 다음 사진까지 골라져서, 고른 뒤 이만큼은 누름을 받지 않는다. */
const PICK_GAP_MS = 400;

/** 새 디자인의 스타일 테스트. 모양만 있다. 명세는 docs/specs/web-v2.md의 "가입한 뒤" */
export function StyleTestPage() {
  const router = useRouter();
  const [nth, setNth] = useState(0);
  const now = `${nth + 1} / ${stylePairs.length}`;
  const pickedAt = useRef(-PICK_GAP_MS);
  /** 임시: 무엇을 골랐는지 기억하지 않는다. */
  const pick = ({ timeStamp }: MouseEvent) => {
    if (timeStamp - pickedAt.current < PICK_GAP_MS) return;
    pickedAt.current = timeStamp;
    if (nth + 1 < stylePairs.length) setNth(nth + 1); else router.replace("/v2/join/result");
  };
  return (
    <AccountFrame title="스타일 테스트" sub="더 입고 싶은 쪽을 골라주세요" note="사진과 결과는 예시예요. 고른 것은 저장되지 않아요." backTo="/v2/join/body" width="max-w-190" onSkip={() => router.push("/v2")}>
      <div className="flex items-center gap-4">
        <div aria-hidden className="grid flex-1 grid-cols-8 gap-1.25">{stylePairs.map((_, index) => <span key={index} className={`h-1.5 rounded-full ${index <= nth ? "bg-ink" : "bg-[#d8d3cd]"}`} />)}</div>
        <span role="status" className="font-bold tabular-nums">{now}</span>
      </div>
      <div key={nth} className="enter mt-5 grid gap-2.5 lg:grid-cols-2 lg:gap-4">
        {stylePairs[nth].map(({ name, photo, back }) => (
          <button key={name} type="button" onClick={pick} aria-label={`${name} 고르기`} className="press-card relative overflow-hidden rounded-2xl bg-white shadow-[0_6px_18px_#0000001f] outline-1 -outline-offset-1 outline-ink/12 hover:shadow-[0_10px_26px_#00000033]">
            <img src={photo} alt="" style={{ background: back }} className={`h-62.5 w-full lg:h-100 ${back ? "object-contain object-bottom pt-4" : "object-cover object-top"}`} />
            <span className="flex items-center text-lg font-bold max-lg:absolute max-lg:inset-x-0 max-lg:bottom-0 max-lg:bg-linear-to-t max-lg:from-black/65 max-lg:px-4.5 max-lg:pb-3.5 max-lg:pt-12 max-lg:text-white lg:h-15 lg:justify-center">{name}</span>
          </button>
        ))}
      </div>
      <div className="mt-4 flex h-11 justify-center">{nth > 0 && <button type="button" onClick={() => setNth(nth - 1)} className="min-h-11 underline underline-offset-4">이전 사진 다시 고르기</button>}</div>
    </AccountFrame>
  );
}
