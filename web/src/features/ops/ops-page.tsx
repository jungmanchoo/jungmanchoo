"use client";
import { useState } from "react";
import { SERVER } from "@/api/server";
import { ProductPicture } from "@/features/catalog/product-card";
import { won } from "@/features/catalog/sample-products";
import { PayoutDetail } from "@/features/seller/payout-detail";
import { applicantFields, payoutAmount, payoutBase, sampleApplicants, samplePayouts } from "@/features/seller/sample-seller-data";
import { ownPayout, splitPayout, useWork } from "@/features/seller/work-store";
import { useShop } from "@/features/shell/shop-store";
import type { Product } from "@/features/catalog/catalog-types";
import type { EvidenceSide } from "@/features/seller/seller-types";
import { Button, ButtonLink } from "@/features/shell/ui";
import { findProduct } from "@/features/catalog/products";
import { reasonOf } from "@/features/seller/seller-types";
import { Actions, Card, DisputeCard, Done } from "./ops-parts";
import { useOtherWork } from "./more-pages";
import { ServerOps } from "./server-ops";

type Tab = "shops" | "products" | "returns" | "payouts";
const tabNames: Record<Tab, string> = { shops: "판매자 입점", products: "상품 확인", returns: "반품 다툼", payouts: "정산" };

const Side = ({ side, isRight, product }: { side: EvidenceSide; isRight?: boolean; product: Product }) => (
  <div className={`rounded-lg border-2 bg-white px-4 py-3 ${isRight ? "border-alert" : "border-stone-300"}`}>
    {side.hasPicture && <ProductPicture product={product} className="mb-2 h-32 w-full" />}
    <p className="text-[15px] text-stone-600">{side.label}</p><b className="text-lg">{side.value}</b>
  </div>
);

export const OpsPage = () => (SERVER ? <ServerOps /> : <PracticeOps />);

