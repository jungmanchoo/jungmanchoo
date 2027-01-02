"use client";
import Link from "next/link";
import { useState } from "react";
import type { OrderItem, OrderView, ReturnReason, ReviewFit, Shipment } from "@/api/contract";
import { useCancelOrder, useMe, useMyReviews, useOrders, useReceived, useRemoveReview, useReturns, useWriteReview } from "@/api/queries";
import { SERVER } from "@/api/server";
import { won } from "@/features/catalog/sample-products";
import { say, topic } from "@/features/fit/fit-words";
import { reasons, Request, useReturnForm } from "@/features/me/item-return";
import { reviewFitNames } from "@/features/shell/life-store";
import { BoxLoading, LoadFailed } from "@/features/shell/loading";
import { Stars } from "@/features/shell/parts";
import { useShop } from "@/features/shell/shop-store";
import { AlertText, RoundCheck } from "./account-parts";
import { Panel, Pills, row, smallLine, textButton } from "./me-parts";
import { tell } from "./notice";
import { quiet, sunButton } from "./order-parts";
import { Photo } from "./product-card";

const steps: Record<Shipment["status"], string> = { paid: "결제 완료", preparing: "상품 준비", shipped: "배송 중", delivered: "배송 완료" };
const stepKeys = Object.keys(steps) as Shipment["status"][];
const dayOf = (time: string) => new Date(time).toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric", timeZone: "Asia/Seoul" });
const sun = `${sunButton} press h-11 rounded-xl px-4 text-base`;

const Nothing = ({ text, href, children }: { text: string; href: string; children: string }) => <div className="py-16 text-center"><p className="text-lg font-bold">{text}</p><Link href={href} className={`${smallLine} mt-4`}>{children}</Link></div>;

function Tracking({ shipment: { id, status, carrier, trackingNumber } }: { shipment: Shipment }) {
  const receive = useReceived();
  const now = stepKeys.indexOf(status);
  return (
    <Panel label="배송 조회">
      <ol className="grid grid-cols-4 text-center text-[13px] leading-5 lg:text-[15px]">{stepKeys.map((key, index) => (
        <li key={key} aria-current={index === now ? "step" : undefined} className={`relative pt-7 ${index === now ? "font-bold" : index > now ? quiet : ""}`}>
          {index > 0 && <span aria-hidden className={`absolute right-1/2 top-[9px] h-0.5 w-full ${index <= now ? "bg-ink" : "bg-[#cfc9c2]"}`} />}
          <span aria-hidden className={`absolute left-1/2 top-2.5 z-1 -translate-1/2 rounded-full ${index === now ? "size-4.5 border-2 border-ink bg-sun" : `size-3 ${index < now ? "bg-ink" : "bg-[#b8b1a9]"}`}`} />
          {steps[key]}
        </li>
      ))}</ol>
      {trackingNumber && <p className={`mt-4 wrap-anywhere ${quiet}`}>{carrier}, 송장 번호 <span className="tabular-nums">{trackingNumber}</span></p>}
      {status === "preparing" && <p className={`mt-4 ${quiet}`}>준비를 시작해서 취소할 수 없어요</p>}
      {status === "shipped" && <button type="button" disabled={receive.isPending} onClick={() => receive.mutate(id)} className={`${smallLine} mt-4`}>잘 받았어요</button>}
      {receive.error && <AlertText>{receive.error.message}</AlertText>}
    </Panel>
  );
}

function Cancel({ order, onClose }: { order: OrderView; onClose: () => void }) {
  const cancel = useCancelOrder();
  const count = order.items.reduce((sum, { quantity }) => sum + quantity, 0);
  return (
    <Panel label="주문 취소">
      <p className="font-bold">주문을 취소할까요?</p>
      <p className={quiet}>{count > 1 ? `이 주문의 옷 ${count}벌을 모두 취소해요` : "취소하면 되돌릴 수 없어요"}</p>
      {cancel.error && <AlertText>{cancel.error.message}</AlertText>}
      <div className="mt-4 flex gap-2"><button type="button" disabled={cancel.isPending} onClick={() => cancel.mutate(order.id, { onSuccess: () => { onClose(); tell("주문을 취소했어요"); } })} className={sun}>주문 취소하기</button><button type="button" onClick={onClose} className={smallLine}>그만두기</button></div>
    </Panel>
  );
}

