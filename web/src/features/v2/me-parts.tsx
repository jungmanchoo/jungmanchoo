import type { ReactNode } from "react";
import { quiet } from "./order-parts";

/* 마이페이지의 탭들이 함께 쓰는 모양 */
const line = "press inline-flex h-11 items-center justify-center rounded-xl border bg-white px-4 font-bold hover:bg-ink/6";
export const smallLine = `${line} border-[#8b847c] hover:border-ink aria-expanded:border-ink aria-expanded:bg-ink/6`;
export const redLine = `${line} border-[#c4183c] text-[#c4183c]`;
export const textButton = `press inline-flex min-h-11 items-center underline underline-offset-4 ${quiet}`;
export const row = "border-b border-ink/12";
export const Panel = ({ label, className = "", children }: { label: string; className?: string; children: ReactNode }) => <section aria-label={label} className={`enter rounded-2xl bg-[#f6f5f3] p-4 lg:p-5 ${className}`}>{children}</section>;
export const Basic = () => <span className="ml-2 rounded-md bg-[#ebe9e5] px-2 py-0.5 text-[13px] font-medium leading-5">기본</span>;

/** 여럿 가운데 하나를 고르는 알약 모양 단추 */
export function Pills<Value extends string>({ legend, options, value, onPick }: { legend: string; options: Partial<Record<Value, string>>; value: Value | null; onPick: (value: Value) => void }) {
  return (
    <fieldset className="mb-4">
      <legend className="mb-2 font-bold">{legend}</legend>
      <div className="flex flex-wrap gap-1.5">{(Object.keys(options) as Value[]).map((key) => <button key={key} type="button" aria-pressed={key === value} onClick={() => onPick(key)} className="press h-11 rounded-full border border-[#8b847c] bg-white px-4 font-medium hover:border-ink aria-pressed:border-ink aria-pressed:bg-sun aria-pressed:font-bold">{options[key]}</button>)}</div>
    </fieldset>
  );
}
