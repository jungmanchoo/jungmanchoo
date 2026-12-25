"use client";
import { Check } from "lucide-react";
import { useOrder } from "@/api/queries";
import { SERVER } from "@/api/server";
import { MemberOnly } from "@/features/shell/parts";
import { ProductPicture } from "@/features/catalog/product-card";
import { won } from "@/features/catalog/sample-products";
import { BoxLoading, LoadFailed } from "@/features/shell/loading";
import { ButtonLink } from "@/features/shell/ui";
import { AmountList } from "./amount-list";
import { payWays } from "./order-rules";

/** 주문마다 주소가 있어서 새로 고쳐도 남고, 다시 주문되지 않는다. */
function OrderDone({ id }: { id: string }) {
  const { data: order, error, isPending, refetch } = useOrder(id);
  if (isPending) return <div className="wrap max-w-3xl pt-14"><BoxLoading className="h-96" /></div>;
  if (!order) return <div className="wrap max-w-3xl pt-14"><LoadFailed what="주문을" error={error} onRetry={() => void refetch()} /></div>;
  const { receiver } = order;
  return (
    <div className="wrap max-w-3xl pt-12">
      <div className="text-center">
        <span className="pop mx-auto grid size-20 place-items-center rounded-full bg-ink text-sun"><Check size={44} strokeWidth={3} /></span>
        <h1 className="title mt-6">주문이 끝났어요</h1>
        <p className="mt-3 text-lg">주문번호 <b className="tabular-nums">{order.orderNumber}</b></p>
        {!SERVER && <p className="mt-1 text-lg">산 옷은 옷장에 넣어 두었어요.</p>}
      </div>
      {order.shipments.map(({ id: shipmentId, brand, itemIds }) => <section key={shipmentId} aria-label={brand} className="mt-9">
      {order.shipments.length > 1 && <h2 className="mb-2 text-lg font-black">{brand}에서 따로 보내요</h2>}
      <ul className="border-t-2 border-ink">
        {order.items.filter((item) => itemIds.includes(item.id)).map((item) => (
          <li key={item.id} className="flex items-center gap-4 border-b border-stone-200 py-4">
            <ProductPicture product={item.product} color={item.color} className="h-24 w-20 shrink-0 rounded-lg bg-[#f1efec] p-1.5" />
            <span className="min-w-0 flex-1"><b className="block text-lg">{item.name}</b>{item.color.name}, {item.size}, {item.quantity}벌{item.hemCutCm > 0 && <span className="block">밑단 {item.hemCutCm}cm 줄이기</span>}</span>
            <b className="whitespace-nowrap">{won(item.price * item.quantity)}</b>
          </li>
        ))}
      </ul>
      </section>)}
      <div className="mt-6 grid gap-8 text-lg sm:grid-cols-2">
        {receiver && <div><h2 className="mb-2 font-black">받는 곳</h2><p>{receiver.name}, {receiver.phone}</p><p>{receiver.address} {receiver.addressDetail}</p>{receiver.memo && <p className="mt-1 text-stone-600">{receiver.memo}</p>}</div>}
        <div><AmountList {...order} label={`${payWays[order.payWay]}로 결제`} /></div>
      </div>
      <div className="mt-6 flex flex-wrap justify-end gap-3"><ButtonLink href="/me/orders" tone="line">주문 내역</ButtonLink>{!SERVER && <ButtonLink href="/closet">옷장 보기</ButtonLink>}</div>
    </div>
  );
}

export const OrderDonePage = ({ id }: { id: string }) => <MemberOnly path={`/orders/${id}`}>{() => <OrderDone id={id} />}</MemberOnly>;
