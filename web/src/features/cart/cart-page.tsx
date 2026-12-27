"use client";
import { ClerkEmptyBasket } from "@/features/clerk/clerk-face";
import { X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { HEM_PRICE } from "@/features/checkout/order-rules";
import { ProductPicture } from "@/features/catalog/product-card";
import { useCart, useChangeCart } from "@/api/queries";
import type { CartItem, CartItemChange } from "@/api/contract";
import { BoxLoading, LoadFailed } from "@/features/shell/loading";
import { won } from "@/features/catalog/sample-products";
import { bestFit, hemToSuggest, measureFit } from "@/features/fit/fit-rules";
import { problemOf } from "@/features/fit/fit-words";
import { useMyName, useShop } from "@/features/shell/shop-store";
import { Button, ButtonLink, Empty } from "@/features/shell/ui";

export function CartPage() {
  const member = useShop((state) => state.member);
  const myName = useMyName();
  const { data: cart, error, isPending, refetch } = useCart();
  const change = useChangeCart();
  const updateLine = (id: string, next: CartItemChange) => change.mutate({ id, change: next });
  const removeLine = (id: string) => change.mutate({ id, change: null });
  const router = useRouter();
  const goOrder = () => {
    if (!myName) useShop.getState().set({ returnTo: "/checkout" });
    router.push(myName ? "/checkout" : "/login");
  };

  if (isPending) return <div className="wrap pt-10"><h1 className="title mb-8">장바구니</h1><BoxLoading className="h-80" /></div>;
  if (!cart) return <div className="wrap pt-10"><LoadFailed what="장바구니를" error={error} onRetry={() => void refetch()} /></div>;
  if (cart.length === 0) return <div className="wrap pt-10"><h1 className="title mb-8">장바구니</h1><Empty picture={<ClerkEmptyBasket className="w-52 sm:w-60" />} title="아직 담은 옷이 없어요"><ButtonLink href="/">쇼핑 계속하기</ButtonLink></Empty></div>;

  const checked = cart.filter((line) => line.checked);
  const goods = checked.reduce((sum, line) => sum + line.product.salePrice * line.quantity, 0);
  const hems = checked.reduce((sum, line) => sum + (line.hemCutCm > 0 ? HEM_PRICE * line.quantity : 0), 0);
  // 수선만 다르게 두 줄 담은 같은 옷은 합쳐서 재고와 견준다.
  const sameCloth = (a: CartItem, b: CartItem) => a.product.id === b.product.id && a.size === b.size && a.colorName === b.colorName;
  const overOf = (line: CartItem) => {
    const asked = cart.filter((other) => sameCloth(line, other) && (other.checked || other === line)).reduce((sum, { quantity }) => sum + quantity, 0);
    return line.left !== null && asked > line.left ? { left: line.left } : null;
  };
  const isOver = checked.some(overOf);
  const brands = [...new Set(cart.map((line) => line.product.brand))];

  return (
    <div className="wrap pt-10">
      <h1 className="title">장바구니</h1>
      {change.error && <p role="alert" className="mt-4 rounded-xl border-2 border-alert px-4 py-3 font-bold">바꾸지 못했어요. {change.error.message}</p>}
      <div className="mt-7 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="grid gap-9">
          {brands.map((brand) => (
            <section key={brand}>
              <h2 className="border-b-2 border-ink pb-2 text-xl font-black">{brand}</h2>
              <ul>
                {cart.filter((line) => line.product.brand === brand).map((line) => {
                  const { product } = line;
                  const garment = product.sizes.find((item) => item.size === line.size)!;
                  const best = member && garment.kind === "pants" ? bestFit(member.body, product, member.preference) : null;
                  const forgotHem = best && best.garment.size === line.size && hemToSuggest(best) > 0 && line.hemCutCm === 0 ? best : null;
                  const fit = member && measureFit(member.body, garment, member.preference);
                  const over = overOf(line);
                  return (
                    <li key={line.id} className="flex gap-3 border-b border-stone-200 py-5 sm:gap-4">
                      <label className="grid size-11 shrink-0 place-items-center"><input id={`check-${line.id}`} type="checkbox" checked={line.checked} aria-label={`${product.name} 고르기`} onChange={(event) => updateLine(line.id, { checked: event.target.checked })} className="size-6 accent-ink" /></label>
                      <Link href={`/products/${product.id}`} aria-label={`${product.name} 보기`} className="hidden h-32 w-26 shrink-0 rounded-lg bg-[#f1efec] p-2 sm:block"><ProductPicture product={product} color={product.colors.find((color) => color.name === line.colorName)} className="size-full" /></Link>
                      <div className="min-w-0 flex-1">
                        <div className="flex justify-between gap-2">
                          <Link href={`/products/${product.id}`} className="text-lg font-bold hover:underline">{product.name}</Link>
                          <button type="button" aria-label={`${product.name} 빼기`} onClick={() => removeLine(line.id)} className="-mr-2 -mt-2 grid size-11 shrink-0 place-items-center rounded-full hover:bg-stone-100"><X size={20} /></button>
                        </div>
                        <p className="text-stone-700">{line.colorName}, {line.size}</p>
                        {line.hemCutCm > 0 && <p className="font-bold">밑단 {line.hemCutCm}cm 줄이기 +{won(HEM_PRICE)}</p>}
                        {forgotHem && <p className="mt-2 rounded-lg bg-sunlight px-3 py-2">{forgotHem.tooLongCm}cm 길어요. <button type="button" className="min-h-8 font-bold underline underline-offset-4" onClick={() => updateLine(line.id, { hemCutCm: forgotHem.hemCutCm })}>{forgotHem.tooLongCm > forgotHem.hemCutCm && `${forgotHem.hemCutCm}cm `}줄여서 받기</button></p>}
                        {fit?.known && !fit.wearable && <p className="mt-2 rounded-lg bg-sunlight px-3 py-2">{line.size} 사이즈는 {problemOf(fit)}. <Link href={`/products/${product.id}`} className="inline-flex min-h-8 items-center font-bold underline underline-offset-4">다시 고르기</Link></p>}
                        {over && <p className="mt-1 font-bold text-alert">{over.left === 0 ? "품절" : `${over.left}벌 남음`}</p>}
                        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center">
                            <button type="button" className="stepper" aria-label={`${product.name} 한 벌 빼기`} disabled={line.quantity === 1} onClick={() => updateLine(line.id, { quantity: line.quantity - 1 })}>−</button>
                            <b className="w-11 text-center text-lg">{line.quantity}</b>
                            <button type="button" className="stepper" aria-label={`${product.name} 한 벌 더하기`} onClick={() => updateLine(line.id, { quantity: line.quantity + 1 })}>+</button>
                          </div>
                          <b className="text-xl">{won((product.salePrice + (line.hemCutCm > 0 ? HEM_PRICE : 0)) * line.quantity)}</b>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>
        <aside className="rounded-2xl border-2 border-ink p-6 text-lg lg:sticky lg:top-6">
          <dl className="grid gap-3">
            <div className="flex justify-between"><dt>상품 {checked.reduce((sum, line) => sum + line.quantity, 0)}벌</dt><dd>{won(goods)}</dd></div>
            <div className="flex justify-between"><dt>밑단 수선</dt><dd>{won(hems)}</dd></div>
            <div className="flex justify-between"><dt>배송비</dt><dd>0원</dd></div>
            <div className="mt-2 flex items-baseline justify-between border-t border-stone-300 pt-4 font-black"><dt>결제할 금액</dt><dd className="text-2xl">{won(goods + hems)}</dd></div>
          </dl>
          {hems > 0 && <p className="mt-4 text-base text-stone-700">수선한 옷은 교환과 반품이 안 돼요.</p>}
          <Button className="mt-5 w-full" disabled={checked.length === 0 || isOver} onClick={goOrder}>주문하기</Button>
        </aside>
      </div>
    </div>
  );
}
