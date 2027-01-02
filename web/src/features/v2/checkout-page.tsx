"use client";
import { ArrowLeft, CircleAlert } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ApiError } from "@/api/client";
import type { PayWay, Receiver } from "@/api/contract";
import { useOrders, usePlaceOrder, useQuote, useRepairShops } from "@/api/queries";
import { ShopPick } from "@/features/care/care-page";
import { priceOf } from "@/features/cart/cart-rules";
import { won } from "@/features/catalog/sample-products";
import { payWays } from "@/features/checkout/order-rules";
import { checkReceiver, emptyReceiver, phoneShape, sampleReceiver } from "@/features/checkout/receiver-form";
import { BoxLoading, LoadFailed } from "@/features/shell/loading";
import { NoRealInfo } from "@/features/shell/no-real-info";
import { MemberOnly } from "@/features/shell/parts";
import { useMyName } from "@/features/shell/shop-store";
import { Amounts, cardStyle, lineButton, PageTitle, pageStyle, partTitle, PhoneBar, quiet, sideStyle, sunButton } from "./order-parts";
import { Picker } from "./picker";
import { Photo } from "./product-card";
import { backIfLast, TopBar } from "./shell";

const memos = ["문 앞에 놓아주세요", "경비실에 맡겨주세요", "직접 받을게요", "오기 전에 전화해주세요"];
const NO_COUPON = "none";

function ReceiverPart({ value, errors, onChange, onFill }: { value: Receiver; errors: Partial<Record<keyof Receiver, string>>; onChange: (value: Receiver) => void; onFill: () => void }) {
  const field = (key: keyof Receiver, label: string, hint: string, autoComplete: string, maxLength: number, className = "") => (
    <div className={className}>
      <label htmlFor={`receiver-${key}`} className="block text-[15px] font-medium leading-5">{label}</label>
      <input id={`receiver-${key}`} name={key} type={key === "phone" ? "tel" : "text"} autoComplete={autoComplete} placeholder={hint} maxLength={maxLength} value={value[key]} aria-invalid={!!errors[key]} aria-describedby={errors[key] ? `receiver-${key}-error` : undefined}
        onChange={(event) => onChange({ ...value, [key]: key === "phone" ? phoneShape(event.target.value) : event.target.value })} className="mt-2 h-13 w-full rounded-[14px] border border-[#8b847c] bg-white px-4 placeholder:text-[#5c5650] focus:border-ink focus:outline-1 focus:outline-ink aria-invalid:border-[#c4183c] aria-invalid:bg-[#fff5f6]" />
      {/* 기존 주문 화면과 같은 말을 쓰고 띄어쓰기와 마침표만 피그마에 맞춘다. */}
      {errors[key] && <p id={`receiver-${key}-error`} className="mt-2 flex items-center gap-1.5 text-[15px] font-medium leading-5 text-[#c4183c]"><CircleAlert size={18} />{errors[key].replace("적어 주세요.", "적어주세요")}</p>}
    </div>
  );
  return (
    <section aria-labelledby="receiver-title">
      <div className="flex h-11 items-center justify-between"><h2 id="receiver-title" className={partTitle}>배송지 정보</h2><button type="button" onClick={onFill} className={`${lineButton} h-11 px-4`}>기본 배송지 쓰기</button></div>
      <div className="mt-4 grid gap-4.5 lg:grid-cols-2 lg:gap-x-4">
        <div className="empty:hidden lg:col-span-2"><NoRealInfo>실제 이름, 전화번호, 주소는</NoRealInfo></div>
        {field("name", "받는 사람", "이름", "name", 20)}
        {field("phone", "휴대폰 번호", "010-0000-0000", "tel", 13)}
        {field("address", "주소", "주소", "street-address", 80, "lg:col-span-2")}
        {field("addressDetail", "자세한 주소", "동, 호수", "address-line2", 40)}
        <div><p className="mb-2 text-[15px] font-medium leading-5">배송 부탁</p><Picker up label="배송 부탁" value={value.memo} options={memos.map((memo) => ({ value: memo, label: memo }))} onPick={(memo) => onChange({ ...value, memo })} /></div>
      </div>
    </section>
  );
}

