"use client";
import { X } from "lucide-react";
import Link from "next/link";
import { type ButtonHTMLAttributes, type ReactNode, useEffect, useId, useRef } from "react";

const buttonStyles = {
  dark: "bg-ink text-white hover:bg-black",
  line: "border-2 border-ink bg-white hover:bg-stone-100",
  yellow: "border-2 border-ink bg-sun hover:bg-[#ffcb2e]",
  /** 3D 피팅룸으로 가는 단추에만 쓴다. */
  blue: "bg-blue-600 text-white hover:bg-blue-700",
};
const buttonBase =
  "press inline-flex min-h-13 items-center justify-center gap-2 rounded-xl px-5 font-bold disabled:cursor-not-allowed disabled:border-stone-300 disabled:bg-stone-200 disabled:text-stone-500";

export function Button({ tone = "dark", className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: keyof typeof buttonStyles }) {
  return <button type="button" className={`${buttonBase} ${buttonStyles[tone]} ${className}`} {...props} />;
}

export function ButtonLink({ href, tone = "dark", className = "", onClick, children }: { href: string; tone?: keyof typeof buttonStyles; className?: string; onClick?: () => void; children: ReactNode }) {
  return <Link href={href} onClick={onClick} className={`${buttonBase} ${buttonStyles[tone]} ${className}`}>{children}</Link>;
}

/** 여러 개 중 하나를 고르는 단추 묶음 */
export function Choices<T extends string>({ legend, hideLegend, options, value, onChange, disabled = [] }: {
  legend: string;
  hideLegend?: boolean;
  options: { value: T; label: string }[];
  value: T | null;
  onChange: (value: T) => void;
  disabled?: T[];
}) {
  return (
    <fieldset>
      <legend className={hideLegend ? "sr-only" : "mb-2 font-bold"}>{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={value === option.value}
            disabled={disabled.includes(option.value)}
            onClick={() => onChange(option.value)}
            className="min-h-11 min-w-12 rounded-xl border-2 border-stone-300 bg-white px-4 font-medium hover:border-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:font-bold aria-pressed:text-white"
          >
            {option.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="group inline-flex min-h-11 items-center gap-3 font-medium">
      <span className="relative h-7 w-12 rounded-full bg-stone-300 transition-colors group-aria-checked:bg-ink">
        <span className="absolute left-1 top-1 size-5 rounded-full bg-white transition-transform duration-300 ease-[var(--ease-spring)] group-aria-checked:translate-x-5" />
      </span>
      {label}
    </button>
  );
}

export function Empty({ title, picture, children }: { title: string; picture?: ReactNode; children: ReactNode }) {
  return (
    <div className="rounded-2xl border-2 border-dashed border-stone-300 px-6 py-14 text-center">
      {picture && <div className="mb-5 flex justify-center">{picture}</div>}
      <p className="text-xl font-bold">{title}</p>
      <div className="mt-5 flex justify-center">{children}</div>
    </div>
  );
}

/** 화면 아래에서 올라오는 판. 바깥을 누르거나 Esc를 누르면 닫힌다. locked이면 닫히지 않는다. */
export function Sheet({ title, open, onClose, locked = false, action, children }: { title: string; open: boolean; onClose: () => void; locked?: boolean; action: ReactNode; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    if (open) dialog.current?.showModal();
    else dialog.current?.close();
  }, [open]);
  // Esc를 거듭 누르면 브라우저가 onCancel을 건너뛰고 닫으므로, 그때는 다시 연다.
  return (
    <dialog ref={dialog} aria-labelledby={titleId} onCancel={(event) => { if (locked) event.preventDefault(); }} onClose={() => { if (locked) dialog.current?.showModal(); else onClose(); }} onClick={(event) => { if (!locked && event.target === event.currentTarget) onClose(); }} className="sheet">
      <div className="flex max-h-[85dvh] flex-col">
        <div className="flex items-center justify-between px-5 pt-4"><h2 id={titleId} className="text-xl font-black">{title}</h2><button type="button" aria-label="닫기" disabled={locked} onClick={onClose} className="-mr-2 grid size-11 place-items-center rounded-full hover:bg-stone-100 disabled:opacity-40"><X size={22} /></button></div>
        <div className="overflow-y-auto px-5 py-3">{children}</div>
        <div className="px-5 pb-[calc(16px+env(safe-area-inset-bottom))] pt-3">{action}</div>
      </div>
    </dialog>
  );
}