function PracticeOps() {
  const { shop, listings, applicants, paid, paidOwn, returns, updateReturn, setShop, setStatus, decideApplicant, setPaid } = useWork();
  const orders = useShop((state) => state.orders);
  const [tab, setTab] = useState<Tab>("shops");
  // 방금 처리한 것은 되돌릴 수 있게 이 화면을 떠날 때까지 목록에 남긴다.
  const [handled, setHandled] = useState<string[]>([]);
  const [handledShop, setHandledShop] = useState(false);

  const waiting = listings.filter((listing) => listing.status === "review");
  const risky = listings.filter((listing) => listing.risk && (listing.status === "review" || handled.includes(listing.id)));
  const clean = waiting.filter((listing) => !listing.risk);
  const cleanDone = listings.filter((listing) => !listing.risk && listing.status === "selling" && handled.includes(listing.id));
  const decide = (ids: string[], status: "selling" | "fix") => { setStatus(ids, status); setHandled([...handled, ...ids]); };
  const undo = (ids: string[]) => { setStatus(ids, "review"); setHandled(handled.filter((id) => !ids.includes(id))); };

  const own = ownPayout(shop, orders, listings, returns);
  // 확정한 뒤에는 그때 보낸 금액을 그대로 보여 주고, 새로 들어온 주문은 다음 정산으로 따로 보여 준다.
  const { sent, next } = splitPayout(own, paidOwn);
  const current = paid ? sent : own;
  const payouts = current && current.sales > 0 ? [current, ...samplePayouts] : samplePayouts;
  const later = paid && next && payoutBase(next) !== 0 ? next : null;
  const disputes = returns.filter(({ status }) => status === "disputed");
  const left: Record<Tab, number> = {
    shops: sampleApplicants.filter(({ id }) => !applicants[id]).length + (shop?.status === "review" ? 1 : 0),
    products: waiting.filter((listing) => listing.risk).length + (clean.length > 0 ? 1 : 0),
    returns: disputes.length,
    payouts: paid ? 0 : 1,
  };
  const others = useOtherWork();
  const total = left.shops + left.products + left.returns + left.payouts + others.reduce((sum, { left }) => sum + left, 0);

  return (
    <div className="wrap max-w-5xl pt-10">
      <h1 className="title">{total > 0 ? `오늘 할 일 ${total}개` : "오늘 할 일을 다 했어요"}</h1>
      {others.length > 0 && <div className="mt-5 flex flex-wrap gap-2">{others.map(({ href, label, left }) => <ButtonLink key={href} href={href} tone="yellow">{label} {left}건 보기</ButtonLink>)}</div>}
      <div role="tablist" aria-label="할 일" className="mb-6 mt-5 flex flex-wrap gap-2 border-b-2 border-ink pb-4">
        {(Object.keys(tabNames) as Tab[]).map((key) => <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)} className="min-h-11 rounded-lg border-2 border-ink px-4 font-bold aria-selected:bg-ink aria-selected:text-white">{tabNames[key]} {left[key] || "끝"}</button>)}
      </div>

      {tab === "shops" && (
        <ul className="grid gap-4">
          {shop && (shop.status === "review" || handledShop) && (
            <Card done={shop.status === "approved"}>
              <h2 className="text-xl font-black">{shop.name}</h2>
              {shop.status === "approved" ? <><Done text="입점을 승인했어요." onUndo={() => setShop({ ...shop, status: "review" })} /><ButtonLink href="/seller" tone="yellow" className="mt-2">판매자 화면에서 옷 올리기</ButtonLink></> : <><p className="mt-1">서류 네 가지를 모두 냈어요.</p><Actions><Button onClick={() => { setShop({ ...shop, status: "approved" }); setHandledShop(true); }}>입점 승인하기</Button></Actions></>}
            </Card>
          )}
          {sampleApplicants.map(({ id, name, missing }) => (
            <Card key={id} urgent={missing.length > 0} done={!!applicants[id]}>
              <h2 className="text-xl font-black">{name}</h2>
              {applicants[id] ? <Done text={applicants[id]} onUndo={() => decideApplicant(id, null)} /> : <>
                <ul className="my-3 flex flex-wrap gap-2">{applicantFields.map((field) => <li key={field} className={`rounded-full border-2 bg-white px-3 text-[15px] leading-7 ${missing.includes(field) ? "border-alert font-bold text-alert" : "border-stone-300"}`}>{field} {missing.includes(field) ? "없음" : "확인"}</li>)}</ul>
                <Actions>{missing.length > 0 ? <Button onClick={() => decideApplicant(id, "요청을 보냈어요. 채워지면 다시 알려 드려요.")}>빠진 것 요청하기</Button> : <Button onClick={() => decideApplicant(id, "입점을 승인했어요.")}>입점 승인하기</Button>}</Actions>
              </>}
            </Card>
          ))}
        </ul>
      )}

      {tab === "products" && (
        <ul className="grid gap-4">
          {risky.map((listing) => (
            <Card key={listing.id} urgent done={listing.status !== "review"}>
              <div className="grid grid-cols-[88px_minmax(0,1fr)] gap-4">
                <div className="h-28 rounded-lg bg-white p-2"><ProductPicture product={listing.product} className="size-full" /></div>
                <div>
                  <h2 className="text-xl font-black">{listing.product.name}</h2><p>{listing.shopName}, {won(listing.product.price)}</p>
                  {listing.status !== "review" ? <Done text={listing.status === "fix" ? "고칠 곳을 판매자에게 보냈어요." : "판매를 시작했어요."} onUndo={() => undo([listing.id])} /> : <>
                    <p className="my-2 text-lg font-bold">{listing.risk}</p>
                  </>}
                </div>
              </div>
              {listing.status === "review" && <>
                {listing.evidence && <div className="mt-3 grid grid-cols-2 gap-3"><Side side={listing.evidence.left} product={listing.product} /><Side isRight side={listing.evidence.right} product={listing.product} /></div>}
                <Actions><Button tone="line" onClick={() => decide([listing.id], "selling")}>그대로 판매 시작</Button><Button onClick={() => decide([listing.id], "fix")}>수정 요청</Button></Actions>
              </>}
            </Card>
          ))}
          {clean.length > 0 && (
            <Card>
              <h2 className="text-xl font-black">문제를 찾지 못한 상품 {clean.length}벌</h2>
              <ul className="my-4 flex flex-wrap gap-3">{clean.slice(0, 8).map((listing) => <li key={listing.id} className="w-20 text-center text-[15px] leading-tight"><div className="mb-1 h-24 rounded-lg bg-[#f1efec] p-2"><ProductPicture product={listing.product} className="size-full" /></div>{listing.product.name}</li>)}{clean.length > 8 && <li className="self-center font-bold">외 {clean.length - 8}벌</li>}</ul>
              <Actions><Button onClick={() => decide(clean.map(({ id }) => id), "selling")}>{clean.length}벌 판매 시작</Button></Actions>
            </Card>
          )}
          {cleanDone.length > 0 && <Card done><Done text={`${cleanDone.length}벌이 판매를 시작했어요.`} onUndo={() => undo(cleanDone.map(({ id }) => id))} /><ButtonLink href="/" tone="yellow" className="mt-2">손님 홈에서 보기</ButtonLink></Card>}
          {risky.length + clean.length + cleanDone.length === 0 && <li className="py-10 text-center text-lg">확인할 상품이 없어요.</li>}
        </ul>
      )}

      {tab === "returns" && (
        <ul className="grid gap-4">
          {disputes.map((item) => {
            const product = findProduct(item.line.productId);
            return product && <DisputeCard key={item.id} item={{ ...item, reason: reasonOf(item), refusal: item.refusal ?? null, dispute: item.dispute ?? null, quantity: item.line.quantity, name: `${product.name} ${item.line.size}`, shopName: product.brand }} onSettle={(status) => updateReturn(item.id, { status, settledAt: new Date().toISOString() })} />;
          })}
          {disputes.length === 0 && <li className="py-10 text-center text-lg">확인할 반품이 없어요.</li>}
        </ul>
      )}

      {tab === "payouts" && <>
        <ul className="grid gap-4">
          {payouts.map((payout) => (
            <Card key={payout.shopName} urgent={payout.held > 0 && !paid} done={paid}>
              <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="text-xl font-black">{payout.shopName}</h2><strong className="text-2xl font-black">{won(payoutAmount(payout))}</strong></div>
              {payout.held > 0 && <p>처리 중인 반품이 있어 {won(payout.held)}은 다음 정산으로 미뤘어요.</p>}
              <PayoutDetail payout={payout} />
            </Card>
          ))}
        </ul>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4 text-lg"><p>{payouts.length}곳에 보낼 돈 <strong className="ml-2 text-3xl font-black">{won(payouts.reduce((sum, payout) => sum + payoutAmount(payout), 0))}</strong></p>{paid ? <Done text="정산을 확정했어요." onUndo={() => setPaid(false)} /> : <Button onClick={() => setPaid(true, own)}>{payouts.length}곳 정산 확정하기</Button>}</div>
        {later && <div className="mt-6 rounded-xl border-2 border-ink p-5"><div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="text-xl font-black">{later.shopName}, 다음 정산</h2><strong className="text-2xl font-black">{won(payoutAmount(later))}</strong></div><p>확정한 뒤에 바뀐 금액이에요.</p><PayoutDetail payout={later} /></div>}
      </>}
    </div>
  );
}
