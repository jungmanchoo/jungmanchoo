"use client";
import { ChevronRight, Globe, Images, Shirt } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { SERVER } from "@/api/server";
import { ProductPicture } from "@/features/catalog/product-card";
import { allProducts } from "@/features/catalog/products";
import { won } from "@/features/catalog/sample-products";
import { useShop } from "@/features/shell/shop-store";
import { Button, ButtonLink } from "@/features/shell/ui";
import { shipKey, useLife } from "@/features/shell/life-store";
import { useOwnOrders } from "./orders-page";
import { isModelFailed, PracticeListings } from "./listing-table";
import { ServerSellerHome } from "./server-seller-home";
import { PayoutDetail } from "./payout-detail";
import { payoutAmount, sampleApplicants } from "./sample-seller-data";
import type { ShopDocument } from "./seller-types";
import { LOW_STOCK, stockCells } from "./stock";
import { ownPayout, splitPayout, useWork } from "./work-store";

const documents: { key: ShopDocument; label: string }[] = [
  { key: "business", label: "사업자등록증" }, { key: "account", label: "정산 받을 계좌" }, { key: "address", label: "반품 받을 주소" },
];

const plain = (name: string) => name.replace(/\s/g, "").toLowerCase();
/** 가게를 이름으로 구분하므로, 이미 있거나 입점을 신청한 가게의 이름은 쓸 수 없다. */
const isTaken = (name: string) =>
  [...allProducts().map(({ brand }) => brand), ...useWork.getState().listings.map(({ shopName }) => shopName), ...sampleApplicants.map((applicant) => applicant.name)].some((other) => plain(other) === plain(name));

