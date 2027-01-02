"use client";
import { Check, Minus, Plus, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { CartItem, CartItemChange } from "@/api/contract";
import { useAddToCart, useCart, useChangeCart } from "@/api/queries";
import { amountOf, leftIfOver, priceOf } from "@/features/cart/cart-rules";
import { won } from "@/features/catalog/sample-products";
import { BoxLoading, LoadFailed } from "@/features/shell/loading";
import { usePlace } from "@/features/shell/place";
import { useMyName, useShop } from "@/features/shell/shop-store";
import { Amounts, cardStyle, lineButton, PageTitle, pageStyle, partTitle, PhoneBar, quiet, sideStyle, sunButton } from "./order-parts";
import { Photo, ProductLink } from "./product-card";
import { TopBar } from "./shell";

const CheckBox = ({ label, checked, disabled, onChange }: { label: string; checked: boolean; disabled?: boolean; onChange: (checked: boolean) => void }) => (
  <label className="-ml-2.25 grid size-11 shrink-0 cursor-pointer place-items-center rounded-full has-focus-visible:outline-2 has-disabled:cursor-default">
    <input type="checkbox" checked={checked} disabled={disabled} aria-label={label} onChange={(event) => onChange(event.target.checked)} className="peer sr-only" />
    <span aria-hidden className="grid size-6.5 place-items-center rounded-full border border-[#8b847c] text-transparent peer-checked:border-ink peer-checked:bg-ink peer-checked:text-sun peer-disabled:border-[#d8d2cc] peer-disabled:bg-[#e6e1dd]"><Check size={17} strokeWidth={3} /></span>
  </label>
);

/** 받침이 있으면 "을", 없으면 "를". 한글로 끝나지 않으면 읽는 법을 몰라 둘 다 적는다. */
const withObject = (name: string) => { const code = name.charCodeAt(name.length - 1) - 0xac00; return `${name}${code < 0 || code > 11171 ? "을(를)" : code % 28 ? "을" : "를"}`; };
const isGone = (line: CartItem) => line.left === 0;

function Line({ line, left, onChange, onRemove }: { line: CartItem; /** 남은 것보다 많이 담았을 때 남은 수 */ left: number | null; onChange: (change: CartItemChange) => void; onRemove: () => void }) {
  const { product, quantity } = line;
  const gone = isGone(line);
  const step = (name: string, by: number, icon: React.ReactNode, disabled: boolean) => <button type="button" aria-label={`${product.name} ${name}`} disabled={disabled} onClick={() => onChange({ quantity: quantity + by })} className="grid size-11 place-items-center rounded-[10px] hover:bg-ink/6 disabled:cursor-default disabled:bg-transparent disabled:text-[#a8a19a]">{icon}</button>;
  return (
    <li className="relative flex border-b border-ink/12 py-5 lg:items-center">
      <CheckBox label={`${product.name} 고르기`} checked={line.checked && !gone} disabled={gone} onChange={(checked) => onChange({ checked })} />
      <ProductLink product={product} className={`ml-2.25 block shrink-0 lg:ml-6.25 ${gone ? "opacity-45" : ""}`}><Photo product={product} color={product.colors.find(({ name }) => name === line.colorName)} className="h-29 w-24" /></ProductLink>
      <div className="ml-2.5 flex min-w-0 flex-1 flex-col lg:ml-5 lg:flex-row lg:items-center">
        <div className="min-w-0 pr-8 pt-1 lg:flex-1 lg:pr-3 lg:pt-0">
          <ProductLink product={product} className={`block truncate font-bold hover:underline ${gone ? "font-medium! text-[#5c5650]" : ""}`}>{product.name}</ProductLink>
          <p className={quiet}>{line.colorName}, {line.size}</p>
          {line.hemCutCm > 0 && <p className="text-[15px]">밑단 {line.hemCutCm}cm 줄이기</p>}
          {left !== null && !gone && <p className="text-[15px] font-bold text-alert">{left}벌 남았어요</p>}
          {gone && <><p className="font-bold lg:hidden">품절됐어요</p><Link href={`/v2?tab=${product.kind === "outer" || product.kind === "top" ? product.kind : product.kind === "dress" ? "all&kind=dress" : `bottom&kind=${product.kind}`}`} className={`${lineButton} mt-1 h-11 px-4`}>비슷한 옷 찾기</Link></>}
        </div>
        {gone ? <p className="w-44 shrink-0 pl-5 font-bold max-lg:hidden">품절됐어요</p> : (
          // 좁은 휴대폰에서 자리가 모자라면 금액이 수량 아래로 내려간다.
          <div className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1.5 max-lg:pt-2 lg:mt-0 lg:shrink-0 lg:flex-nowrap lg:gap-0">
            <div role="group" aria-label={`${product.name} 수량`} className="flex h-11.5 items-center rounded-[14px] border border-[#8b847c]">
              {step("한 벌 줄이기", -1, <Minus size={16} />, quantity === 1)}<b aria-live="polite" className="w-5 text-center tabular-nums">{quantity}</b>{step("한 벌 늘리기", 1, <Plus size={16} />, line.left !== null && quantity >= line.left)}
            </div>
            <b className="ml-auto whitespace-nowrap text-[17px] tracking-[-0.02em] tabular-nums lg:w-28 lg:text-right lg:text-lg">{won(priceOf(line))}</b>
          </div>
        )}
        <button type="button" aria-label={`${product.name} 빼기`} onClick={onRemove} className="grid size-11 shrink-0 place-items-center rounded-full hover:bg-ink/6 max-lg:absolute max-lg:-right-3 max-lg:top-3 lg:ml-3 lg:-mr-1"><X size={18} /></button>
      </div>
    </li>
  );
}

const Empty = () => (
  <div className="flex flex-col items-center pt-35 text-center lg:pt-46">
    <h2 className="text-xl font-bold tracking-[-0.03em]">장바구니가 비어 있어요</h2>
    <p className={`mt-3 ${quiet}`}>어떤 옷을 찾는지 AI에게 말해보세요</p>
    <div className="mt-6 flex gap-2.5"><Link href="/v2/chat/new" className={`${sunButton} press flex h-13 items-center px-5.5 text-base!`}>AI에게 물어보기</Link><Link href="/v2?tab=all" className={`${lineButton} h-13 px-5.5`}>상품 보러 가기</Link></div>
  </div>
);

/** 뺀 옷을 알리고 되돌리게 한다. 목록이 밀리지 않게 화면 아래에 띄운다. 손이 가 있는 동안은 사라지지 않는다. */
function RemovedNotice({ line, onUndo, onHide }: { line: CartItem | null; onUndo: () => void; onHide: () => void }) {
  const [isHeld, setIsHeld] = useState(false);
  const hide = useRef(onHide);
  hide.current = onHide;
  useEffect(() => {
    if (!line || isHeld) return;
    const timer = window.setTimeout(() => hide.current(), 6000);
    return () => window.clearTimeout(timer);
  }, [line, isHeld]);
  return (
    <div role="status" className="pointer-events-none fixed inset-x-5 bottom-[calc(100px+env(safe-area-inset-bottom))] z-30 flex justify-center lg:bottom-8">
      {line && <div key={line.id} onPointerEnter={() => setIsHeld(true)} onPointerLeave={() => setIsHeld(false)} onFocus={() => setIsHeld(true)} onBlur={() => setIsHeld(false)}
        className="enter pointer-events-auto flex h-13 w-full max-w-105 items-center justify-between rounded-[14px] bg-ink pl-4 pr-2 text-white shadow-[0_12px_30px_#00000045]">
        <span className="truncate">{withObject(line.product.name)} 뺐어요</span>
        <button type="button" onClick={() => { setIsHeld(false); onUndo(); }} className="h-11 shrink-0 px-2.5 font-bold underline underline-offset-4">되돌리기</button>
      </div>}
    </div>
  );
}

/** 새 디자인의 장바구니. 명세는 docs/specs/web-v2.md의 "장바구니" */
export function CartPage() {
  usePlace();
  const router = useRouter();
  const myName = useMyName();
  const { data: cart, error, isPending, refetch } = useCart();
  const change = useChangeCart();
  const add = useAddToCart();
  const [removed, setRemoved] = useState<CartItem | null>(null);
  const [isLeaving, setIsLeaving] = useState(false);
  const update = (id: string, next: CartItemChange) => change.mutate({ id, change: next });
  const remove = (line: CartItem) => { setRemoved(line); change.mutate({ id: line.id, change: null }); };
  /** 뺀 옷을 다시 담는다. 담기는 한 벌씩이라 여러 벌이었으면 수를 맞춘다. */
  const undo = async () => {
    if (!removed) return;
    const { product, size, colorName, hemCutCm, quantity, checked } = removed;
    setRemoved(null);
    const { items } = await add.mutateAsync({ productId: product.id, size, colorName, hemCutCm });
    const back = items.find((item) => item.product.id === product.id && item.size === size && item.colorName === colorName && item.hemCutCm === hemCutCm);
    if (back && (quantity !== back.quantity || checked !== back.checked)) update(back.id, { quantity, checked });
  };

  const failed = change.error ?? add.error;
  const frame = (children: React.ReactNode) => <><TopBar title="장바구니" backTo="/v2" toLast hasCart={false} /><div className={`${pageStyle} max-lg:pb-36`}><PageTitle>장바구니</PageTitle>
    {failed && <p role="alert" className="mb-5 font-bold text-alert lg:mb-0 lg:mt-7">바꾸지 못했어요. {failed.message}</p>}
    {children}</div><RemovedNotice line={removed} onUndo={() => void undo()} onHide={() => setRemoved(null)} /></>;
  if (isPending) return frame(<BoxLoading className="mt-7 h-80" />);
  if (!cart) return frame(<div className="mt-7"><LoadFailed what="장바구니를" error={error} onRetry={() => void refetch()} /></div>);
  if (cart.length === 0) return frame(<Empty />);

  const onSale = cart.filter((line) => !isGone(line));
  const chosen = onSale.filter((line) => line.checked);
  const isOver = chosen.some((line) => leftIfOver(cart, line) !== null);
  const amount = amountOf(chosen);
  const brands = [...new Set(cart.map(({ product }) => product.brand))];
  const goOrder = async () => {
    setIsLeaving(true);
    try {
      // 담은 뒤에 품절된 옷은 고른 채로 남아 있을 수 있다. 주문에 들어가지 않게 먼저 뺀다.
      for (const { id } of cart.filter((line) => isGone(line) && line.checked)) await change.mutateAsync({ id, change: { checked: false } });
    } catch { setIsLeaving(false); return; }
    if (!myName) useShop.getState().set({ returnTo: "/v2/checkout" });
    router.push(myName ? "/v2/checkout" : "/login");
  };
  const orderButton = (label: string) => <button type="button" disabled={chosen.length === 0 || isOver || isLeaving} onClick={() => void goOrder()} className={`${sunButton} press h-14 w-full lg:h-15`}>{chosen.length === 0 ? "주문할 옷을 골라주세요" : isOver ? "남은 수만큼 줄여주세요" : myName ? label : "로그인하고 주문하기"}</button>;
  return frame(
    <div className={`${sideStyle} lg:mt-7`}>
      <div>
        <div className="flex items-center border-b border-ink">
          <CheckBox label="전체 선택" checked={onSale.length > 0 && chosen.length === onSale.length} disabled={onSale.length === 0} onChange={(checked) => { for (const line of onSale) if (line.checked !== checked) update(line.id, { checked }); }} />
          <span className="lg:ml-6.25">전체 선택 <span className={quiet}>{chosen.length}/{onSale.length}</span></span>
          <span aria-hidden className={`ml-auto flex max-lg:hidden ${quiet}`}><span className="w-27.5 text-center">수량</span><span className="mr-13.5 w-28 text-right">금액</span></span>
        </div>
        {brands.map((brand) => (
          <section key={brand} aria-label={brand}>
            <h2 className="pt-5 text-[15px] font-bold leading-5">{brand}</h2>
            <ul>{cart.filter(({ product }) => product.brand === brand).map((line) => <Line key={line.id} line={line} left={leftIfOver(cart, line)} onChange={(next) => update(line.id, next)} onRemove={() => remove(line)} />)}</ul>
          </section>
        ))}
      </div>
      <section aria-label="주문 금액" className={`mt-9 lg:sticky lg:top-6 lg:mt-0 ${cardStyle}`}>
        <h2 className={`${partTitle} mb-4 lg:hidden`}>주문 금액</h2>
        <Amounts {...amount} shipping={0} label="합계" />
        <div className="mt-5.5 max-lg:hidden">{orderButton(`${amount.count}벌 주문하기`)}</div>
        <p className={`mt-4 text-[15px] ${quiet}`}>{myName ? "쿠폰은 주문할 때 쓸 수 있어요" : "주문하려면 로그인해주세요. 담은 옷은 그대로 있어요"}</p>
      </section>
      <PhoneBar>{orderButton(`${won(amount.total)} 주문하기`)}</PhoneBar>
    </div>,
  );
}
