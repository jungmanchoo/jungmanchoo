"use client";
import { type ReactNode, useState } from "react";
import type { SellerShop, ServerListing } from "@/api/contract";
import { useDecideListings, useDecideShop, useDisputes, useMe, useSettleReturn, useWaitingListings, useWaitingShops } from "@/api/queries";
import { ProductPicture } from "@/features/catalog/product-card";
import { won } from "@/features/catalog/sample-products";
import { LoginGate } from "@/features/seller/seller-gate";
import { BoxLoading, LoadFailed } from "@/features/shell/loading";
import { Button, ButtonLink, Empty } from "@/features/shell/ui";
import { Actions, Card, Compare, DisputeCard, Done } from "./ops-parts";

/** 서버가 한 번에 받는 수 */
const MAX_AT_ONCE = 50;

/** 판매자에게 보낼, 고칠 점이나 거절하는 이유를 적는 칸 */
function NoteForm({ id, label = "무엇을 고칠까요?", isPending, onSend, onCancel }: { id: string; label?: string; isPending: boolean; onSend: (note: string) => void; onCancel: () => void }) {
  const [note, setNote] = useState("");
  return (
    <form className="mt-3" onSubmit={(event) => { event.preventDefault(); if (note.trim()) onSend(note); }}>
      <label htmlFor={`note-${id}`} className="font-bold">{label}<input id={`note-${id}`} value={note} maxLength={100} onChange={(event) => setNote(event.target.value)} className="field mt-1" /></label>
      <Actions><Button tone="line" onClick={onCancel}>그만두기</Button><Button type="submit" disabled={!note.trim() || isPending}>보내기</Button></Actions>
    </form>
  );
}

const decidedText = { approved: "입점을 승인했어요.", needsInfo: "고쳐 달라고 보냈어요.", refused: "입점을 거절했어요." };

function ShopCard({ shop, onDecided }: { shop: SellerShop; onDecided: (shop: SellerShop) => void }) {
  const decide = useDecideShop();
  const [writing, setWriting] = useState<"needsInfo" | "refused" | null>(null);
  const send = (body: Pick<SellerShop, "status"> & { requestNote?: string }) => decide.mutate({ id: shop.id, name: shop.name, ...body }, { onSuccess: onDecided });
  return (
    <Card done={shop.status !== "review"}>
      <h2 className="text-xl font-black wrap-anywhere">{shop.name}</h2>
      {shop.status !== "review" ? <Done text={decidedText[shop.status]} onUndo={() => { setWriting(null); send({ status: "review" }); }} />
        : !writing ? <Actions><Button tone="line" onClick={() => setWriting("needsInfo")}>고쳐 달라고 하기</Button><Button tone="line" onClick={() => setWriting("refused")}>거절하기</Button><Button disabled={decide.isPending} onClick={() => send({ status: "approved" })}>입점 승인하기</Button></Actions>
        : <NoteForm id={shop.id} label={writing === "refused" ? "거절하는 이유" : undefined} isPending={decide.isPending} onSend={(requestNote) => send({ status: writing, requestNote })} onCancel={() => setWriting(null)} />}
      {decide.error && <p role="alert" className="error">{decide.error.message}</p>}
    </Card>
  );
}

const Summary = ({ listing: { shopName, product }, children }: { listing: ServerListing; children?: ReactNode }) => (
  <div className="flex items-center gap-4">
    <span className="h-24 w-20 shrink-0 rounded-lg bg-[#f1efec] p-2"><ProductPicture product={product} className="size-full" /></span>
    <span className="min-w-0 wrap-anywhere"><b className="block text-lg">{product.name}</b>{shopName}, {won(product.price)}<span className="block text-stone-700">{product.fabric}, {product.colors.map(({ name }) => name).join(", ")}, {product.sizes.map(({ size }) => size).join(", ")}</span></span>
    {children}
  </div>
);

type Tab = "shops" | "products" | "returns";
const tabNames: Record<Tab, string> = { shops: "판매자 입점", products: "상품 확인", returns: "반품 다툼" };

