"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ProductPicture } from "@/features/catalog/product-card";
import { findProduct } from "@/features/catalog/products";
import { salePrice, won } from "@/features/catalog/sample-products";
import { measureFit } from "@/features/fit/fit-rules";
import { useLife } from "@/features/shell/life-store";
import { MemberOnly, Page, Tag } from "@/features/shell/parts";
import { type Choice, slotOf, useShop } from "@/features/shell/shop-store";
import { Button, ButtonLink, Empty, Toggle } from "@/features/shell/ui";

/** 우리 쇼핑몰에서 산 옷만 되파는 중고. 저장된 치수로 중고도 입어 본다. */
export function UsedPage() {
  const router = useRouter();
  const { member, wear, set } = useShop();
  const { used, marks, mark, put } = useLife();
  const [onlyFit, setOnlyFit] = useState(false);
  const rows = used.map((item) => {
    const product = findProduct(item.choice.productId)!;
    return { item, product, fit: member && measureFit(member.body, product.sizes.find(({ size }) => size === item.choice.size)!, member.preference) };
  }).filter(({ fit }) => !onlyFit || fit?.wearable);
  return (
    <Page title={<><span className="mb-2 block text-base leading-none"><Tag tone="sun">중고</Tag></span>또껄룩</>} action={<ButtonLink href="/used/sell">내 옷 팔기</ButtonLink>}>
      {member && <Toggle label="내 몸에 맞는 옷만" checked={onlyFit} onChange={setOnlyFit} />}
      <ul className="mt-4 grid gap-4 sm:grid-cols-2">
        {rows.map(({ item, product, fit }) => (
          <li key={item.id} className="flex gap-4 rounded-2xl border-2 border-stone-200 p-4">
            <ProductPicture product={product} color={product.colors.find(({ name }) => name === item.choice.colorName)} className="h-40 w-30 shrink-0 rounded-xl bg-[#f1efec] p-2" />
            <div className="flex min-w-0 flex-1 flex-col">
              <h2 className="text-lg font-bold">{product.name} {item.choice.size}</h2><p className="text-stone-600">{item.mine ? "내가 파는 옷" : `${item.seller} 님`}, {item.note}</p>
              <p className="mt-1 text-xl font-black">{won(item.price)} <del className="text-sm font-normal text-stone-500">{won(salePrice(product))}</del></p>
              {fit && <span className="mt-1"><Tag tone={fit.wearable ? "dark" : "line"}>{fit.wearable ? "나에게 맞아요" : "내 사이즈가 아니에요"}</Tag></span>}
              <div className="mt-auto flex justify-end gap-2 pt-3">
                {item.mine ? <Button tone="line" className="!min-h-11" onClick={() => put({ used: used.filter(({ id }) => id !== item.id) })}>그만 팔기</Button> : <>
                  <Button tone="line" className="!min-h-11 !px-3.5" onClick={() => { if (member) { wear(slotOf(product.sizes[0].kind), item.choice); router.push("/closet"); } else { set({ returnTo: "/used" }); router.push("/join"); } }}>입어 보기</Button>
                  <Button className="!min-h-11 !px-3.5" disabled={!!marks[`used:${item.id}`]} onClick={() => mark(`used:${item.id}`, "yes")}>{marks[`used:${item.id}`] ? "샀어요" : "사기"}</Button></>}
              </div>
            </div>
          </li>
        ))}
      </ul>
    </Page>
  );
}

function Sell({ name }: { name: string }) {
  const router = useRouter();
  const { owned, orders } = useShop();
  const { used, put } = useLife();
  const bought = [...new Map([...orders.filter((order) => !order.isSample && !order.canceled).flatMap((order) => order.lines), ...owned].map((item) => [[item.productId, item.size, item.colorName, item.hemCutCm].join(), item as Choice])).values()];
  const [index, setIndex] = useState(0);
  const [price, setPrice] = useState("");
  const [note, setNote] = useState("");
  if (bought.length === 0) return <Page title="내 옷 팔기"><Empty title="되팔 옷이 없어요"><ButtonLink href="/">쇼핑 계속하기</ButtonLink></Empty></Page>;
  const suggested = Math.round((salePrice(findProduct(bought[index].productId)!) * 0.5) / 1000) * 1000;
  return (
    <Page narrow title="어떤 옷을 팔까요?" back={{ href: "/used", label: "또껄룩" }}>
      <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4">{bought.map((item, at) => { const product = findProduct(item.productId)!; return <li key={at}><button type="button" aria-pressed={index === at} onClick={() => setIndex(at)} className="w-full rounded-xl border-2 border-stone-200 p-2 aria-pressed:border-ink aria-pressed:bg-sunlight"><ProductPicture product={product} color={product.colors.find(({ name: color }) => color === item.colorName)} className="h-28 w-full" /><b className="block leading-tight">{product.name}</b>{item.size}</button></li>; })}</ul>
      <div className="mt-7 grid gap-5">
        <label htmlFor="used-price" className="font-bold">가격(원)<input id="used-price" inputMode="numeric" value={price} placeholder={suggested.toLocaleString()} onChange={(event) => setPrice(event.target.value.replace(/\D/g, "").slice(0, 7))} className="field mt-2" /></label>
        <label htmlFor="used-note" className="font-bold">옷 상태<input id="used-note" maxLength={30} value={note} onChange={(event) => setNote(event.target.value)} className="field mt-2" /></label>
        <Button disabled={!note.trim()} onClick={() => { const { productId, size, colorName, hemCutCm } = bought[index]; put({ used: [{ id: crypto.randomUUID(), choice: { productId, size, colorName, hemCutCm }, seller: name, price: Number(price) || suggested, note: note.trim(), mine: true }, ...used] }); router.push("/used"); }}>팔기 시작</Button>
      </div>
    </Page>
  );
}
export const UsedSellPage = () => <MemberOnly path="/used/sell">{(member) => <Sell name={member.name} />}</MemberOnly>;
