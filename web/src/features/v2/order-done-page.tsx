"use client";
import { Check } from "lucide-react";
import { useOrder } from "@/api/queries";
import { won } from "@/features/catalog/sample-products";
import { payWays } from "@/features/checkout/order-rules";
import { BoxLoading, LoadFailed } from "@/features/shell/loading";
import { MemberOnly } from "@/features/shell/parts";
import { tellUnready } from "./notice";
import { Amounts, lineButton, pageStyle, partTitle, quiet } from "./order-parts";
import { Photo } from "./product-card";
import { TopBar } from "./shell";

function OrderDone({ id }: { id: string }) {
  const { data: order, error, isPending, refetch } = useOrder(id);
  const frame = (children: React.ReactNode) => <><TopBar title="주문 완료" /><div className={`${pageStyle} pb-16`}><div className="mx-auto max-w-190">{children}</div></div></>;
  if (isPending) return frame(<BoxLoading className="h-96" />);
  if (!order) return frame(<LoadFailed what="주문을" error={error} onRetry={() => void refetch()} />);
  const { receiver } = order;
  return frame(
    <>
      <div className="text-center">
        <span aria-hidden className="pop mx-auto grid size-16 place-items-center rounded-full bg-ink text-white"><Check size={30} strokeWidth={2.2} /></span>
        <h2 className="mt-3.5 text-[27px] font-bold leading-10 tracking-[-0.04em] lg:text-[32px]">주문이 끝났어요</h2>
        <p className={`mt-4 ${quiet}`}>주문번호 <b className="tabular-nums">{order.orderNumber}</b></p>
      </div>
      <section aria-labelledby="ordered-title" className="mt-9.5">
        <h2 id="ordered-title" className={partTitle}>주문한 옷</h2>
        {order.shipments.map(({ id: shipmentId, brand, itemIds }) => (
          <section key={shipmentId} aria-label={brand}>
            <h3 className="border-b border-ink pb-3.5 pt-4.5 text-[15px] font-bold leading-5">{brand}</h3>
            <ul>{order.items.filter((item) => itemIds.includes(item.id)).map((item) => (
              <li key={item.id} className="flex items-center border-b border-ink/12 py-4">
                <Photo product={item.product} color={item.color} className="h-25 w-21 shrink-0" />
                <div className="ml-4 min-w-0 flex-1"><p className="truncate font-medium">{item.name}</p><p className={quiet}>{item.color.name}, {item.size}, {item.quantity}벌{item.hemCutCm > 0 && `, 밑단 ${item.hemCutCm}cm 줄이기`}</p></div>
                <b className="shrink-0 tabular-nums">{won(item.price * item.quantity)}</b>
              </li>
            ))}</ul>
          </section>
        ))}
      </section>
      <div className="mt-9 grid gap-9 lg:grid-cols-2 lg:gap-12">
        {receiver && <section aria-labelledby="receiver-title"><h2 id="receiver-title" className={`mb-4 ${partTitle}`}>받는 곳</h2><div className="space-y-1 wrap-anywhere"><p>{receiver.name}, {receiver.phone}</p><p>{receiver.address}{receiver.addressDetail && `, ${receiver.addressDetail}`}</p>{receiver.memo && <p>{receiver.memo}</p>}</div></section>}
        <section aria-labelledby="paid-title"><h2 id="paid-title" className={`mb-4 ${partTitle}`}>결제 금액</h2><Amounts plain {...order} label={`${payWays[order.payWay]}로 결제`} /></section>
      </div>
      {/* 임시: 새 주문 내역 화면을 만들면 잇는다. */}
      <div className="mt-9 text-center"><button type="button" onClick={() => tellUnready("주문 내역은")} className={`${lineButton} h-13 px-6 max-lg:w-full`}>주문 내역 보기</button></div>
    </>,
  );
}

/** 새 디자인의 주문 완료. 주문마다 주소가 있어서 새로고침해도 남고 다시 주문되지 않는다. */
export const OrderDonePage = ({ id }: { id: string }) => <MemberOnly path={`/v2/orders/${id}`}>{() => <OrderDone id={id} />}</MemberOnly>;
