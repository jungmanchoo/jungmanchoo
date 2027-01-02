"use client";
import { useEffect } from "react";
import { create } from "zustand";

const useNotice = create<{ text: string; count: number }>()(() => ({ text: "", count: 0 }));

export const tell = (text: string) => useNotice.setState(({ count }) => ({ text, count: count + 1 }));

/** 임시: 아직 옮기지 않은 기능을 눌렀을 때 알린다. 기능을 옮기면 부르는 곳부터 지운다. */
export const tellUnready = (what: string) => tell(`${what} 준비 중이에요`);

export function Notice() {
  const { text, count } = useNotice();
  useEffect(() => {
    if (!text) return;
    const timer = window.setTimeout(() => useNotice.setState({ text: "" }), 2500);
    return () => window.clearTimeout(timer);
  }, [text, count]);
  return (
    <div role="status" className="pointer-events-none fixed inset-x-4 bottom-24 z-40 flex justify-center">
      {text && <p key={count} className="enter rounded-[10px] bg-ink px-5 py-3 font-bold text-white shadow-lg">{text}</p>}
    </div>
  );
}
