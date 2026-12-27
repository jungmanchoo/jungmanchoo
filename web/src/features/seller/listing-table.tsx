"use client";
import { ChevronDown } from "lucide-react";
import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import type { ServerListing } from "@/api/contract";
import { useChangeStock } from "@/api/queries";
import { ProductPicture } from "@/features/catalog/product-card";
import type { Product } from "@/features/catalog/catalog-types";
import { won } from "@/features/catalog/sample-products";
import { useLife } from "@/features/shell/life-store";
import { useShop } from "@/features/shell/shop-store";
import { Button } from "@/features/shell/ui";
import { toDraft } from "./draft-rules";
import type { Listing, ListingStatus } from "./seller-types";
import { LOW_STOCK, stockCells } from "./stock";
import { useWork } from "./work-store";

const statusNames: Record<ListingStatus, string> = { selling: "판매 중", review: "확인 중", fix: "고칠 것" };

/** 예시로 3D 변환에 실패한 옷. 사진을 다시 올리면 풀린다. */
export const isModelFailed = (id: string, marks: Record<string, string>) => id === "own-3" && !marks[`model:${id}`];
/** 옷 사진을 3D로 바꾸는 단계. 3D 담당의 서버가 붙으면 그 값을 쓴다. */
function useModelStep({ id, status }: Listing) {
  const marks = useLife((state) => state.marks);
  if (isModelFailed(id, marks)) return "failed";
  return marks[`model:${id}`] || status === "review" ? "making" : "ready";
}
const modelNames = { ready: "3D 준비됨", making: "3D 만드는 중", failed: "3D 실패" };
function ModelStep({ listing }: { listing: Listing }) {
  const step = useModelStep(listing);
  return <span className={`block text-sm ${step === "failed" ? "font-bold text-alert" : "text-stone-600"}`}>{modelNames[step]}</span>;
}

function StockEditor({ listing }: { listing: Listing }) {
  const { returns, setStock } = useWork();
  const step = useModelStep(listing);
  const mark = useLife((state) => state.mark);
  const orders = useShop((state) => state.orders);
  return (
    <div className="flex flex-wrap gap-3 bg-stone-100 px-4 py-4">
      {stockCells(listing, orders, returns).map((cell) => {
        const id = `left-${listing.id}-${cell.size}-${cell.colorIndex}`;
        return (
          <label key={id} htmlFor={id} className="text-[15px] font-bold">{cell.size}, {cell.colorName}
            <input id={id} inputMode="numeric" value={cell.left} onFocus={(event) => event.target.select()} onChange={(event) => setStock(listing.id, cell.size, cell.colorIndex, Math.min(9999, Number(event.target.value.replace(/\D/g, ""))) + cell.used)}
              className={`mt-1 block h-11 w-24 rounded-lg border-2 bg-white text-center text-lg ${cell.left <= LOW_STOCK ? "border-alert" : "border-stone-400"}`} />
          </label>
        );
      })}
      {step === "failed" && <div className="flex w-full flex-wrap items-center justify-between gap-3 border-t border-stone-300 pt-3"><span><b>뒷모습 사진이 흐려요.</b> 사진만 다시 넣으면 돼요.</span><button type="button" onClick={() => mark(`model:${listing.id}`, "yes")} className="press min-h-11 rounded-xl bg-ink px-4 font-bold text-white">사진 다시 올리기</button></div>}
    </div>
  );
}

/** 연습 모드의 내 옷 목록 */
export function PracticeListings({ listings, ...open }: { listings: Listing[] } & Open) {
  const returns = useWork((state) => state.returns);
  const orders = useShop((state) => state.orders);
  return <ListingTable {...open} listings={listings.map((listing) => ({
    ...listing, left: stockCells(listing, orders, returns).reduce((sum, cell) => sum + cell.left, 0), step: <ModelStep listing={listing} />, editor: <StockEditor listing={listing} />,
  }))} />;
}

