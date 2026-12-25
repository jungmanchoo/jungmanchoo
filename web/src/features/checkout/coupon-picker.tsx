"use client";
import { Check, ChevronDown } from "lucide-react";
import { useState } from "react";
import type { Coupon } from "@/api/contract";
import { CouponCard } from "./coupon-card";

/** 주문에 쓸 쿠폰을 펼쳐서 고른다. 고르면 접히고 고른 쿠폰이 그대로 보인다. */
export function CouponPicker({ coupons, value, onChange }: { coupons: Coupon[]; value: string | null; onChange: (id: string | null) => void }) {
  const [open, setOpen] = useState(false);
  const chosen = coupons.find(({ id }) => id === value);
  const usableCount = coupons.filter(({ usable }) => usable).length;
  const choose = (id: string | null) => { onChange(id); setOpen(false); };

  return (
    <section aria-labelledby="coupon-title">
      <h2 id="coupon-title" className="mb-2 font-bold">쿠폰</h2>
      <div className={`rounded-2xl border-2 bg-white ${open ? "border-ink" : "border-stone-400"}`}>
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="press flex min-h-16 w-full items-center justify-between gap-3 px-5 text-left text-lg">
          <span>{chosen ? <b>쿠폰 1장 사용</b> : <><b>쿠폰 선택</b><span className="ml-3 text-base text-stone-600">사용 가능 {usableCount}장</span></>}</span>
          <ChevronDown size={24} className={open ? "rotate-180" : ""} />
        </button>
        {!open && chosen && <div className="pop max-w-md px-4 pb-4"><CouponCard {...chosen} /></div>}
        {open && (
          <ul aria-label="쿠폰 목록" className="enter grid gap-3 border-t border-stone-300 p-4 sm:grid-cols-2">
            {coupons.map((coupon) => (
              <li key={coupon.id}>
                <button type="button" disabled={!coupon.usable} aria-pressed={coupon.id === value} aria-label={coupon.name} onClick={() => choose(coupon.id)} className="press w-full">
                  <CouponCard {...coupon} dim={!coupon.usable}>{coupon.id === value && <span className="grid size-8 shrink-0 place-items-center rounded-full bg-ink text-white"><Check size={20} /></span>}</CouponCard>
                </button>
              </li>
            ))}
            {chosen && <li className="sm:col-span-2"><button type="button" onClick={() => choose(null)} className="press min-h-12 px-2 font-bold underline underline-offset-4">쿠폰 사용 안 함</button></li>}
          </ul>
        )}
      </div>
    </section>
  );
}
