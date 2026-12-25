"use client";
import { useEffect, useSyncExternalStore } from "react";

/* 손님이 다른 창이나 다른 탭을 쓰는 동안에는 저절로 움직이는 것을 멈춰 컴퓨터를 덜 쓴다.
   주문이나 껄룩이의 답처럼 손님이 시킨 일은 멈추지 않는다. */

/** 창이 다른 모니터에 보이고 있어도, 손님이 다른 창을 쓰고 있으면 참이다. */
const isAway = () => document.hidden || !document.hasFocus();

function watch(onChange: () => void) {
  window.addEventListener("focus", onChange);
  window.addEventListener("blur", onChange);
  document.addEventListener("visibilitychange", onChange);
  return () => {
    window.removeEventListener("focus", onChange);
    window.removeEventListener("blur", onChange);
    document.removeEventListener("visibilitychange", onChange);
  };
}

export const useAway = () => useSyncExternalStore(watch, isAway, () => false);

/** 끝없이 도는 CSS 움직임을 멈추도록 html에 표시한다. 멈출 것은 globals.css의 data-away에 적는다. */
export function AwayMark() {
  const away = useAway();
  useEffect(() => { document.documentElement.toggleAttribute("data-away", away); }, [away]);
  return null;
}
