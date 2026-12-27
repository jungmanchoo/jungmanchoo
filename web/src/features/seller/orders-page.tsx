"use client";
import { useState } from "react";
import { SERVER } from "@/api/server";
import { ProductPicture } from "@/features/catalog/product-card";
import { findProduct } from "@/features/catalog/products";
import { repairShops } from "@/features/checkout/order-rules";
import { isHeld, shipKey, useLife } from "@/features/shell/life-store";
import { Page, Tag } from "@/features/shell/parts";
import { type Order, useMyName, useShop } from "@/features/shell/shop-store";
import { Button, ButtonLink, Choices, Empty } from "@/features/shell/ui";
import { CancelForm } from "./cancel-form";
import { SellerGate } from "./seller-gate";
import { ServerOrders } from "./server-orders";
import { useWork } from "./work-store";

/** 주문 가운데 우리 가게 옷이 든 것만 고른다. */
export function useOwnOrders(): Order[] {
  const { shop, listings } = useWork();
  const orders = useShop((state) => state.orders);
  const own = new Set(listings.filter((listing) => listing.shopName === shop?.name).map(({ id }) => id));
  return orders.map((order) => ({ ...order, lines: order.lines.filter((line) => own.has(line.productId)) })).filter((order) => order.lines.length > 0);
}
type Tab = "new" | "sent" | "canceled";

function Orders() {
  const orders = useOwnOrders();
  const shopName = useWork((state) => state.shop?.name ?? "");
  const keyOf = (orderId: string) => shipKey(orderId, shopName);
  const myName = useMyName();
  const { marks, mark, put, repairs } = useLife();
  const refuseLines = useShop((state) => state.refuseLines);
  const reasonOf = ({ refused }: Order) => refused?.find(({ brand }) => brand === shopName)?.reason;
  const refuse = ({ id, lines }: Order, reason: string) => {
    const lineIds = lines.map((line) => line.id);
    refuseLines(id, shopName, lineIds, reason);
    put({ repairs: repairs.filter((repair) => !lineIds.includes(repair.id)) });
    // 남은 옷이 없어 주문까지 취소됐으면 쓴 쿠폰을 돌려준다.
    const order = useShop.getState().orders.find((one) => one.id === id);
    if (order?.canceled && order.couponId) mark(`usedCoupon:${order.couponId}`);
  };
  const [tab, setTab] = useState<Tab>("new");
  const company = marks["partner:ship"] || "빠른길 택배";
  const tabOf = (order: Order): Tab => (order.canceled || reasonOf(order) ? "canceled" : Number(marks[keyOf(order.id)] || 0) >= 2 ? "sent" : "new");
  const count = (key: Tab) => orders.filter((order) => tabOf(order) === key).length;
  const shown = orders.filter((order) => tabOf(order) === tab);
  return (
    <Page title={count("new") > 0 ? `보낼 주문 ${count("new")}건` : "보낼 주문이 없어요"}>
      <Choices hideLegend legend="주문 상태" value={tab} onChange={setTab} options={[{ value: "new", label: `보낼 것 ${count("new")}` }, { value: "sent", label: `보낸 것 ${count("sent")}` }, { value: "canceled", label: `취소 ${count("canceled")}` }]} />
      {shown.length === 0 && <div className="mt-6"><Empty title="여기에 있는 주문이 없어요"><ButtonLink href="/seller" tone="line">판매자 홈으로</ButtonLink></Empty></div>}
      <ul className="mt-6 grid gap-5">
        {shown.map((order) => {
          const step = Number(marks[keyOf(order.id)] || 0);
          // 손님이 결제할 때 고른 수선 업체. 기록이 없는 예시 주문만 첫 업체로 보여 준다.
          const hemShops = [...new Set(order.lines.filter((line) => line.hemCutCm > 0).map((line) => repairs.find(({ id }) => id === line.id)?.shop ?? repairShops[0].name))];
          return (
            <li key={order.id} className={`rounded-2xl border-2 p-5 ${tab === "new" ? "border-ink" : "border-stone-300"}`}>
              <h2 className="flex flex-wrap items-center gap-2 text-xl font-black">{order.isSample ? "하린 님" : `${myName ?? "손님"} 님`} {tab === "sent" && <Tag tone="dark">{step >= 3 ? "도착했어요" : "가는 중"}</Tag>}</h2>
              <ul className="mt-3">{order.lines.map((line) => { const product = findProduct(line.productId); return product && <li key={line.id} className="flex items-center gap-4 border-t border-stone-200 py-2.5"><ProductPicture product={product} className="h-16 w-14 rounded-lg bg-[#f1efec] p-1" /><span className="min-w-0 flex-1 wrap-anywhere"><b className="block">{product.name}</b>{line.colorName}, {line.size}{line.hemCutCm > 0 && `, 밑단 ${line.hemCutCm}cm 줄이기`}</span><b>{line.quantity}벌</b></li>; })}</ul>
              {tab === "new" && <div className="mt-4 flex flex-wrap items-center justify-end gap-3">
                {hemShops.length > 0 && <span className="mr-auto">{hemShops.join(", ")}에서 줄인 뒤 보내요</span>}
                {isHeld(marks, order.id) ? <p className="w-full rounded-xl bg-sunlight px-4 py-3"><b>운영자가 이 주문을 확인하고 있어요</b><br />확인이 끝나면 보낼 수 있어요.</p> : step === 0 ? <Button onClick={() => mark(keyOf(order.id), "1")}>준비 시작하기</Button> : <Button onClick={() => { mark(keyOf(order.id), "2"); mark(`invoice:${keyOf(order.id)}`, String(Date.now()).slice(-10)); }}>{company}에 보내기</Button>}
              </div>}
              {tab === "new" && <CancelForm onCancel={(reason) => refuse(order, reason)} />}
              {tab === "canceled" && <p className="border-t border-stone-200 pt-3">{reasonOf(order) ? <><b>우리 가게가 취소했어요</b><br /><span className="whitespace-pre-line wrap-anywhere">{reasonOf(order)}</span></> : <b>손님이 취소했어요</b>}</p>}
              {tab === "sent" && <p className="mt-3 text-stone-600">{company}, 송장 번호 {marks[`invoice:${keyOf(order.id)}`]}</p>}
            </li>
          );
        })}
      </ul>
    </Page>
  );
}
export const SellerOrdersPage = () => SERVER ? <ServerOrders /> : <SellerGate><Orders /></SellerGate>;
