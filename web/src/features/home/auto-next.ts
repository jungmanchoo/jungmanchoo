"use client";
import { type RefObject, useEffect, useRef, useState } from "react";
import { useAway } from "@/features/shell/away";

/** 홈의 배너와 베스트 랭킹이 저절로 다음으로 넘어가는 간격(ms). 빠르거나 느리면 이 값만 바꾼다. */
const NEXT_MS = 4000;

/**
 * 몇 초마다 onNext를 부른다. 손님이 마우스를 올렸거나, 손가락을 대고 있거나, 키보드로 고르는 중이면 넘기지 않는다.
 * 화면 밖에 있거나 다른 창을 쓸 때, 움직임을 줄이도록 설정한 손님에게도 넘기지 않는다.
 * index가 바뀌면 시간을 처음부터 다시 재서, 손님이 직접 넘긴 것이 바로 넘어가지 않는다.
 */
export function useAutoNext(box: RefObject<HTMLElement | null>, index: number, onNext: () => void, everyMs = NEXT_MS): boolean {
  const away = useAway();
  const [calm, setCalm] = useState(true);
  const [seen, setSeen] = useState(false);
  const [busy, setBusy] = useState({ mouse: false, touch: false, keyboard: false });
  const latest = useRef(onNext);
  latest.current = onNext;

  useEffect(() => {
    const setting = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setCalm(setting.matches);
    update();
    setting.addEventListener("change", update);
    return () => setting.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const stop = new AbortController();
    const on = <Name extends keyof HTMLElementEventMap>(name: Name, listen: (event: HTMLElementEventMap[Name]) => void) => element.addEventListener(name, listen, { passive: true, signal: stop.signal });
    const mark = (part: Partial<typeof busy>) => setBusy((now) => ({ ...now, ...part }));
    on("pointerenter", (event) => { if (event.pointerType === "mouse") mark({ mouse: true }); });
    on("pointerleave", () => mark({ mouse: false }));
    on("touchstart", () => mark({ touch: true }));
    on("touchend", () => mark({ touch: false }));
    on("touchcancel", () => mark({ touch: false }));
    // 마우스로 누른 단추에도 커서가 남으므로, 키보드로 온 것만 센다.
    on("focusin", (event) => mark({ keyboard: (event.target as Element).matches(":focus-visible") }));
    on("focusout", () => mark({ keyboard: false }));
    const watcher = new IntersectionObserver(([entry]) => setSeen(entry.isIntersecting), { threshold: 0.5 });
    watcher.observe(element);
    return () => { stop.abort(); watcher.disconnect(); };
  }, [box]);

  const runs = seen && !calm && !away && !busy.mouse && !busy.touch && !busy.keyboard;
  useEffect(() => {
    if (!runs) return;
    const timer = window.setInterval(() => latest.current(), everyMs);
    return () => window.clearInterval(timer);
  }, [runs, index, everyMs]);
  return runs;
}