function Todo() {
  const [shops, listings, disputes] = [useWaitingShops(), useWaitingListings(), useDisputes()];
  const settle = useSettleReturn();
  const decide = useDecideListings();
  const [tab, setTab] = useState<Tab>("shops");
  // 방금 처리한 것은 되돌릴 수 있게 이 화면을 떠날 때까지 목록에 남긴다. 되돌린 것은 판매자가 또 고칠 수 있어서 빼고 새로 받는다.
  const [decidedShops, setDecidedShops] = useState<SellerShop[]>([]);
  const [decided, setDecided] = useState<ServerListing[]>([]);
  const [writingId, setWritingId] = useState<string | null>(null);
  const started = decided.filter(({ status }) => status === "selling");
  const sentBack = decided.filter(({ status }) => status === "fix");
  const undo = (listings: ServerListing[]) => decide.mutate({ listings, status: "review" }, { onSuccess: () => setDecided((old) => old.filter((listing) => !listings.includes(listing))) });
  const failed = shops.error ? shops : listings.error ? listings : disputes.error ? disputes : null;
  if (!shops.data || !listings.data || !disputes.data) return failed ? <LoadFailed what="할 일을" error={failed.error} onRetry={() => { void shops.refetch(); void listings.refetch(); void disputes.refetch(); }} /> : <BoxLoading />;

  const shownShops = [...decidedShops, ...shops.data.filter(({ id }) => !decidedShops.some((shop) => shop.id === id))];
  const waiting = listings.data.filter(({ id }) => !decided.some((listing) => listing.id === id));
  // 이상한 치수가 있는 옷은 한 벌씩 보고 정한다.
  const risky = waiting.filter(({ risk }) => risk);
  const clean = waiting.filter(({ risk }) => !risk);
  const next = clean.slice(0, MAX_AT_ONCE);
  const start = (listings: ServerListing[]) => decide.mutate({ listings, status: "selling" }, { onSuccess: ({ items }) => setDecided((old) => [...items, ...old]) });
  const noteForm = (listing: ServerListing) => ({
    id: listing.id, isPending: decide.isPending, onCancel: () => setWritingId(null),
    onSend: (requestNote: string) => decide.mutate({ listings: [listing], status: "fix", requestNote }, { onSuccess: ({ items }) => { setWritingId(null); setDecided((old) => [...items, ...old]); } }),
  });
  const left: Record<Tab, number> = { shops: shownShops.filter(({ status }) => status === "review").length, products: risky.length + (clean.length > 0 ? 1 : 0), returns: disputes.data.length };
  const total = left.shops + risky.length + (clean.length > 0 ? 1 : 0) + left.returns;
  return (
    <>
      <h1 className="title">{total > 0 ? `오늘 할 일 ${total}개` : "오늘 할 일을 다 했어요"}</h1>
      <div role="tablist" aria-label="할 일" className="mb-6 mt-5 flex flex-wrap gap-2 border-b-2 border-ink pb-4">
        {(Object.keys(tabNames) as Tab[]).map((key) => <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)} className="min-h-11 rounded-lg border-2 border-ink px-4 font-bold aria-selected:bg-ink aria-selected:text-white">{tabNames[key]} {left[key] || "끝"}</button>)}
      </div>
      {tab === "returns" ? (
        <ul className="grid gap-4">
          {disputes.data.map(({ item, ...request }) => <DisputeCard key={request.id} item={{ ...request, name: `${item.name} ${item.size}`, shopName: item.product.brand }} isPending={settle.isPending} error={settle.variables?.id === request.id ? settle.error : null} onSettle={(status) => settle.mutate({ id: request.id, status })} />)}
          {disputes.data.length === 0 && <li className="py-10 text-center text-lg">확인할 반품이 없어요.</li>}
        </ul>
      ) : tab === "shops" ? (
        <ul className="grid gap-4">
          {shownShops.map((shop) => <ShopCard key={shop.id} shop={shop} onDecided={(changed) => setDecidedShops((old) => [...(changed.status === "review" ? [] : [changed]), ...old.filter(({ id }) => id !== changed.id)])} />)}
          {shownShops.length === 0 && <li className="py-10 text-center text-lg">확인할 가게가 없어요.</li>}
        </ul>
      ) : (
        <ul className="grid gap-4">
          {risky.map((listing) => (
            <Card key={listing.id} urgent>
              <Summary listing={listing} />
              <p className="mt-3 text-lg font-bold">{listing.risk}</p>
              {listing.evidence && <Compare evidence={listing.evidence} product={listing.product} />}
              {writingId === listing.id ? <NoteForm {...noteForm(listing)} /> : <Actions><Button tone="line" disabled={decide.isPending} onClick={() => start([listing])}>그대로 판매 시작</Button><Button onClick={() => setWritingId(listing.id)}>고쳐 달라고 하기</Button></Actions>}
            </Card>
          ))}
          {next.length > 0 && (
            <Card>
              <h2 className="text-xl font-black">문제를 찾지 못한 상품 {clean.length}벌</h2>
              <ul className="my-4 grid gap-3">{next.map((listing) => (
                <li key={listing.id}>
                  <Summary listing={listing}>{writingId !== listing.id && <button type="button" onClick={() => setWritingId(listing.id)} className="ml-auto min-h-11 shrink-0 underline underline-offset-4">고쳐 달라고 하기</button>}</Summary>
                  {writingId === listing.id && <NoteForm {...noteForm(listing)} />}
                </li>
              ))}</ul>
              <Actions><Button disabled={decide.isPending} onClick={() => start(next)}>{next.length}벌 판매 시작</Button></Actions>
            </Card>
          )}
          {started.length > 0 && <Card done><Done text={`${started.length}벌이 판매를 시작했어요.`} onUndo={() => undo(started.slice(0, MAX_AT_ONCE))} /><ButtonLink href="/" tone="yellow" className="mt-2">손님 홈에서 보기</ButtonLink></Card>}
          {sentBack.map((listing) => <Card key={listing.id} done><h2 className="text-xl font-black wrap-anywhere">{listing.product.name}</h2><p>{listing.requestNote}</p><Done text="고쳐 달라고 보냈어요." onUndo={() => undo([listing])} /></Card>)}
          {decide.error && <li role="alert" className="error">{decide.error.message}</li>}
          {waiting.length + decided.length === 0 && <li className="py-10 text-center text-lg">확인할 상품이 없어요.</li>}
        </ul>
      )}
    </>
  );
}

function OperatorOnly() {
  const isOperator = useMe().data?.role === "operator";
  return <div className="wrap max-w-5xl pt-10">{isOperator ? <Todo /> : <Empty title="운영자만 볼 수 있어요"><ButtonLink href="/">홈으로</ButtonLink></Empty>}</div>;
}
/** 쇼핑몰 서버에 이은 운영자의 첫 화면. 정산은 서버에 없어서 보여 주지 않는다. */
export const ServerOps = () => <LoginGate path="/ops"><OperatorOnly /></LoginGate>;
