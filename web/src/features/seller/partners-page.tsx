"use client";
import { daysText, repairShops } from "@/features/checkout/order-rules";
import { useLife } from "@/features/shell/life-store";
import { Page, Part, Stars, Tag } from "@/features/shell/parts";
import { Toggle } from "@/features/shell/ui";
import { SellerGate } from "./seller-gate";

const carriers = [["빠른길 택배", "하루", "3,000원"], ["모아 배송", "이틀", "2,400원"], ["새벽문앞", "다음 날 아침", "4,200원"]];

function Partners() {
  const { marks, mark } = useLife();
  const carrier = marks["partner:ship"] || carriers[0][0];
  return (
    <Page title="협력업체">
      <Part title="배송"><div role="radiogroup" aria-label="배송 업체" className="grid gap-3 sm:grid-cols-3">{carriers.map(([name, days, price]) => <button key={name} type="button" role="radio" aria-checked={carrier === name} onClick={() => mark("partner:ship", name)} className="press rounded-2xl border-2 border-stone-300 p-5 text-left aria-checked:border-ink aria-checked:bg-sunlight"><b className="block text-xl">{name}</b>{days} 걸림<b className="mt-3 block text-lg">한 건에 {price}</b></button>)}</div></Part>
      <Part title="수선"><ul className="border-t-2 border-ink">{repairShops.map((shop) => { const key = `partner:repair:${shop.id}`; const on = (marks[key] ?? "yes") === "yes"; return <li key={shop.id} className="flex flex-wrap items-center gap-4 border-b border-stone-200 py-3"><b className="w-24 text-lg">{shop.name}</b><Stars value={shop.stars} /><span className="flex-1">{daysText(shop.days)} 걸림</span><Toggle label={on ? "맡기고 있어요" : "맡기지 않아요"} checked={on} onChange={(next) => mark(key, next ? "yes" : "no")} /></li>; })}</ul></Part>
      <Part title="포장과 창고"><div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-stone-300 p-5"><span className="text-lg"><b>한칸 창고</b> 보관과 포장까지 맡아요</span>{marks["partner:store"] ? <Tag tone="dark">상담을 신청했어요</Tag> : <button type="button" onClick={() => mark("partner:store", "yes")} className="press min-h-11 rounded-xl border-2 border-ink px-4 font-bold">상담 신청하기</button>}</div></Part>
    </Page>
  );
}
export const PartnersPage = () => <SellerGate><Partners /></SellerGate>;
