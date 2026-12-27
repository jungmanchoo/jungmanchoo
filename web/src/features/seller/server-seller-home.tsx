"use client";
import { ChevronRight, Shirt } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { SellerShop } from "@/api/contract";
import { useApplyShop, useMe, useMyListings, useSellerReturns, useSellerShop, useShipments } from "@/api/queries";
import { ProductPicture } from "@/features/catalog/product-card";
import { BoxLoading, LoadFailed } from "@/features/shell/loading";
import { NoRealInfo } from "@/features/shell/no-real-info";
import { Button } from "@/features/shell/ui";
import { toDraft } from "./draft-rules";
import { ServerListings } from "./listing-table";
import { LoginGate } from "./seller-gate";
import { LOW_STOCK } from "./stock";
import { useWork } from "./work-store";

/** 입점 신청. 이미 신청한 가게(shop)는 적었던 이름에서 시작한다. onStop은 스스로 연 칸이라 그만둘 수 있을 때만 있고, onDone은 저장에 성공하면 부른다. */
function ShopForm({ shop, onStop, onDone }: { shop?: SellerShop; onStop?: () => void; onDone?: () => void }) {
  const [name, setName] = useState(shop?.name ?? "");
  const apply = useApplyShop();
  const isRefused = shop?.status === "refused";
  // 확인을 기다리는 동안 고치는 것
  const isEditing = !!onStop && !isRefused;
  return (
    <div className="wrap max-w-3xl pt-10">
      <h1 className="title">{isEditing ? "신청한 내용을 고쳐 주세요" : shop ? "고쳐서 다시 신청해 주세요" : "가게 이름을 적어 주세요"}</h1>
      {shop?.requestNote && <p className="mt-3 text-lg wrap-anywhere">{isRefused ? "운영자가 거절한 이유예요." : "운영자가 이렇게 부탁했어요."} <b>{shop.requestNote}</b></p>}
      <form className="mt-7 grid gap-5" onSubmit={(event) => { event.preventDefault(); if (name.trim() && !apply.isPending) apply.mutate({ name, isAgain: !!shop }, { onSuccess: onDone }); }}>
        <label htmlFor="shop-name" className="font-bold">가게 이름<input id="shop-name" value={name} maxLength={16} onChange={(event) => { setName(event.target.value); apply.reset(); }} aria-invalid={!!apply.error} className="field mt-2" /></label>
        {apply.error && <p role="alert" className="error">{apply.error.message}</p>}
        <NoRealInfo>실제 가게나 브랜드의 이름은</NoRealInfo>
        <div className="flex justify-end gap-2">{onStop && <Button tone="line" onClick={onStop}>그만두기</Button>}<Button type="submit" disabled={!name.trim() || apply.isPending}>{apply.isPending ? "신청하는 중" : isEditing ? "고치기" : "입점 신청하기"}</Button></div>
      </form>
    </div>
  );
}

