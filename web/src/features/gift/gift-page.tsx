"use client";
import { useState } from "react";
import { PriceLine, ProductPicture } from "@/features/catalog/product-card";
import { findProduct, useProducts } from "@/features/catalog/products";
import { salePrice, won } from "@/features/catalog/sample-products";
import { estimateBody, type Sex } from "@/features/fit/body";
import { bestFit } from "@/features/fit/fit-rules";
import { sizeSubject } from "@/features/fit/fit-words";
import { checkReceiver, emptyReceiver, ReceiverForm, type ReceiverErrors } from "@/features/checkout/receiver-form";
import { ClerkGift } from "@/features/clerk/clerk-face";
import { useLife } from "@/features/shell/life-store";
import { Page, Worn } from "@/features/shell/parts";
import { slotOf, useMyName, useShop } from "@/features/shell/shop-store";
import { Button, ButtonLink, Choices, Empty } from "@/features/shell/ui";

/** 사이즈를 몰라도 보내는 선물. 받는 사람이 자기 몸으로 고른다. */
export function GiftPage({ id }: { id: string }) {
  const { friends, gifts, put } = useLife();
  const from = useMyName() ?? "민준";
  const product = findProduct(id);
  const [to, setTo] = useState(friends[0]?.id ?? "link");
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState(false);
  if (!product) return <div className="wrap pt-10"><Empty title="없는 상품이에요"><ButtonLink href="/">홈으로 가기</ButtonLink></Empty></div>;
  const toName = friends.find((friend) => friend.id === to)?.member.name ?? "받는 분";
  if (sent) return <Page narrow title="선물을 보냈어요"><div className="flex items-center gap-5 rounded-2xl bg-sunlight p-5"><ProductPicture product={product} className="h-32 w-28 shrink-0" /><div className="min-w-0"><b className="block text-xl">{toName}</b><p>{product.name}</p>{message.trim() && <p className="mt-3 text-lg font-bold">{message.trim()}</p>}</div></div><div className="mt-6 flex justify-end gap-2"><ButtonLink href="/me/gifts" tone="line">선물 내역</ButtonLink><ButtonLink href="/">쇼핑 계속하기</ButtonLink></div></Page>;
  return (
    <Page narrow title="선물하기" back={{ href: `/products/${id}`, label: product.name }}>
      <div className="flex items-center gap-5 rounded-2xl bg-[#f1efec] p-4"><ProductPicture product={product} className="h-32 w-28" /><div><p className="text-stone-600">{product.brand}</p><b className="text-xl">{product.name}</b><PriceLine product={product} /></div></div>
      <div className="mt-7 grid gap-6">
        <Choices legend="받는 사람" value={to} onChange={setTo} options={[...friends.map((friend) => ({ value: friend.id, label: friend.member.name })), { value: "link", label: "주소 링크로 보내기" }]} />
        <label htmlFor="gift-message" className="font-bold">카드에 적을 말<textarea id="gift-message" maxLength={100} value={message} onChange={(event) => setMessage(event.target.value)} placeholder="요즘 감기에 걸렸던데 이거 입고 따뜻하게 다녀!" className="field mt-2 !h-24 py-3" /></label>
        <Button onClick={() => { put({ gifts: [{ id: crypto.randomUUID(), productId: id, from, to: toName, message: message.trim() || "선물이야!" }, ...gifts] }); setSent(true); window.scrollTo(0, 0); }}>{won(salePrice(product))} 결제하고 보내기</Button>
      </div>
    </Page>
  );
}

