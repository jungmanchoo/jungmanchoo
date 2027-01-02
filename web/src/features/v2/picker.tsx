"use client";
import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";

type Option = { value: string; label: string; note?: string; disabled?: boolean };
/** 눌러서 펼치고 하나를 고르는 칸. 웹에서는 다른 것 위에 뜨고(up이면 위쪽), 휴대폰에서는 아래를 밀어낸다. */
export function Picker({ label, value, options, up = false, onPick }: { label: string; value: string; options: Option[]; up?: boolean; onPick: (value: string) => void }) {
  const [isOpen, setIsOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const close = () => { setIsOpen(false); button.current?.focus(); };
  useEffect(() => {
    if (!isOpen) return;
    const onDown = (event: PointerEvent) => { if (!box.current?.contains(event.target as Node)) setIsOpen(false); };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [isOpen]);
  return (
    <div ref={box} className="relative" onKeyDown={(event) => { if (event.key === "Escape" && isOpen) { event.preventDefault(); close(); } }}>
      <button ref={button} type="button" aria-expanded={isOpen} aria-label={`${label}, ${options.find((option) => option.value === value)?.label}`} onClick={() => setIsOpen(!isOpen)} className={`flex h-13 w-full items-center justify-between rounded-[14px] border bg-white px-4 text-left ${isOpen ? "border-ink" : "border-[#8b847c]"}`}>
        <span className="truncate">{options.find((option) => option.value === value)?.label}</span><ChevronDown size={20} className={`shrink-0 ${isOpen ? "rotate-180" : ""}`} />
      </button>
      {isOpen && <div role="group" aria-label={label} className={`enter z-10 mt-1.5 rounded-[14px] bg-white p-1.75 shadow-[0_0_0_1px_#17130f14,0_12px_30px_#00000026] lg:absolute lg:inset-x-0 ${up ? "lg:bottom-full lg:mb-1.5" : "lg:top-full"}`}>
        {options.map((option) => <button key={option.value} type="button" aria-pressed={option.value === value} disabled={option.disabled} onClick={() => { onPick(option.value); close(); }} className="flex min-h-12 w-full items-center justify-between gap-3 rounded-[10px] px-3 text-left hover:bg-ink/4 disabled:cursor-default disabled:text-[#8b847c] aria-pressed:bg-[#f2f2f2] aria-pressed:font-bold"><span>{option.label}</span>{option.note && <span className="shrink-0 text-[#5c5650]">{option.note}</span>}</button>)}
      </div>}
    </div>
  );
}
