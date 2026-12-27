"use client";
import { useState } from "react";
import type { SellerShipment, ShipmentTab } from "@/api/contract";
import { usePrepareShipment, useRefuseShipment, useSendShipment, useShipments } from "@/api/queries";
import { ProductPicture } from "@/features/catalog/product-card";
import { BoxLoading, LoadFailed } from "@/features/shell/loading";
import { Page, Tag } from "@/features/shell/parts";
import { Button, ButtonLink, Choices, Empty } from "@/features/shell/ui";
import { CancelForm } from "./cancel-form";
import { OwnerGate } from "./seller-gate";

/** 택배사와 잇기 전이라 판매자가 송장 번호를 직접 적는다. 이으면 지운다. */
function ParcelForm({ shipment, onDone }: { shipment: SellerShipment; onDone?: () => void }) {
  const [carrier, setCarrier] = useState(shipment.carrier ?? "");
  const [trackingNumber, setTrackingNumber] = useState(shipment.trackingNumber ?? "");
  const send = useSendShipment();
  const [isWrong, setIsWrong] = useState(false);
  const isEmpty = !carrier.trim() || !trackingNumber.trim();
  return (
    <form className="mt-4 grid gap-3 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault(); const wrong = !/^[0-9A-Za-z]{8,20}$/.test(trackingNumber.replace(/[\s-]/g, "")); setIsWrong(wrong); if (!wrong && !isEmpty && !send.isPending) send.mutate({ id: shipment.id, carrier, trackingNumber }, { onSuccess: onDone }); }}>
      <label className="font-bold">택배사<input name="carrier" value={carrier} maxLength={20} onChange={(event) => setCarrier(event.target.value)} className="field mt-1" /></label>
      <label className="font-bold">송장 번호<input name="trackingNumber" value={trackingNumber} maxLength={30} aria-invalid={isWrong} onChange={(event) => { setTrackingNumber(event.target.value); setIsWrong(false); }} className="field mt-1" /></label>
      {isWrong && <p role="alert" className="error sm:col-span-2">송장 번호는 숫자와 영문 8자에서 20자예요.</p>}
      {!isWrong && send.error && <p role="alert" className="error sm:col-span-2">{send.error.message}</p>}
      <div className="flex justify-end gap-2 sm:col-span-2">{onDone && <Button tone="line" onClick={onDone}>그만두기</Button>}<Button type="submit" disabled={isEmpty || send.isPending}>{onDone ? "고치기" : "보냈어요"}</Button></div>
    </form>
  );
}

function OrderCard({ shipment, tab }: { shipment: SellerShipment; tab: ShipmentTab }) {
  const [isFixing, setIsFixing] = useState(false);
  const prepare = usePrepareShipment();
  const refuse = useRefuseShipment();
  const { id, orderNumber, buyerName, receiver, items, status, carrier, trackingNumber, repairShop, cancelReason } = shipment;
  return (
    <li className={`rounded-2xl border-2 p-5 ${tab === "new" ? "border-ink" : "border-stone-300"}`}>
      <h2 className="flex flex-wrap items-center gap-2 text-xl font-black">{buyerName} 님 {tab === "sent" && <Tag tone="dark">{status === "delivered" ? "도착했어요" : "가는 중"}</Tag>}</h2>
      <p className="text-stone-600">주문번호 <span className="tabular-nums">{orderNumber}</span></p>
      <ul className="mt-3">{items.map((item) => <li key={item.id} className="flex items-center gap-4 border-t border-stone-200 py-2.5"><ProductPicture product={item.product} color={item.color} className="h-16 w-14 rounded-lg bg-[#f1efec] p-1" /><span className="min-w-0 flex-1 wrap-anywhere"><b className="block">{item.name}</b>{item.color.name}, {item.size}{item.hemCutCm > 0 && `, 밑단 ${item.hemCutCm}cm 줄이기`}</span><b>{item.quantity}벌</b></li>)}</ul>
      {tab !== "canceled" && receiver && <p className="border-t border-stone-200 pt-3"><b>받는 곳</b><br />{receiver.name}, {receiver.phone}<br />{receiver.address} {receiver.addressDetail}{receiver.memo && <><br />{receiver.memo}</>}</p>}
      {tab === "new" && repairShop && <p className="mt-3">{repairShop}에서 줄인 뒤 보내요</p>}
      {status === "paid" && tab === "new" && <div className="mt-4 flex flex-wrap items-center justify-end gap-3"><span>준비를 시작하면 손님이 취소할 수 없어요.</span><Button disabled={prepare.isPending} onClick={() => prepare.mutate(id)}>준비 시작하기</Button></div>}
      {prepare.error && <p role="alert" className="error">{prepare.error.message}</p>}
      {status === "preparing" && tab === "new" && <ParcelForm shipment={shipment} />}
      {tab === "new" && <CancelForm isPending={refuse.isPending} error={refuse.error} onClose={refuse.reset} onCancel={(reason) => refuse.mutate({ id, reason })} />}
      {tab === "canceled" && <p className="border-t border-stone-200 pt-3">{cancelReason ? <><b>우리 가게가 취소했어요</b><br /><span className="whitespace-pre-line wrap-anywhere">{cancelReason}</span></> : <b>손님이 취소했어요</b>}</p>}
      {tab === "sent" && (isFixing ? <ParcelForm shipment={shipment} onDone={() => setIsFixing(false)} />
        : <p className="mt-3 text-stone-600">{trackingNumber && <>{carrier}, 송장 번호 <span className="tabular-nums">{trackingNumber}</span> </>}<button type="button" onClick={() => setIsFixing(true)} className="min-h-11 font-bold text-ink underline underline-offset-4">송장 번호 고치기</button></p>)}
    </li>
  );
}

function Orders() {
  const [tab, setTab] = useState<ShipmentTab>("new");
  const lists = { new: useShipments("new"), sent: useShipments("sent"), canceled: useShipments("canceled") };
  const count = (key: ShipmentTab) => lists[key].data?.length ?? "";
  const { data: shown, error, refetch } = lists[tab];
  const waiting = lists.new.data?.length;
  return (
    <Page title={waiting === undefined ? "주문과 배송" : waiting > 0 ? `보낼 주문 ${waiting}건` : "보낼 주문이 없어요"}>
      <Choices hideLegend legend="주문 상태" value={tab} onChange={setTab} options={[{ value: "new", label: `보낼 것 ${count("new")}` }, { value: "sent", label: `보낸 것 ${count("sent")}` }, { value: "canceled", label: `취소 ${count("canceled")}` }]} />
      <div className="mt-6">
        {!shown ? (error ? <LoadFailed what="주문을" error={error} onRetry={() => void refetch()} /> : <BoxLoading />)
          : shown.length === 0 ? <Empty title="여기에 있는 주문이 없어요"><ButtonLink href="/seller" tone="line">판매자 홈으로</ButtonLink></Empty>
          : <ul className="grid gap-5">{shown.map((shipment) => <OrderCard key={shipment.id} shipment={shipment} tab={tab} />)}</ul>}
      </div>
    </Page>
  );
}
/** 쇼핑몰 서버에 이은 판매자의 주문과 배송 */
export const ServerOrders = () => <OwnerGate><Orders /></OwnerGate>;
