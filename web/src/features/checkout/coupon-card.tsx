import { Scissors, ShoppingBag, Snowflake, Store, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { won } from "@/features/catalog/sample-products";

const pictures: Record<string, LucideIcon> = { welcome: ShoppingBag, winter: Snowflake, hem: Scissors, seller: Store };

/** 쿠폰 한 장. 이름의 마지막 낱말(5,000원, 무료)을 크게 보여 준다. */
export function CouponCard({ id, name, over, brand, dim = false, children }: { id: string; name: string; over: number; brand?: string | null; dim?: boolean; children?: ReactNode }) {
  const Picture = pictures[id] ?? ShoppingBag;
  const cut = name.lastIndexOf(" ");
  return (
    <span className={`flex w-full overflow-hidden rounded-2xl border-2 text-left ${dim ? "border-stone-300 bg-stone-100 text-stone-500" : "border-ink bg-sunlight"}`}>
      <span className={`relative grid w-24 shrink-0 place-items-center border-r-2 border-dashed py-5 ${dim ? "border-stone-300 bg-stone-200" : "border-ink bg-sun"}`}>
        <Picture size={38} strokeWidth={1.8} aria-hidden />
        {["-top-3", "-bottom-3"].map((side) => <span key={side} aria-hidden className={`absolute -right-[13px] ${side} size-6 rounded-full border-2 bg-white ${dim ? "border-stone-300" : "border-ink"}`} />)}
      </span>
      <span className="flex min-w-0 flex-1 items-center justify-between gap-3 py-4 pl-6 pr-4">
        <span className="min-w-0"><span className="block font-bold">{name.slice(0, cut)}</span><b className="block text-2xl font-black leading-tight">{name.slice(cut + 1)}</b><span className="mt-1 block text-sm">{over > 0 ? `${brand ? `${brand} 옷 ` : ""}${won(over)} 이상 살 때` : "밑단 수선할 때"}</span></span>
        {children}
      </span>
    </span>
  );
}