function WriteReview({ item, onClose }: { item: OrderItem; onClose: () => void }) {
  const write = useWriteReview();
  const heightCm = useShop((state) => state.member?.info.heightCm);
  const [stars, setStars] = useState(0);
  const [fit, setFit] = useState<ReviewFit | null>(null);
  const [text, setText] = useState("");
  const [showHeight, setShowHeight] = useState(false);
  const isReady = stars > 0 && fit && text.trim();
  return (
    <Panel label={`${item.name} 후기 쓰기`}>
      <form onSubmit={(event) => { event.preventDefault(); if (isReady && !write.isPending) write.mutate({ orderItemId: item.id, stars, fit, text: text.trim(), showHeight }, { onSuccess: () => { onClose(); tell("후기를 올렸어요"); } }); }}>
        {/* 피그마에는 별점이 없지만 서버가 꼭 받는 값이다. */}
        <p className="font-bold">별점</p><div className="-ml-2 mb-2"><Stars value={stars} onChange={setStars} /></div>
        <Pills legend="사이즈는 어땠나요?" options={reviewFitNames} value={fit} onPick={setFit} />
        <label className="block font-bold">후기<textarea maxLength={300} value={text} onChange={(event) => setText(event.target.value)} placeholder="입어보니 어땠는지 적어주세요" className="mt-2 block h-25 w-full rounded-[14px] border border-[#8b847c] bg-white px-4 py-3 font-normal placeholder:text-[#5c5650] focus:border-ink focus:outline-1 focus:outline-ink" /></label>
        {heightCm && <RoundCheck checked={showHeight} onChange={(event) => setShowHeight(event.target.checked)} className="mt-2">내 키({heightCm}cm)도 함께 보여주기</RoundCheck>}
        <p className={`mt-2 text-[15px] ${quiet}`}>상품 화면에 누구나 볼 수 있게 올라가요. 이름은 첫 글자만 보여요.</p>
        {write.error && <AlertText>{write.error.message}</AlertText>}
        <div className="mt-4 flex gap-2"><button type="submit" disabled={!isReady || write.isPending} className={sun}>후기 올리기</button><button type="button" onClick={onClose} className={smallLine}>그만두기</button></div>
      </form>
    </Panel>
  );
}

function AskReturn({ item, left, onClose }: { item: OrderItem; left: number; onClose: () => void }) {
  const [what, setWhat] = useState<"exchange" | "refund">("refund");
  const { ask, reason, setReason, misfit, setMisfit, quantity, setQuantity, lines, tried, send } = useReturnForm(item, () => { onClose(); tell("반품을 신청했어요"); });
  return (
    <Panel label={`${item.name} 교환 · 반품`}>
      <Pills legend="무엇을 할까요?" options={{ exchange: "교환", refund: "반품" }} value={what} onPick={setWhat} />
      {/* 서버에는 교환이 없다. 반품하고 다시 주문한다(api/contract.ts의 NewReturn). */}
      {what === "exchange" ? <p>다른 사이즈나 색은 반품을 신청하고 다시 주문해주세요. <Link href={`/v2/products/${item.productId}`} className="font-bold underline underline-offset-4">상품 보기</Link></p> : <>
        <Pills legend="이유를 알려주세요" options={reasons} value={reason} onPick={(next: ReturnReason) => setReason(next)} />
        {reason === "misfit" && lines.length > 0 && <Pills legend="어디가 안 맞았나요?" options={Object.fromEntries(lines.map(({ label }) => [label, label]))} value={misfit} onPick={setMisfit} />}
        {tried && <p className={`-mt-1 mb-4 text-[15px] ${quiet}`}>입어 봤을 때 {topic(tried.label)} {say(tried.text, "quote")} 나온 결과를 판매자에게 함께 보내요.</p>}
        {left > 1 && <Pills legend="몇 벌을 반품할까요?" options={Object.fromEntries(Array.from({ length: left }, (_, index) => [`${index + 1}`, `${index + 1}벌`]))} value={quantity} onPick={setQuantity} />}
        {ask.error && <AlertText>{ask.error.message}</AlertText>}
      </>}
      <div className="mt-4 flex gap-2">{what === "refund" && <button type="button" disabled={!reason || ask.isPending} onClick={send} className={sun}>반품 신청하기</button>}<button type="button" onClick={onClose} className={smallLine}>그만두기</button></div>
    </Panel>
  );
}

type Action = "cancel" | "track" | "review" | "return";

