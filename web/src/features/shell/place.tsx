"use client";
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";

/* 상품을 보고 뒤로 왔을 때 보던 자리로 돌려놓는다. 방문 기록 한 칸마다 이름표를 붙이고 그 칸의 값을 기억한다. */
type Place = Record<string, unknown>;
const places = new Map<string, Place>();

export function usePlace(): Place {
  const [place] = useState(() => {
    const old = window.history.state?.place as string | undefined;
    const id = old ?? crypto.randomUUID();
    if (!old) window.history.replaceState({ ...window.history.state, place: id }, "");
    if (!places.has(id)) places.set(id, {});
    return places.get(id)!;
  });
  useLayoutEffect(() => {
    const top = Number(place.scroll ?? 0);
    if (top > 0) { window.scrollTo(0, top); requestAnimationFrame(() => window.scrollTo(0, top)); }
    const save = () => { place.scroll = window.scrollY; };
    window.addEventListener("scroll", save, { passive: true });
    return () => window.removeEventListener("scroll", save);
  }, [place]);
  return place;
}

/** 뒤로 왔을 때 되살아나는 useState */
export function useKept<T>(place: Place, key: string, first: T): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(key in place ? (place[key] as T) : first);
  return [value, (next) => { place[key] = next; setValue(next); }];
}

/** 화면에 가까워지면 부른다. */
export function useNear(onNear: () => void, isOn = true, again: unknown = null) {
  const spot = useRef<HTMLDivElement>(null);
  const latest = useRef(onNear);
  latest.current = onNear;
  useEffect(() => {
    if (!isOn || !spot.current) return;
    const watcher = new IntersectionObserver(([entry]) => entry.isIntersecting && latest.current(), { rootMargin: "240px" });
    watcher.observe(spot.current);
    return () => watcher.disconnect();
  }, [isOn, again]);
  return spot;
}

/** 아래쪽 구역. 가까이 내려왔을 때 그리고, 그 전에는 높이만 잡아 둔다. */
export function Later({ place, name, height, children }: { place: Place; name: string; height: number; children: ReactNode }) {
  const [shown, setShown] = useKept(place, `later:${name}`, false);
  const spot = useNear(() => setShown(true), !shown);
  if (shown) return <div className="enter">{children}</div>;
  return <div ref={spot} aria-hidden className="mt-16 grid content-start gap-5" style={{ height }}><span className="h-9 w-56 rounded-lg bg-stone-100" /><span className="rounded-2xl bg-stone-100" style={{ height: height - 60 }} /></div>;
}