export function GiftOpenPage() {
  const { gifts, friends, put } = useLife();
  const products = useProducts();
  const [opened, setOpened] = useState(false);
  // 아직 받지 않은 선물을 하나 골라 다 받을 때까지 그 선물만 보여 준다.
  const [giftId] = useState(() => (gifts.find((item) => !item.size) ?? gifts[0])?.id ?? "sample");
  const gift = gifts.find((item) => item.id === giftId) ?? { id: "sample", productId: "knit", from: "민준", to: "도하", message: "요즘 감기에 걸렸던데 이거 입고 따뜻하게 다녀!" };
  const known = friends.find(({ member }) => member.name === gift.to)?.member.info;
  const [sex, setSex] = useState<Sex>(known?.sex ?? "female");
  const [height, setHeight] = useState(known?.heightCm ?? 163);
  const [weight, setWeight] = useState(known?.weightKg ?? 55);
  const product = findProduct(gift.productId)!;
  const [pickedId, setPickedId] = useState<string | null>(null);
  const [isAddressStep, setIsAddressStep] = useState(false);
  const [receiver, setReceiver] = useState({ ...emptyReceiver, name: gift.to === "받는 분" ? "" : gift.to });
  const [errors, setErrors] = useState<ReceiverErrors>({});
  if (gift.size) {
    const received = findProduct(gift.receivedId ?? gift.productId)!;
    return <Page narrow title="선물 받기 완료"><div className="flex items-center gap-5 rounded-2xl bg-sunlight p-5"><ProductPicture product={received} className="h-32 w-28 shrink-0" /><div><b className="block text-xl">{received.name}</b><p className="text-lg">{gift.size}</p><p className="mt-2 font-bold">배송 준비 중</p>{gift.receiver && <p>{gift.receiver.address} {gift.receiver.addressDetail}</p>}</div></div><div className="mt-6 flex justify-end"><ButtonLink href="/">쇼핑 계속하기</ButtonLink></div></Page>;
  }
  if (!opened) return (
    <div className="wrap max-w-lg pt-10">
      <h1 className="text-center text-2xl font-black">{gift.from} 님이 보낸 선물</h1>
      <article className="enter mt-6 overflow-hidden rounded-3xl border-2 border-stone-200 shadow-[0_10px_30px_rgb(0_0_0/0.08)]">
        <div className="grid justify-items-center bg-sun pt-8"><ClerkGift className="w-56" /></div>
        <p className="text-balance px-7 py-7 text-center text-xl font-bold leading-relaxed">{gift.message}</p>
        <div className="mx-6 flex items-center gap-4 border-t border-stone-200 py-5"><ProductPicture product={product} className="h-24 w-20 shrink-0 rounded-xl bg-[#f1efec] p-1.5" /><div><p className="text-stone-600">{product.brand}</p><b className="text-lg">{product.name}</b></div></div>
        <div className="px-6 pb-6"><Button className="w-full" onClick={() => { setOpened(true); window.scrollTo(0, 0); }}>선물 받기</Button></div>
      </article>
    </div>
  );
  const body = estimateBody({ sex, heightCm: height, weightKg: weight, age: 27 });
  const fitOf = (item: typeof product) => bestFit(body, item, "snug");
  const fits = fitOf(product).wearable;
  const others = products.filter((item) => item.id !== product.id && slotOf(item.sizes[0].kind) === slotOf(product.sizes[0].kind) && salePrice(item) <= salePrice(product) && fitOf(item).wearable).slice(0, 3);
  const picked = findProduct(pickedId ?? "") ?? (fits ? product : others[0]) ?? product;
  const fit = fitOf(picked);
  const slot = slotOf(picked.sizes[0].kind);
  const accept = () => {
    const found = checkReceiver(receiver);
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) { document.getElementById(`receiver-${first}`)?.focus(); return; }
    put({ gifts: [{ ...gift, size: fit.garment.size, receivedId: picked.id, receiver }, ...gifts.filter((item) => item.id !== gift.id)] });
    window.scrollTo(0, 0);
  };
  if (isAddressStep) return (
    <Page narrow title="배송지 입력">
      <div className="mb-8 flex items-center gap-5 rounded-2xl bg-[#f1efec] p-4"><ProductPicture product={picked} className="h-24 w-20 shrink-0" /><div><p className="text-stone-600">{picked.brand}</p><b className="text-xl">{picked.name}</b><p className="text-lg">{fit.garment.size}</p></div></div>
      <ReceiverForm value={receiver} errors={errors} hasSaved={false} onChange={setReceiver} />
      <div className="mt-8 flex justify-end gap-2"><Button tone="line" onClick={() => setIsAddressStep(false)}>이전</Button><Button onClick={accept}>선물 받기</Button></div>
    </Page>
  );
  return (
    <Page title={fits ? `${sizeSubject(fit.garment.size)} 맞아요` : "비슷한 옷 중에 골라 주세요"}>
      <div className="grid items-start gap-8 md:grid-cols-2">
        <Worn body={body} label="선물을 입은 모습" className="h-[clamp(360px,58vh,560px)] w-full rounded-2xl bg-sunlight py-4" outfit={{ [slot === "bottom" ? "top" : "bottom"]: { productId: slot === "bottom" ? "knit" : "slacks", size: "M", colorName: "", hemCutCm: 4 }, [slot]: { productId: picked.id, size: fit.garment.size, colorName: "", hemCutCm: fit.hemCutCm } }} />
        <div className="grid gap-5">
          <Choices legend="성별" value={sex} onChange={(value) => { setSex(value); setPickedId(null); }} options={[{ value: "female", label: "여성" }, { value: "male", label: "남성" }]} />
          {([["키", height, setHeight, 140, 200, "cm"], ["몸무게", weight, setWeight, 38, 120, "kg"]] as const).map(([label, value, change, min, max, unit]) => <label key={label} className="block font-bold"><span className="flex justify-between">{label}<output className="text-xl font-black">{value}{unit}</output></span><input type="range" aria-label={label} min={min} max={max} value={value} onChange={(event) => { change(Number(event.target.value)); setPickedId(null); }} className="h-11 w-full accent-ink" /></label>)}
          <ul className="grid grid-cols-4 gap-2">{[product, ...others].map((item) => <li key={item.id}><button type="button" aria-label={item.name} aria-pressed={item.id === picked.id} disabled={!fitOf(item).wearable} onClick={() => setPickedId(item.id)} className="w-full rounded-xl border-2 border-stone-200 bg-[#f1efec] p-1.5 aria-pressed:border-ink disabled:opacity-35"><ProductPicture product={item} className="h-24 w-full" /></button></li>)}</ul>
          <p className="text-lg"><b>{picked.name}</b> {fit.garment.size}</p>
          <Button disabled={!fit.wearable} onClick={() => { setIsAddressStep(true); window.scrollTo(0, 0); }}>이 옷으로 받기</Button>
        </div>
      </div>
    </Page>
  );
}