function Item({ order, shipment, item, returns }: { order: OrderView; shipment: Shipment; item: OrderItem; returns: ReturnType<typeof useReturns> }) {
  const [open, setOpen] = useState<Action | null>(null);
  const myShop = useMe().data?.shop?.name;
  const close = () => setOpen(null);
  const isCanceled = !!(order.canceledAt || shipment.canceledAt);
  const { status } = shipment;
  const canCancel = order.shipments.every((one) => one.canceledAt || one.status === "paid");
  const asked = returns.data?.filter((request) => request.item.id === item.id) ?? [];
  const left = item.quantity - asked.reduce((sum, { quantity }) => sum + quantity, 0);
  const isDone = !isCanceled && status === "delivered";
  const canReturn = isDone && item.hemCutCm === 0 && !!returns.data && left > 0;
  const button = (action: Action, name: string) => <button type="button" aria-expanded={open === action} onClick={() => setOpen(open === action ? null : action)} className={smallLine}>{name}</button>;
  return (
    <li className={`py-4.5 ${row}`}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        <Link href={`/v2/products/${item.productId}`} className="press-card flex min-w-0 flex-1 items-center gap-4 max-lg:basis-full">
          <Photo product={item.product} color={item.color} className="h-26 w-22 shrink-0" />
          <span className="min-w-0">
            <b className="block leading-6">{isCanceled ? "주문 취소" : steps[status]}</b>
            <span className="block truncate font-medium">{item.name}</span>
            <span className={`block text-[15px] ${quiet}`}>{item.color.name}, {item.size}, {item.quantity}벌{item.hemCutCm > 0 && `, 밑단 ${item.hemCutCm}cm 줄이기`}</span>
            <b className="block tabular-nums">{won(item.price * item.quantity)}</b>
          </span>
        </Link>
        {!isCanceled && <div className="flex gap-2 max-lg:w-full max-lg:[&>*]:flex-1">
          {status === "paid" && canCancel ? button("cancel", "주문 취소") : !isDone && button("track", "배송 조회")}
          {isDone && (item.reviewed ? <Link href="/v2/me?tab=reviews" className={smallLine}>후기 보기</Link> : !(SERVER && shipment.brand === myShop) && button("review", "후기 쓰기"))}
          {canReturn && button("return", "교환 · 반품")}
        </div>}
      </div>
      <div className="mt-3 grid gap-3 empty:hidden">
        {shipment.cancelReason && <p className="wrap-anywhere"><b>판매자가 보낼 수 없어서 취소했어요.</b> <span className="whitespace-pre-line">{shipment.cancelReason}</span></p>}
        {isDone && item.hemCutCm > 0 && <p className={quiet}>수선한 옷은 반품이 안 돼요</p>}
        {isDone && returns.error && <p role="alert">반품 내역을 불러오지 못했어요. <button type="button" onClick={() => void returns.refetch()} className={textButton}>다시 불러오기</button></p>}
        {open === "cancel" && canCancel && !isCanceled && <Cancel order={order} onClose={close} />}
        {open === "track" && !isCanceled && !isDone && <Tracking shipment={shipment} />}
        {open === "review" && isDone && !item.reviewed && <WriteReview item={item} onClose={close} />}
        {open === "return" && canReturn && <AskReturn item={item} left={left} onClose={close} />}
        {asked.map((request) => <Request key={request.id} request={request} products="/v2/products" />)}
      </div>
    </li>
  );
}

export function Orders() {
  const { data: orders, error, isPending, refetch } = useOrders();
  const returns = useReturns();
  if (isPending) return <BoxLoading className="mt-7 h-96" />;
  if (!orders) return <div className="mt-7"><LoadFailed what="주문을" error={error} onRetry={() => void refetch()} /></div>;
  if (orders.length === 0) return <Nothing text="아직 주문한 옷이 없어요" href="/v2?tab=all">옷 보러 가기</Nothing>;
  return orders.map((order) => (
    <section key={order.id} aria-label={`${dayOf(order.orderedAt)} 주문`} className="mt-7 lg:mt-9">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 border-b border-ink pb-3"><h2 className="text-[17px] font-bold lg:text-lg">{dayOf(order.orderedAt)}</h2><p className={`text-[15px] ${quiet}`}>주문번호 <span className="tabular-nums">{order.orderNumber}</span></p></div>
      <ul>{order.shipments.flatMap((shipment) => order.items.filter(({ id }) => shipment.itemIds.includes(id)).map((item) => <Item key={item.id} order={order} shipment={shipment} item={item} returns={returns} />))}</ul>
    </section>
  ));
}

export function MyReviews() {
  const { data: reviews, error, refetch } = useMyReviews();
  const remove = useRemoveReview();
  // 후기에는 사진과 색이 없어서, 그 옷을 산 주문에서 찾는다. 없으면 사진 없이 보여 준다.
  const bought = useOrders().data?.flatMap(({ items }) => items);
  if (!reviews) return error ? <div className="mt-7"><LoadFailed what="후기를" error={error} onRetry={() => void refetch()} /></div> : <BoxLoading className="mt-7 h-96" />;
  if (reviews.length === 0) return <Nothing text="아직 쓴 후기가 없어요" href="/v2/me">주문 내역 보기</Nothing>;
  return (
    <ul className="mt-2.5">
      {reviews.map(({ id, product, size, stars, fit, text, answer }) => {
        const item = bought?.find((one) => one.reviewed && one.productId === product.id && one.size === size);
        return (
          <li key={id} className={`flex items-start gap-4 py-5 ${row}`}>
            {item && <Photo product={item.product} color={item.color} className="h-26 w-22 shrink-0" />}
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-3"><Link href={`/v2/products/${product.id}`} className="pt-2.5 font-bold leading-6 wrap-anywhere">{product.name}</Link><button type="button" aria-label={`${product.name} 후기 지우기`} disabled={remove.isPending} onClick={() => remove.mutate(id)} className={`${textButton} shrink-0`}>지우기</button></div>
              <p className={`text-[15px] ${quiet}`}>{[item?.color.name, size, fit && reviewFitNames[fit]].filter(Boolean).join(", ")}</p>
              <div className="my-1"><Stars value={stars} /></div>
              <p className="whitespace-pre-line wrap-anywhere">{text}</p>
              {answer && <p className="mt-2 rounded-xl bg-[#f6f5f3] px-4 py-3 wrap-anywhere"><b>판매자 답글</b> {answer}</p>}
            </div>
          </li>
        );
      })}
      {remove.error && <li><AlertText>{`지우지 못했어요. ${remove.error.message}`}</AlertText></li>}
    </ul>
  );
}
