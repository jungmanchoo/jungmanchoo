"use client";
import { useState } from "react";
import { BrandBanner, brandKeys, cropBanner } from "@/features/find/brand-banner";
import { ProductPicture } from "@/features/catalog/product-card";
import { sellerCouponOf } from "@/features/checkout/order-rules";
import { salePrice, won } from "@/features/catalog/sample-products";
import { useLife } from "@/features/shell/life-store";
import { Page, Part, Tag } from "@/features/shell/parts";
import { Button, Choices } from "@/features/shell/ui";
import { SellerGate } from "./seller-gate";
import { useWork } from "./work-store";

const percents = ["0", "10", "20", "30"] as const;
const dates = ["1월 4일", "1월 11일", "1월 18일"];

function Deals() {
  const { shop, listings, setSale } = useWork();
  const { marks, mark } = useLife();
  const mine = listings.filter((listing) => listing.shopName === shop?.name && listing.status === "selling");
  const [chosen, setChosen] = useState<string[]>([]);
  const [kind, setKind] = useState<"sale" | "reserve">("sale");
  const [percent, setPercent] = useState<(typeof percents)[number]>("10");
  const [date, setDate] = useState(dates[0]);
  const [coupon, setCoupon] = useState("3000");
  const sent = sellerCouponOf(marks);
  // 새 쿠폰은 지난 쿠폰을 받았거나 다 쓴 손님도 다시 받을 수 있다.
  const sendCoupon = () => { mark("sellerCouponShop", shop?.name); mark("gotSellerCoupon"); mark("usedCoupon:seller"); mark("sellerCoupon", coupon); };
  const apply = () => {
    if (kind === "sale") setSale(chosen, Number(percent));
    else chosen.forEach((id) => mark(`reserve:${id}`, date));
    setChosen([]);
  };
  return (
    <Page title="할인과 예약 판매">
      <div className="grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_340px]">
        <ul className="border-t-2 border-ink">{mine.map(({ id, product }) => <li key={id}><label className="flex cursor-pointer items-center gap-4 border-b border-stone-200 py-2 hover:bg-stone-50"><input type="checkbox" checked={chosen.includes(id)} onChange={(event) => setChosen(event.target.checked ? [...chosen, id] : chosen.filter((item) => item !== id))} className="size-5 accent-ink" /><ProductPicture product={product} className="h-16 w-14 rounded-lg bg-[#f1efec] p-1" /><span className="flex-1"><b className="block">{product.name}</b>{won(salePrice(product))}</span>{product.salePercent > 0 && <Tag tone="alert">{product.salePercent}% 할인</Tag>}{marks[`reserve:${id}`] && <Tag tone="sun">{marks[`reserve:${id}`]} 예약</Tag>}</label></li>)}</ul>
        <div className="grid gap-5 rounded-2xl border-2 border-ink p-5 lg:sticky lg:top-5">
          <Choices hideLegend legend="할 일" value={kind} onChange={setKind} options={[{ value: "sale", label: "할인하기" }, { value: "reserve", label: "예약 받기" }]} />
          {kind === "sale" ? <Choices legend="얼마나" value={percent} onChange={setPercent} options={percents.map((value) => ({ value, label: value === "0" ? "할인 끝" : `${value}%` }))} /> : <Choices legend="보낼 날" value={date} onChange={setDate} options={[...dates.map((value) => ({ value, label: value })), { value: "", label: "예약 끝" }]} />}
          <Button disabled={chosen.length === 0} onClick={apply}>{chosen.length ? `${chosen.length}벌에 적용하기` : "적용하기"}</Button>
        </div>
      </div>
      <Part title="쿠폰 만들기"><div className="flex flex-wrap items-end justify-between gap-5 rounded-2xl border-2 border-stone-300 p-5"><Choices legend="깎아 줄 금액" value={coupon} onChange={setCoupon} options={["1000", "3000", "5000"].map((value) => ({ value, label: won(Number(value)) }))} />{sent ? <p className="text-lg"><b>{sent.name}</b> 쿠폰을 손님에게 보냈어요. <button type="button" onClick={() => mark("sellerCoupon")} className="min-h-11 underline underline-offset-4">그만 주기</button></p> : <Button onClick={sendCoupon}>쿠폰 보내기</Button>}</div></Part>
    </Page>
  );
}
export const DealsPage = () => <SellerGate><Deals /></SellerGate>;

function Brand() {
  const { shop, listings } = useWork();
  const { marks, mark } = useLife();
  const keys = brandKeys(shop?.name ?? "");
  const [intro, setIntro] = useState(marks[keys.intro] ?? "");
  const [banner, setBanner] = useState(marks[keys.banner] ?? "");
  const [failed, setFailed] = useState(false);
  const mine = listings.filter((listing) => listing.shopName === shop?.name && listing.status === "selling");
  const isSaved = intro === (marks[keys.intro] ?? "") && banner === (marks[keys.banner] ?? "");
  const pick = async (file?: File) => {
    if (!file) return;
    try { setBanner(await cropBanner(file)); setFailed(false); } catch { setFailed(true); }
  };
  return (
    <Page title="브랜드 페이지">
      <div className="overflow-hidden rounded-2xl border-2 border-ink">
        <BrandBanner photo={banner} products={mine.map(({ product }) => product)} />
        <div className="px-6 pt-5"><b className="text-3xl font-black">{shop?.name}</b><p className="mt-1 text-lg">{intro || "매일 입기 좋은 옷을 만들어요."}</p></div>
        <ul className="grid grid-cols-4 gap-3 p-4">{mine.slice(0, 4).map(({ id, product }) => <li key={id} className="text-center text-sm font-bold"><ProductPicture product={product} className="h-32 w-full rounded-xl bg-[#f1efec] p-2" />{product.name}</li>)}</ul>
      </div>
      <div className="mt-7 grid gap-6">
        <div>
          <p className="font-bold">배너 사진</p>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <label className="press inline-flex min-h-13 cursor-pointer items-center rounded-xl border-2 border-ink bg-white px-5 font-bold focus-within:outline-3 focus-within:outline-offset-2">사진 고르기<input type="file" accept="image/*" className="sr-only" onChange={(event) => { void pick(event.target.files?.[0]); event.target.value = ""; }} /></label>
            {banner && <button type="button" onClick={() => setBanner("")} className="min-h-11 px-2 underline underline-offset-4">사진 빼기</button>}
            <span className="text-stone-600">가로 1600, 세로 400</span>
          </div>
          {failed && <p role="alert" className="error">열 수 없는 사진이에요. 다른 사진을 골라 주세요.</p>}
        </div>
        <label htmlFor="brand-intro" className="font-bold">소개<input id="brand-intro" maxLength={40} value={intro} onChange={(event) => setIntro(event.target.value)} className="field mt-2" /></label>
        <div className="flex justify-end"><Button disabled={isSaved} onClick={() => { mark(keys.intro, intro); mark(keys.banner, banner); }}>{isSaved && (intro || banner) ? "저장했어요" : "저장하기"}</Button></div>
      </div>
    </Page>
  );
}
export const SellerBrandPage = () => <SellerGate><Brand /></SellerGate>;
