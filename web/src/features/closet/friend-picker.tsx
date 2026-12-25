"use client";
import { Check, ChevronDown, UserPlus } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import type { Friend } from "@/features/shell/life-store";

/** 받침이 있으면 "과", 없으면 "와" */
const withName = (name: string) => `${name}${(name.charCodeAt(name.length - 1) - 0xac00) % 28 > 0 ? "과" : "와"} 함께`;
const rowClass = "flex min-h-12 w-full items-center gap-3 px-4 text-left hover:bg-stone-100";

/** 옷장에서 옆에 세울 친구를 고른다. 내게 몸을 보여 주기로 한 친구만 나온다. */
export function FriendPicker({ friends, chosen, onChoose }: { friends: Friend[]; chosen?: Friend; onChoose: (id: string | null) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (event: Event) => { if (!box.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);
  const choose = (id: string | null) => { onChoose(id); setOpen(false); };

  return (
    <div ref={box} className="relative" onKeyDown={(event) => { if (event.key === "Escape") setOpen(false); }}>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="press flex min-h-13 items-center gap-2 whitespace-nowrap rounded-xl border-2 border-ink bg-white px-4 font-bold">
        {chosen ? withName(chosen.member.name) : "친구와 함께 입기"}<ChevronDown size={20} className={open ? "rotate-180" : ""} />
      </button>
      {open && (
        <ul aria-label="함께 입을 친구" className="enter absolute right-0 top-full z-10 mt-2 w-60 overflow-hidden rounded-xl border-2 border-ink bg-white py-1 shadow-lg sm:left-0 sm:right-auto">
          {friends.filter(({ shares }) => shares).map(({ id, member, relation }) => (
            <li key={id}><button type="button" aria-pressed={chosen?.id === id} onClick={() => choose(id)} className={`${rowClass} aria-pressed:bg-sunlight`}>
              <b>{member.name}</b><span className="flex-1 text-stone-600">{relation}</span>{chosen?.id === id && <Check size={20} />}
            </button></li>
          ))}
          {chosen && <li className="border-t border-stone-200"><button type="button" onClick={() => choose(null)} className={rowClass}>나만 보기</button></li>}
          <li className="border-t border-stone-200"><Link href="/me/friends" className={rowClass}><UserPlus size={20} />친구 초대하기</Link></li>
        </ul>
      )}
    </div>
  );
}
