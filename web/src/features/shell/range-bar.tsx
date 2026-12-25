"use client";
import { useEffect, useRef, useState } from "react";

/** 양쪽 손잡이를 끌어 범위를 고르는 막대. 끝까지 밀면 그쪽 제한이 없다. */
export function RangeBar({ legend, max, step, value, marks, format, onChange }: {
  legend: string; max: number; step: number; value: [number, number]; marks: number[]; format: (value: number) => string; onChange: (value: [number, number]) => void;
}) {
  const [low, high] = value;
  const [shown, setShown] = useState<[number, number]>(value);
  const waiting = useRef(0);
  useEffect(() => setShown([low, high]), [low, high]);
  useEffect(() => () => window.clearTimeout(waiting.current), []);
  const move = (next: [number, number]) => {
    setShown(next);
    // 끄는 동안에는 숫자만 바꾸고, 손을 멈추면 목록을 다시 찾는다.
    window.clearTimeout(waiting.current);
    waiting.current = window.setTimeout(() => onChange(next), 250);
  };
  const percent = (point: number) => (point / max) * 100;
  const [from, to] = shown;
  const text = from === 0 && to === max ? "전체" : to === max ? `${format(from)} 이상` : from === 0 ? `${format(to)} 이하` : `${format(from)} ~ ${format(to)}`;
  return (
    <fieldset className="w-full min-w-0 lg:w-96">
      <legend className="sr-only">{legend}</legend>
      <p className="mb-1 flex items-baseline justify-between"><b>{legend}</b><output className="text-lg font-bold tabular-nums">{text}</output></p>
      <div className="range-bar relative h-11">
        <span className="absolute inset-x-3.5 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-stone-300"><span className="absolute inset-y-0 rounded-full bg-ink" style={{ left: `${percent(from)}%`, right: `${100 - percent(to)}%` }} /></span>
        <input type="range" aria-label={`${legend} 가장 낮게`} aria-valuetext={format(from)} min={0} max={max} step={step} value={from} style={{ zIndex: from > max / 2 ? 2 : 1 }} onChange={(event) => move([Math.min(Number(event.target.value), to - step), to])} />
        <input type="range" aria-label={`${legend} 가장 높게`} aria-valuetext={to === max ? "제한 없음" : format(to)} min={0} max={max} step={step} value={to} style={{ zIndex: 1 }} onChange={(event) => move([from, Math.max(Number(event.target.value), from + step)])} />
      </div>
      <p aria-hidden className="relative mx-3.5 h-6 text-sm text-stone-600">{marks.map((mark) => <span key={mark} className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${percent(mark)}%` }}>{mark === 0 ? "0" : format(mark)}</span>)}</p>
    </fieldset>
  );
}