/** onDone은 확인을 기다리는 동안 신청을 고칠 때만 있다. */
function ShopForm({ onDone }: { onDone?: () => void }) {
  const { shop, setShop } = useWork();
  const [name, setName] = useState(shop?.name ?? "");
  const [added, setAdded] = useState<ShopDocument[]>(shop?.documents ?? []);
  const taken = name.trim() !== "" && isTaken(name);
  const left = (name.trim() && !taken ? 0 : 1) + documents.length - added.length;
  return (
    <div className="wrap max-w-3xl pt-10">
      <h1 className="title">{left > 0 ? "이것만 채우면 신청할 수 있어요" : "이제 신청할 수 있어요"}</h1>
      <label htmlFor="shop-name" className="mt-8 block font-bold">가게 이름<input id="shop-name" value={name} maxLength={16} onChange={(event) => setName(event.target.value)} aria-invalid={taken} className="field mt-2" /></label>
      {taken && <p role="alert" className="error">이미 있는 가게 이름이에요. 다른 이름을 적어 주세요.</p>}
      <ul className="mt-6 grid gap-3">
        {documents.map(({ key, label }) => {
          const done = added.includes(key);
          return (
            <li key={key} className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 px-5 py-3 ${done ? "border-stone-300" : "border-ink bg-sunlight"}`}>
              <b className="text-lg">{label}</b>
              {done ? <button type="button" className="min-h-11 underline underline-offset-4" onClick={() => setAdded(added.filter((item) => item !== key))}>넣었어요. 빼기</button>
                : <Button tone="line" onClick={() => setAdded([...added, key])}>등록하기</Button>}
            </li>
          );
        })}
      </ul>
      <div className="mt-8 flex flex-wrap justify-end gap-3">
        {onDone && <Button tone="line" onClick={onDone}>그만두기</Button>}
        <Button disabled={left > 0} onClick={() => { setShop({ name: name.trim(), documents: added, status: "review" }); onDone?.(); }}>{onDone ? "고치기" : "입점 신청하기"}</Button>
      </div>
    </div>
  );
}

export const SellerHomePage = () => (SERVER ? <ServerSellerHome /> : <PracticeHome />);

function PracticeHome() {
  const router = useRouter();
  const { shop, listings, batch, paidOwn, returns, questions, setEditing } = useWork();
  const orders = useShop((state) => state.orders);
  const marks = useLife((state) => state.marks);
  const ordersToSend = useOwnOrders().filter(({ id, canceled, refused }) => !canceled && !refused?.some(({ brand }) => brand === shop?.name) && Number(marks[shipKey(id, shop?.name ?? "")] || 0) < 2).length;
  const [openId, setOpenId] = useState<string | null>(null);
  const [isFixing, setIsFixing] = useState(false);
  if (!shop) return <ShopForm />;
  if (shop.status === "review" && isFixing) return <ShopForm onDone={() => setIsFixing(false)} />;
  if (shop.status === "review") {
    return (
      <div className="wrap max-w-3xl pt-14 text-center">
        <h1 className="title">{shop.name}의 신청을 확인하고 있어요</h1>
        <p className="mt-3 text-lg">승인되면 바로 옷을 올릴 수 있어요.</p>
        <Button tone="line" className="mt-6" onClick={() => setIsFixing(true)}>신청한 내용 고치기</Button>
        <div className="mt-8 rounded-2xl bg-sunlight p-6"><p className="mb-4">운영자가 되어 직접 승인해 볼 수 있어요.</p><ButtonLink href="/ops">운영자 화면에서 승인하기</ButtonLink></div>
      </div>
    );
  }

  const mine = listings.filter((listing) => listing.shopName === shop.name);
  const toFix = mine.filter((listing) => listing.status === "fix");
  const low = mine.filter((listing) => listing.status === "selling").flatMap((listing) => {
    const cell = stockCells(listing, orders, returns).reduce((least, next) => (next.left < least.left ? next : least));
    return cell.left <= LOW_STOCK ? [{ listing, cell }] : [];
  });
  const failed = mine.filter(({ id }) => isModelFailed(id, marks));
  const askedReturns = returns.filter((item) => item.status === "asked" && mine.some((listing) => listing.id === item.line.productId));
  const openQuestions = questions.filter((item) => !item.answer && mine.some((listing) => listing.id === item.productId));
  const { sent, next } = splitPayout(ownPayout(shop, orders, listings, returns), paidOwn);
  const payout = next!;
  const todoCount = (ordersToSend > 0 ? 1 : 0) + toFix.length + failed.length + low.length + (askedReturns.length > 0 ? 1 : 0) + (openQuestions.length > 0 ? 1 : 0) + (batch.length > 0 ? 1 : 0);
  const todo = "flex w-full items-center gap-4 rounded-xl border-2 border-ink bg-sunlight px-5 py-3 text-left hover:bg-sun";
  const showStock = (id: string) => {
    setOpenId(id);
    requestAnimationFrame(() => document.getElementById(`listing-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }));
  };

  return (
    <div className="wrap max-w-5xl pt-10">
      <h1 className="title">{todoCount > 0 ? `지금 할 일 ${todoCount}개` : mine.length > 0 ? "지금 할 일은 없어요" : "첫 옷을 올려 볼까요?"}</h1>
      {todoCount > 0 && (
        <ul className="mt-6 grid gap-3">
          {toFix.map((listing) => (
            <li key={listing.id}>
              <button type="button" onClick={() => { setEditing({ ...listing.draft, confirmed: [] }); router.push("/seller/new"); }} className={todo}>
                <span className="h-20 w-16 shrink-0"><ProductPicture product={listing.product} className="size-full" /></span>
                <span className="flex-1"><b className="block text-lg">{listing.product.name}, 고쳐 달라는 요청이 왔어요</b>{listing.risk}</span><ChevronRight />
              </button>
            </li>
          ))}
          {ordersToSend > 0 && <li><Link href="/seller/orders" className={todo}><span className="flex-1"><b className="block text-lg">보낼 주문 {ordersToSend}건이 있어요</b>준비하고 택배사에 보내 주세요.</span><ChevronRight /></Link></li>}
          {askedReturns.length > 0 && (
            <li><Link href="/seller/returns" className={todo}><span className="flex-1"><b className="block text-lg">반품 신청 {askedReturns.length}건이 왔어요</b>받을지만 정하면 돼요.</span><ChevronRight /></Link></li>
          )}
          {openQuestions.length > 0 && (
            <li><Link href="/seller/questions" className={todo}><span className="flex-1"><b className="block text-lg">{openQuestions.length === 1 ? `손님 ${openQuestions[0].count}명이 같은 것을 물었어요` : `답할 질문 ${openQuestions.length}개가 있어요`}</b>{openQuestions[0].title} 한 번만 답하면 돼요.</span><ChevronRight /></Link></li>
          )}
          {failed.map((listing) => (
            <li key={`model-${listing.id}`}><button type="button" onClick={() => showStock(listing.id)} className={todo}><span className="flex-1"><b className="block text-lg">{listing.product.name}, 3D로 만들지 못했어요</b>뒷모습 사진만 다시 넣으면 돼요.</span><ChevronRight /></button></li>
          ))}
          {low.map(({ listing, cell }) => (
            <li key={listing.id}><button type="button" onClick={() => showStock(listing.id)} className={todo}><span className="flex-1"><b className="block text-lg">{listing.product.name} {cell.size}, {cell.left === 0 ? "다 팔렸어요" : `${cell.left}벌 남았어요`}</b>재고를 채워 주세요.</span><ChevronRight /></button></li>
          ))}
          {batch.length > 0 && (
            <li><Link href="/seller/many" className={todo}><span className="flex-1"><b className="block text-lg">올리다 만 옷 {batch.length}벌이 있어요</b>빠진 것만 답하면 올릴 수 있어요.</span><ChevronRight /></Link></li>
          )}
        </ul>
      )}
      <div className="mt-8 grid gap-4 sm:grid-cols-3">
        <button type="button" onClick={() => { setEditing(null); router.push("/seller/new"); }} className="flex min-h-36 flex-col items-start justify-between rounded-2xl bg-ink p-6 text-left text-white hover:bg-black"><Shirt size={34} /><b className="text-2xl">한 벌 올리기</b></button>
        <Link href="/seller/many" className="flex min-h-36 flex-col items-start justify-between rounded-2xl border-2 border-ink p-6 hover:bg-stone-100"><Images size={34} /><b className="text-2xl">여러 벌 한 번에 올리기</b></Link>
        <Link href="/seller/import" className="flex min-h-36 flex-col items-start justify-between rounded-2xl border-2 border-ink p-6 hover:bg-stone-100"><Globe size={34} /><b className="text-2xl">내 사이트에서 가져오기</b></Link>
      </div>
      {mine.length > 0 && <PracticeListings listings={mine} openId={openId} onOpen={setOpenId} />}
      {sent && sent.sales > 0 && (
        <section className="mt-12 rounded-2xl border-2 border-stone-300 p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-3"><h2 className="text-2xl font-black">이번 달에 받은 돈</h2><strong className="text-3xl font-black">{won(payoutAmount(sent))}</strong></div>
          <PayoutDetail payout={sent} />
        </section>
      )}
      <section className={`rounded-2xl border-2 border-stone-300 p-6 ${sent && sent.sales > 0 ? "mt-4" : "mt-12"}`}>
        <div className="flex flex-wrap items-baseline justify-between gap-3"><h2 className="text-2xl font-black">{sent && sent.sales > 0 ? "다음에 받을 돈" : "이번 달에 받을 돈"}</h2><strong className="text-3xl font-black">{won(payoutAmount(payout))}</strong></div>
        {payout.held > 0 && <p className="mt-2">반품 신청이 들어온 {won(payout.held)}은 빼 두었어요.</p>}
        {payout.sales !== 0 || payout.returned !== 0 ? <PayoutDetail payout={payout} /> : <p className="mt-2 text-stone-700">손님이 우리 옷을 사면 여기에 바로 나와요.</p>}
      </section>
    </div>
  );
}
