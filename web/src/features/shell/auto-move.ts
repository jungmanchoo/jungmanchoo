"use client";
import { type RefObject, useEffect, useState } from "react";
import { useAway } from "./away";

/**
 * 손님이 마우스를 올렸거나, 손가락을 대고 있거나, 키보드로 고르는 중이면 저절로 움직이지 않는다.
 * 화면 밖에 있거나 다른 창을 쓸 때, 움직임을 줄이도록 설정한 손님에게도 움직이지 않는다.
 */
export function useAutoMove(box: RefObject<HTMLElement | null>): boolean {
  const away = useAway();
  const [calm, setCalm] = useState(true);
  const [seen, setSeen] = useState(false);
  const [busy, setBusy] = useState({ mouse: false, touch: false, keyboard: false });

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

  return seen && !calm && !away && !busy.mouse && !busy.touch && !busy.keyboard;
}
