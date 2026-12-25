"use client";
import { useState } from "react";
import type { Product } from "@/features/catalog/catalog-types";
import { ProductPicture } from "@/features/catalog/product-card";
import { salePrice, sampleProducts, won } from "@/features/catalog/sample-products";
import { fakeNumber } from "@/features/shell/life-store";
import { Bar, Page, Part, Tag } from "@/features/shell/parts";
import { slotOf } from "@/features/shell/shop-store";
import { ButtonLink, Empty } from "@/features/shell/ui";
import { SellerGate } from "./seller-gate";
import { useWork } from "./work-store";

/** 이 수보다 적게 입어 봤으면 만들 벌 수를 말하지 않는다. */
const ENOUGH = 30;

/* 지어낸 임시 값이다. 서버가 붙으면 실제로 입어 본 기록을 센 값으로 바꾼다. 손님의 몸 치수는 받지 않고, 팔릴 것이라고 말하지 않는다. */
function recordOf({ id }: Product) {
  const tried = id === "own-0" ? 40 : id === "own-3" ? 12 : fakeNumber(`${id}tried`, 32, 76);
  const small = id === "own-0" ? 5 : Math.round(tried * (fakeNumber(id, 12, 34) / 100));
  const medium = id === "own-0" ? 18 : Math.round(tried * 0.43);
  const bought = Math.round(tried * (fakeNumber(`${id}buy`, 14, 32) / 100));
  const notBought = tried - bought;
  const long = Math.round(notBought * 0.5);
  const waist = Math.round(notBought * 0.2);
  return {
    tried, funnel: [["봤어요", tried * 6], ["입어 봤어요", tried], ["담았어요", Math.round(tried * 0.48)], ["샀어요", bought]] as [string, number][],
    sizes: [["S", small], ["M", medium], ["L", tried - small - medium]] as [string, number][],
    reasons: [["길이가 길었어요", long], ["허리가 안 맞았어요", waist], ["다른 옷을 골랐어요", notBought - long - waist]] as [string, number][],
  };
}
const Rows = ({ rows, unit, tone }: { rows: [string, number][]; unit: string; tone?: string }) => {
  const most = Math.max(...rows.map(([, count]) => count), 1);
  return <dl className="grid gap-3">{rows.map(([label, count]) => <div key={label} className="flex items-center gap-4"><dt className="w-36 shrink-0">{label}</dt><dd className="flex flex-1 items-center gap-3"><Bar percent={(count / most) * 100} tone={tone} /><b className="w-14 text-right tabular-nums">{count}{unit}</b></dd></div>)}</dl>;
};

function Insights() {
  const { shop, listings } = useWork();
  const mine = listings.filter((listing) => listing.shopName === shop?.name && listing.status === "selling");
  const [id, setId] = useState(mine[0]?.id);
  const product = (mine.find((listing) => listing.id === id) ?? mine[0])?.product;
  if (!product) return <Page title="입어 본 기록"><Empty title="파는 옷이 생기면 기록이 쌓여요"><ButtonLink href="/seller">옷 올리기</ButtonLink></Empty></Page>;
  const record = recordOf(product);
  const topReason = record.reasons[0];
  const prices = sampleProducts.filter((item) => slotOf(item.sizes[0].kind) === slotOf(product.sizes[0].kind)).map(salePrice).sort((a, b) => a - b);
  const [low, high] = [prices[Math.floor(prices.length * 0.2)], prices[Math.floor(prices.length * 0.8)]];
  return (
    <Page title="입어 본 기록" action={<Tag tone="sun">예시 숫자</Tag>}>
      <ul className="no-bar flex gap-2 overflow-x-auto pb-2">{mine.map((listing) => <li key={listing.id} className="shrink-0"><button type="button" aria-pressed={listing.id === product.id} onClick={() => setId(listing.id)} className="w-28 rounded-xl border-2 border-stone-200 p-2 text-sm font-bold aria-pressed:border-ink aria-pressed:bg-sunlight"><ProductPicture product={listing.product} className="h-24 w-full" />{listing.product.name}</button></li>)}</ul>
      <div className="mt-6 rounded-2xl bg-sunlight p-6"><p className="text-2xl font-black">{record.tried < ENOUGH ? `아직 ${record.tried}명만 입어 봐서 더 모아야 해요` : `입어 보고 안 산 ${record.tried - record.funnel[3][1]}명 중 ${topReason[1]}명은 ${topReason[0]}`}</p>
        {record.tried >= ENOUGH && <div className="mt-4 flex justify-end"><ButtonLink href="/seller/partners">수선 업체 보기</ButtonLink></div>}</div>
      <div className="mt-10 grid gap-x-14 gap-y-10 md:grid-cols-2">
        <Part title="산 사람까지"><Rows rows={record.funnel} unit="명" /></Part>
        <div><Part title="안 산 이유"><Rows rows={record.reasons} unit="명" tone="bg-sun" /></Part></div>
        <div><Part title="다음에 40벌을 만든다면">{record.tried < ENOUGH ? <p className="text-lg">{ENOUGH}명이 넘으면 사이즈별로 나눠 드려요.</p> : <><div className="grid grid-cols-3 gap-3 text-center">{record.sizes.map(([size], index) => { const small = Math.round((record.sizes[0][1] / record.tried) * 40); const medium = Math.round((record.sizes[1][1] / record.tried) * 40); return <div key={size} className="rounded-2xl border-2 border-ink py-5"><b className="text-xl">{size}</b><p className="text-4xl font-black">{[small, medium, 40 - small - medium][index]}벌</p></div>; })}</div><p className="mt-3 text-stone-600">입어 본 {record.tried}명을 센 값이에요. 팔릴 벌 수는 아니에요.</p></>}</Part></div>
        <div><Part title="비슷한 옷의 가격"><p className="text-lg">내 가격 <b>{won(salePrice(product))}</b></p><div className="relative mt-9 h-3 rounded-full bg-stone-200"><span className="absolute inset-y-0 left-[20%] right-[20%] rounded-full bg-ink" /><span className="absolute -top-2 size-7 -translate-x-1/2 rounded-full border-3 border-ink bg-sun" style={{ left: `${Math.max(4, Math.min(96, 20 + ((salePrice(product) - low) / Math.max(1, high - low)) * 60))}%` }} /></div><div className="mt-3 flex justify-between px-[12%]"><span>{won(low)}</span><span>{won(high)}</span></div><p className="mt-2 text-stone-600">떼껄룩에 있는 비슷한 옷 {prices.length}벌로 봤어요.</p></Part></div>
      </div>
    </Page>
  );
}
export const InsightsPage = () => <SellerGate><Insights /></SellerGate>;
