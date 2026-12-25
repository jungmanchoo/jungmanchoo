"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ApiError } from "@/api/client";
import type { PayWay, Receiver } from "@/api/contract";
import { usePlaceOrder, useQuote } from "@/api/queries";
import { ShopPick } from "@/features/care/care-page";
import { ProductPicture } from "@/features/catalog/product-card";
import { won } from "@/features/catalog/sample-products";
import { useLife } from "@/features/shell/life-store";
import { BoxLoading, LoadFailed } from "@/features/shell/loading";
import { useShop } from "@/features/shell/shop-store";
import { Button, ButtonLink, Choices, Empty } from "@/features/shell/ui";
import { AmountList } from "./amount-list";
import { CouponPicker } from "./coupon-picker";
import { payWays, repairShops } from "./order-rules";
import { checkReceiver, emptyReceiver, ReceiverForm } from "./receiver-form";

export function CheckoutPage() {
  const router = useRouter();
  const { marks, mark } = useLife();
  const lastReceiver = useShop((state) => state.orders.find((order) => order.receiver)?.receiver);
  const [receiver, setReceiver] = useState<Receiver>(() => {
    const last = lastReceiver ?? emptyReceiver;
    // 결제 정보에서 주소를 바꿨으면 그 주소를 쓴다.
    return marks.address && marks.address !== last.address ? { ...last, address: marks.address, addressDetail: "" } : last;
  });
  const [triedOnce, setTriedOnce] = useState(false);
  const [couponId, setCouponId] = useState<string | null>(null);
  const [repairShopId, setRepairShopId] = useState(repairShops[0].id);
  const payWay = (marks.payWay || "card") as PayWay;
  const request = { couponId, repairShopId };
  const { data: quote, error, isPending, isPlaceholderData, refetch } = useQuote(request);
  const order = usePlaceOrder();

  if (isPending) return <div className="wrap pt-10"><h1 className="title mb-7">주문하기</h1><BoxLoading className="h-96" /></div>;
  if (!quote) return <div className="wrap pt-10"><LoadFailed what="주문할 옷을" error={error} onRetry={() => void refetch()} /></div>;
  if (quote.items.length === 0 && !order.isPending && !order.isSuccess) return <div className="wrap pt-10"><Empty title="주문할 옷이 없어요"><ButtonLink href="/cart">장바구니 보기</ButtonLink></Empty></div>;

  const errors = triedOnce ? checkReceiver(receiver) : {};
  const isSoldOut = order.error instanceof ApiError && order.error.body.code === "OUT_OF_STOCK";
  const isBusy = order.isPending || order.isSuccess;
  const pay = () => {
    const [firstWrong] = Object.keys(checkReceiver(receiver));
    setTriedOnce(true);
    if (firstWrong) { document.getElementById(`receiver-${firstWrong}`)?.focus(); return; }
    if (!isBusy) order.mutate({ ...request, receiver, payWay, expectedTotal: quote.total }, { onSuccess: ({ id }) => { mark("address", receiver.address); router.replace(`/orders/${id}`); } });
  };
  return (
    <div className="wrap pt-10">
      <h1 className="title">주문하기</h1>
      <form noValidate onSubmit={(event) => { event.preventDefault(); pay(); }} className="mt-7 grid items-start gap-9 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="grid gap-9">
          <ReceiverForm value={receiver} errors={errors} onChange={setReceiver} />
          {quote.hems > 0 && <ShopPick value={repairShopId} onChange={setRepairShopId} />}
          <CouponPicker coupons={quote.coupons} value={couponId} onChange={setCouponId} />
          <Choices legend="결제 방법" value={payWay} onChange={(value) => mark("payWay", value)} options={(Object.keys(payWays) as PayWay[]).map((value) => ({ value, label: payWays[value] }))} />
        </div>
        <aside className="rounded-2xl border-2 border-ink p-6 text-lg lg:sticky lg:top-6">
          <ul className="mb-4 grid gap-3 border-b border-stone-300 pb-4">
            {quote.items.map((item) => (
              <li key={item.id} className="flex items-center gap-3 text-base">
                <ProductPicture product={item.product} color={item.product.colors.find(({ name }) => name === item.colorName)} className="h-16 w-13 shrink-0 rounded-lg bg-[#f1efec] p-1" />
                <span className="min-w-0 flex-1"><b className="block">{item.product.name}</b>{item.colorName}, {item.size}{item.hemCutCm > 0 && `, ${item.hemCutCm}cm 줄임`}</span><span className="whitespace-nowrap">{item.quantity}벌</span>
              </li>
            ))}
          </ul>
          <div className={isPlaceholderData ? "opacity-50" : ""}><AmountList {...quote} label="결제할 금액" /></div>
          {quote.hems > 0 && <p className="mt-3 text-base">수선한 옷은 교환과 반품이 안 돼요.</p>}
          {order.error && <div role="alert" className="mt-4 rounded-xl border-2 border-alert px-4 py-3 text-base font-bold">{order.error.message}{isSoldOut && <ButtonLink href="/cart" tone="line" className="mt-3 w-full">장바구니에서 고치기</ButtonLink>}</div>}
          <Button type="submit" className="mt-5 w-full" disabled={isBusy || isPlaceholderData}>{isBusy ? "결제하는 중" : `${won(quote.total)} 결제하기`}</Button>
        </aside>
      </form>
    </div>
  );
}