/** 서버의 재고 한 칸. 다 적고 칸을 벗어나거나 Enter를 누르면 저장한다. */
function ServerStock({ id, size, colorName, left }: ServerListing["stock"][number] & { id: string }) {
  const change = useChangeStock();
  const [text, setText] = useState<string | null>(null);
  const save = () => {
    if (text !== null && text !== "" && Number(text) !== left) change.mutate({ id, size, colorName, left: Number(text) }, { onSettled: () => setText(null) });
    else setText(null);
  };
  return (
    <label className="text-[15px] font-bold">{size}, {colorName}
      <input inputMode="numeric" placeholder="모름" disabled={change.isPending} value={text ?? left ?? ""} onFocus={(event) => event.target.select()} onChange={(event) => setText(event.target.value.replace(/\D/g, "").slice(0, 4))} onBlur={save} onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
        className={`mt-1 block h-11 w-24 rounded-lg border-2 bg-white text-center text-lg ${left !== null && left <= LOW_STOCK ? "border-alert" : "border-stone-400"}`} />
      {change.error && <span role="alert" className="error block">저장하지 못했어요</span>}
    </label>
  );
}
/** 올린 옷의 이름, 가격, 치수를 고치러 간다. 고친 옷은 운영자가 다시 확인한다. */
function EditListing({ listing }: { listing: ServerListing }) {
  const router = useRouter();
  const setEditing = useWork((state) => state.setEditing);
  return (
    <div className="flex w-full flex-wrap items-center justify-end gap-3 border-t border-stone-300 pt-3">
      {listing.status === "selling" && <span>고치면 운영자가 다시 확인할 때까지 팔지 않아요.</span>}
      <Button tone="line" onClick={() => { setEditing(toDraft(listing)); router.push("/seller/new"); }}>옷 정보 고치기</Button>
    </div>
  );
}
/** 서버에 올린 내 옷 목록 */
export const ServerListings = ({ listings, ...open }: { listings: ServerListing[] } & Open) => (
  <ListingTable {...open} listings={listings.map((listing) => ({
    ...listing, left: listing.stock.some(({ left }) => left === null) ? null : listing.stock.reduce((sum, { left }) => sum + left!, 0),
    editor: <div className="flex flex-wrap gap-3 bg-stone-100 px-4 py-4">{listing.stock.map((cell) => <ServerStock key={`${cell.size} ${cell.colorName}`} id={listing.id} {...cell} />)}<EditListing listing={listing} /></div>,
  }))} />
);

type Open = { openId: string | null; onOpen: (id: string | null) => void };
/** left가 null이면 재고를 모르는 옷 */
type Row = { id: string; product: Product; status: ListingStatus; left: number | null; step?: ReactNode; editor: ReactNode };

/** 올린 옷을 빠짐없이 찾는 목록. 줄을 누르면 남은 재고를 고칠 수 있다. */
function ListingTable({ listings, openId, onOpen }: { listings: Row[] } & Open) {
  const [text, setText] = useState("");
  const [status, setStatus] = useState<ListingStatus | null>(null);
  const countOf = (key: ListingStatus) => listings.filter((listing) => listing.status === key).length;
  const chips = [{ key: null, label: "모두", count: listings.length }, ...(Object.keys(statusNames) as ListingStatus[]).map((key) => ({ key, label: statusNames[key], count: countOf(key) })).filter(({ count }) => count > 0)];
  // 할 일에서 바로 연 옷은 찾는 조건에 걸려도 보이게 한다.
  const shown = listings.filter((listing) => listing.id === openId || ((!status || listing.status === status) && listing.product.name.replace(/\s/g, "").includes(text.replace(/\s/g, ""))));
  return (
    <section className="mt-12">
      <h2 className="text-2xl font-black">내 옷 {listings.length}벌</h2>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <input id="listing-search" type="search" aria-label="옷 이름으로 찾기" placeholder="옷 이름으로 찾기" value={text} onChange={(event) => { setText(event.target.value); onOpen(null); }} className="field !h-12 sm:!w-64" />
        {chips.map(({ key, label, count }) => <button key={label} type="button" aria-pressed={status === key} onClick={() => { setStatus(key); onOpen(null); }} className="min-h-11 rounded-lg border-2 border-stone-300 px-3 font-medium hover:border-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white">{label} {count}</button>)}
      </div>
      <ul className="mt-4 border-t-2 border-ink">
        {shown.map((listing) => {
          const isOpen = openId === listing.id;
          return (
            <li key={listing.id} id={`listing-${listing.id}`} className="border-b border-stone-300">
              <button type="button" aria-expanded={isOpen} onClick={() => onOpen(isOpen ? null : listing.id)} className="flex w-full items-center gap-3 px-1 py-2.5 text-left hover:bg-stone-100 sm:gap-4">
                <span className="h-16 w-13 shrink-0 rounded-lg bg-[#f1efec] p-1"><ProductPicture product={listing.product} className="size-full" /></span>
                <span className="min-w-0 flex-1 sm:grid sm:grid-cols-[minmax(0,1fr)_110px_90px] sm:items-center sm:gap-4">
                  <b className="block wrap-anywhere">{listing.product.name}{listing.step}</b><span className="mr-3 sm:mr-0 sm:text-right">{won(listing.product.price)}</span><span className="text-stone-700">{statusNames[listing.status]}</span>
                </span>
                <span className="whitespace-nowrap">재고 <b>{listing.left === null ? "모름" : `${listing.left}벌`}</b></span><ChevronDown size={20} className={isOpen ? "rotate-180" : ""} />
              </button>
              {isOpen && listing.editor}
            </li>
          );
        })}
      </ul>
      {shown.length === 0 && <p className="py-10 text-center text-lg">찾는 옷이 없어요.</p>}
    </section>
  );
}