function Checkout() {
  const router = useRouter();
  const myName = useMyName() ?? "";
  const orders = useOrders();
  const shops = useRepairShops();
  const [receiver, setReceiver] = useState<Receiver>({ ...emptyReceiver, memo: memos[0] });
  const [triedOnce, setTriedOnce] = useState(false);
  const [payWay, setPayWay] = useState<PayWay>("card");
  /** 고르기 전에는 가장 많이 깎아 주는 쿠폰을 쓴다. */
  const [pickedCoupon, setPickedCoupon] = useState<string>();
  const [pickedShopId, setPickedShopId] = useState<string | null>(null);
  const repairShopId = pickedShopId ?? shops.data?.[0]?.id ?? null;
  // 쓸 수 있는 쿠폰은 금액을 한 번 받아야 안다.
  const first = useQuote({ couponId: null, repairShopId }, !shops.isPending);
  const best = first.data?.coupons.filter(({ usable }) => usable).sort((a, b) => b.minus - a.minus)[0]?.id;
  const coupon = pickedCoupon ?? best ?? NO_COUPON;
  const request = { couponId: coupon === NO_COUPON ? null : coupon, repairShopId };
  const { data: quote, error, isPlaceholderData, refetch } = useQuote(request, !!first.data);
  const order = usePlaceOrder();

  const frame = (children: React.ReactNode) => <><TopBar title="주문하기" backTo="/v2/cart" toLast hasCart={false} /><div className={`${pageStyle} max-lg:pb-36`}>
    <Link href="/v2/cart" onNavigate={backIfLast("/v2/cart")} className="press mb-6.5 inline-flex h-11 items-center gap-2 max-lg:hidden"><ArrowLeft size={20} />장바구니로 돌아가기</Link><PageTitle>주문하기</PageTitle>{children}</div></>;
  const broken = first.error ?? error;
  if (!quote && !broken) return frame(<BoxLoading className="h-96 lg:mt-7" />);
  if (!quote) return frame(<div className="lg:mt-7"><LoadFailed what="주문할 옷을" error={broken} onRetry={() => void (first.error ? first.refetch() : refetch())} /></div>);
  if (quote.items.length === 0 && !order.isPending && !order.isSuccess) return frame(<div className="flex flex-col items-center pt-35 text-center"><h2 className="text-xl font-bold tracking-[-0.03em]">주문할 옷이 없어요</h2><Link href="/v2/cart" className={`${lineButton} mt-6 h-13 px-5.5`}>장바구니 보기</Link></div>);

  const errors = triedOnce ? checkReceiver(receiver) : {};
  const refused = order.error instanceof ApiError && order.error.body.code === "OUT_OF_STOCK" ? order.error.body : null;
  const goneIds = (refused?.details as { itemIds?: string[] } | undefined)?.itemIds ?? [];
  const short = quote.items.filter(({ id }) => goneIds.includes(id));
  /** 다 팔린 것이 아니라 담은 수보다 적게 남았을 수도 있다. */
  const isAllGone = short.every(({ left }) => !left);
  const isBusy = order.isPending || order.isSuccess;
  const isStuck = isBusy || isPlaceholderData || !!refused;
  const fill = () => { const last = orders.data?.find((done) => done.receiver)?.receiver; setReceiver(last ? { ...last, memo: memos.includes(last.memo) ? last.memo : memos[0] } : { ...sampleReceiver, name: myName, memo: memos[0] }); };
  const pay = () => {
    const [firstWrong] = Object.keys(checkReceiver(receiver));
    setTriedOnce(true);
    if (firstWrong) { document.getElementById(`receiver-${firstWrong}`)?.focus(); return; }
    if (!isStuck) order.mutate({ ...request, receiver, payWay, expectedTotal: quote.total }, { onSuccess: ({ id }) => router.replace(`/v2/orders/${id}`) });
  };
  const payButton = <button type="submit" disabled={isStuck} className={`${sunButton} press h-14 w-full lg:h-15`}>{isBusy ? "결제하는 중" : `${won(quote.total)} 결제하기`}</button>;
  const coupons = quote.coupons.map(({ id, name, minus, usable }) => ({ value: id, label: name, note: usable ? `-${won(minus)}` : "쓸 수 없음", disabled: !usable }));
  return frame(
    // 휴대폰에서는 배송지, 쿠폰, 결제 방법, 옷, 금액의 차례이고 웹에서는 두 칸이라, 칸을 풀고 차례를 따로 정한다.
    <form noValidate onSubmit={(event) => { event.preventDefault(); pay(); }} className={`flex flex-col gap-10 lg:mt-7 ${sideStyle}`}>
      <div className="contents lg:block lg:space-y-12">
        <ReceiverPart value={receiver} errors={errors} onChange={setReceiver} onFill={fill} />
        <section aria-labelledby="items-title" className="max-lg:order-3">
          <div className="flex items-center lg:h-10.5 lg:border-b lg:border-ink lg:pb-4"><h2 id="items-title" className={`flex-1 ${partTitle}`}>주문할 옷</h2><span aria-hidden className={`flex max-lg:hidden ${quiet}`}><span className="w-25 text-center">수량</span><span className="w-42 text-right">금액</span></span></div>
          <ul className="max-lg:mt-5 max-lg:space-y-4.5">
            {quote.items.map((item) => (
              <li key={item.id} className="flex items-center lg:border-b lg:border-ink/12 lg:py-4">
                <Photo product={item.product} color={item.product.colors.find(({ name }) => name === item.colorName)} className="h-17 w-14 shrink-0 lg:h-21.75 lg:w-18" />
                <div className="ml-3.5 min-w-0 flex-1 lg:ml-5"><p className={`max-lg:hidden ${quiet}`}>{item.product.brand}</p><p className="truncate font-bold max-lg:font-medium">{item.product.name}</p><p className={quiet}>{item.colorName}, {item.size}{item.hemCutCm > 0 && `, 밑단 ${item.hemCutCm}cm 줄이기`}</p></div>
                <div className="flex shrink-0 flex-col-reverse text-right lg:flex-row lg:items-center"><span className={`max-lg:text-[#5c5650] lg:w-25 lg:text-center lg:font-medium`}>{!goneIds.includes(item.id) ? `${item.quantity}벌` : item.left ? `${item.left}벌 남음` : "품절"}</span><b className="tabular-nums max-lg:font-medium lg:w-42 lg:text-lg">{won(priceOf(item))}</b></div>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <div className="contents lg:block lg:space-y-8">
        <section aria-labelledby="coupon-title" className="max-lg:order-1"><h2 id="coupon-title" className={`mb-3.5 lg:mt-2.5 ${partTitle}`}>쿠폰</h2><Picker label="쿠폰" value={coupon} options={[...coupons, { value: NO_COUPON, label: coupons.some(({ disabled }) => !disabled) ? "쓰지 않기" : "쓸 수 있는 쿠폰이 없어요" }]} onPick={setPickedCoupon} /></section>
        {quote.hems > 0 && <div className="max-lg:order-1"><ShopPick shops={shops.data ?? []} value={repairShopId} onChange={setPickedShopId} /><p className={`mt-3 text-[15px] ${quiet}`}>수선한 옷은 교환과 반품이 안 돼요.</p></div>}
        <section aria-labelledby="pay-title" className="max-lg:order-2"><h2 id="pay-title" className={`mb-3.5 ${partTitle}`}>결제 방법</h2><div role="group" aria-labelledby="pay-title" className="grid grid-cols-3 gap-2">{(Object.keys(payWays) as PayWay[]).map((way) => <button key={way} type="button" aria-pressed={payWay === way} onClick={() => setPayWay(way)} className="h-14 rounded-[14px] border border-[#8b847c] font-medium hover:border-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white">{payWays[way]}</button>)}</div></section>
        <section aria-label="결제 금액" className={`max-lg:order-4 max-lg:-mt-5 max-lg:border-t max-lg:border-ink/12 max-lg:pt-5 lg:sticky lg:top-6 ${cardStyle}`}>
          {order.error && <div role="alert" className="mb-5 rounded-[14px] border border-ink p-4"><b className="block">{short.length > 0 ? `${short.map(({ product }) => product.name).join(", ")} ${isAllGone ? "품절" : "재고 부족"}` : "결제하지 못했어요"}</b><p>{!refused ? order.error.message : isAllGone ? "방금 다 팔려서 결제하지 않았어요." : "남은 수보다 많아서 결제하지 않았어요."}</p>{refused && <Link href="/v2/cart" className={`${lineButton} mt-3 h-11 w-full`}>장바구니에서 고치기</Link>}</div>}
          <h2 className={`${partTitle} mb-4 lg:hidden`}>결제 금액</h2>
          <div className={isPlaceholderData ? "opacity-50" : ""}><Amounts {...quote} label="결제할 금액" /></div>
          <div className="mt-5.5 max-lg:hidden">{payButton}</div>
        </section>
      </div>
      <PhoneBar>{payButton}</PhoneBar>
    </form>,
  );
}

/** 새 디자인의 주문하기. 명세는 docs/specs/web-v2.md의 "주문하기" */
export const CheckoutPage = () => <MemberOnly path="/v2/checkout">{() => <Checkout />}</MemberOnly>;