function Listings() {
  const router = useRouter();
  const { data: listings, error, refetch } = useMyListings();
  const ordersToSend = useShipments("new").data?.length ?? 0;
  const askedReturns = useSellerReturns().data?.filter(({ status }) => status === "asked").length ?? 0;
  const setEditing = useWork((state) => state.setEditing);
  const [openId, setOpenId] = useState<string | null>(null);
  if (!listings) return <div className="wrap max-w-5xl pt-10">{error ? <LoadFailed what="내 옷을" error={error} onRetry={() => void refetch()} /> : <BoxLoading />}</div>;

  const toFix = listings.filter(({ status }) => status === "fix");
  const low = listings.filter(({ status }) => status === "selling").flatMap((listing) => {
    const [least] = listing.stock.flatMap(({ left, ...cell }) => (left !== null && left <= LOW_STOCK ? [{ ...cell, left }] : [])).sort((a, b) => a.left - b.left);
    return least ? [{ listing, least }] : [];
  });
  const todoCount = toFix.length + low.length + (ordersToSend > 0 ? 1 : 0) + (askedReturns > 0 ? 1 : 0);
  const todo = "flex w-full items-center gap-4 rounded-xl border-2 border-ink bg-sunlight px-5 py-3 text-left hover:bg-sun";
  const showStock = (id: string) => {
    setOpenId(id);
    requestAnimationFrame(() => document.getElementById(`listing-${id}`)?.scrollIntoView({ behavior: "smooth", block: "center" }));
  };
  return (
    <div className="wrap max-w-5xl pt-10">
      <h1 className="title">{todoCount > 0 ? `지금 할 일 ${todoCount}개` : listings.length > 0 ? "지금 할 일은 없어요" : "첫 옷을 올려 볼까요?"}</h1>
      {todoCount > 0 && (
        <ul className="mt-6 grid gap-3">
          {toFix.map((listing) => (
            <li key={listing.id}><button type="button" onClick={() => { setEditing(toDraft(listing)); router.push("/seller/new"); }} className={todo}>
              <span className="h-20 w-16 shrink-0"><ProductPicture product={listing.product} className="size-full" /></span><span className="min-w-0 flex-1 wrap-anywhere"><b className="block text-lg">{listing.product.name}, 고쳐 달라는 요청이 왔어요</b>{listing.requestNote}</span><ChevronRight />
            </button></li>
          ))}
          {ordersToSend > 0 && <li><Link href="/seller/orders" className={todo}><span className="flex-1"><b className="block text-lg">보낼 주문 {ordersToSend}건이 있어요</b>준비하고 택배사에 보내 주세요.</span><ChevronRight /></Link></li>}
          {askedReturns > 0 && <li><Link href="/seller/returns" className={todo}><span className="flex-1"><b className="block text-lg">반품 신청 {askedReturns}건이 왔어요</b>받을지만 정하면 돼요.</span><ChevronRight /></Link></li>}
          {low.map(({ listing, least }) => (
            <li key={listing.id}><button type="button" onClick={() => showStock(listing.id)} className={todo}><span className="min-w-0 flex-1 wrap-anywhere"><b className="block text-lg">{listing.product.name} {least.size}, {least.colorName}, {least.left === 0 ? "다 팔렸어요" : `${least.left}벌 남았어요`}</b>재고를 채워 주세요.</span><ChevronRight /></button></li>
          ))}
        </ul>
      )}
      <button type="button" onClick={() => { setEditing(null); router.push("/seller/new"); }} className="mt-8 flex min-h-36 w-full flex-col items-start justify-between rounded-2xl bg-ink p-6 text-left text-white hover:bg-black sm:w-1/3"><Shirt size={34} /><b className="text-2xl">한 벌 올리기</b></button>
      {listings.length > 0 && <ServerListings listings={listings} openId={openId} onOpen={setOpenId} />}
    </div>
  );
}

function MyShop() {
  const [isFixing, setIsFixing] = useState(false);
  const stopFixing = () => setIsFixing(false);
  const summary = useMe().data?.shop;
  const isStopped = !!summary && summary.status !== "approved";
  const { data: shop, error, refetch } = useSellerShop(isStopped);
  if (!summary) return <ShopForm />;
  if (summary.status === "approved") return <Listings />;
  if (summary.status === "review" && !isFixing) return <div className="wrap max-w-3xl pt-14 text-center"><h1 className="title wrap-anywhere">{summary.name}의 신청을 확인하고 있어요</h1><p className="mt-3 text-lg">승인되면 바로 옷을 올릴 수 있어요.</p><Button tone="line" className="mt-8" onClick={() => setIsFixing(true)}>신청한 내용 고치기</Button></div>;
  if (shop?.status === "refused" && !(isFixing && shop.canReapply)) {
    return (
      <div className="wrap max-w-3xl pt-14 text-center">
        <h1 className="title">입점 신청이 거절됐어요</h1>
        <p className="mt-3 text-lg wrap-anywhere">운영자가 거절한 이유예요. <b>{shop.requestNote}</b></p>
        {shop.canReapply && <><p className="mt-3 text-lg">한 번 다시 신청할 수 있어요.</p><Button tone="line" className="mt-8" onClick={() => setIsFixing(true)}>다시 신청하기</Button></>}
      </div>
    );
  }
  // 거절된 것을 먼저 알았으면 이유를 받을 때까지 신청 칸을 열지 않는다.
  if (shop && (isFixing || summary.status !== "refused")) return <ShopForm shop={shop} onStop={summary.status === "needsInfo" ? undefined : stopFixing} onDone={stopFixing} />;
  return <div className="wrap max-w-3xl pt-10">{error ? <LoadFailed what="신청한 내용을" error={error} onRetry={() => void refetch()} /> : <BoxLoading />}</div>;
}

/** 쇼핑몰 서버에 이은 판매자의 첫 화면. 서버에 없는 질문과 정산은 보여 주지 않는다. */
export const ServerSellerHome = () => <LoginGate path="/seller"><MyShop /></LoginGate>;
