"use client";
import { type RefObject, useEffect, useRef } from "react";
import { useAutoMove } from "@/features/shell/auto-move";

/** 홈의 배너와 베스트 랭킹이 저절로 다음으로 넘어가는 간격(ms). 빠르거나 느리면 이 값만 바꾼다. */
const NEXT_MS = 4000;

/**
 * 몇 초마다 onNext를 부른다. 저절로 움직여도 될 때만 넘긴다(useAutoMove).
 * index가 바뀌면 시간을 처음부터 다시 재서, 손님이 직접 넘긴 것이 바로 넘어가지 않는다.
 */
export function useAutoNext(box: RefObject<HTMLElement | null>, index: number, onNext: () => void, everyMs = NEXT_MS): boolean {
  const runs = useAutoMove(box);
  const latest = useRef(onNext);
  latest.current = onNext;
  useEffect(() => {
    if (!runs) return;
    const timer = window.setInterval(() => latest.current(), everyMs);
    return () => window.clearInterval(timer);
  }, [runs, index, everyMs]);
  return runs;
}
