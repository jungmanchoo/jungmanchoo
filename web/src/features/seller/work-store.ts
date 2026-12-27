"use client";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { Product, Size } from "@/features/catalog/catalog-types";
import { discounted } from "@/features/catalog/sample-products";
import { type Order, useShop } from "@/features/shell/shop-store";
import type { QuestionGroup } from "@/features/clerk/clerk-types";
import { toListing } from "./draft-rules";
import { type Payout, sampleListings, sampleShopData } from "./sample-seller-data";
import type { BatchItem, Draft, Listing, ListingStatus, ReturnRequest, Shop } from "./seller-types";

/* 판매자와 운영자가 함께 쓰는 가짜 저장소. 판매자가 올린 옷이 운영자 확인을 거쳐 손님 홈까지 이어지게 한다. */

type WorkState = {
  shop: Shop | null;
  listings: Listing[];
  batch: BatchItem[];
  editing: Draft | null;
  applicants: Record<string, string>;
  paid: boolean;
  /** 정산을 확정한 때의 우리 가게 금액. 그 뒤에 들어온 주문은 다음 정산으로 남긴다. */
  paidOwn: Payout | null;
  returns: ReturnRequest[];
  questions: QuestionGroup[];
  askSeller: (productId: string, topic: string, title: string, phrase: string) => void;
  answerQuestion: (id: string, answer: string) => void;
  setShop: (shop: Shop | null) => void;
  openSampleShop: () => void;
  setStock: (id: string, size: Size, colorIndex: number, stock: number) => void;
  setSale: (ids: string[], percent: number) => void;
  askReturn: (request: ReturnRequest) => void;
  updateReturn: (id: string, change: Partial<ReturnRequest>) => void;
  cancelReturn: (id: string) => void;
  setEditing: (draft: Draft | null) => void;
  setBatch: (batch: BatchItem[]) => void;
  submit: (drafts: Draft[]) => void;
  setStatus: (ids: string[], status: ListingStatus) => void;
  decideApplicant: (id: string, decision: string | null) => void;
  setPaid: (paid: boolean, own?: Payout | null) => void;
  reset: () => void;
};

const empty = () => ({ shop: null, listings: sampleListings(), batch: [], editing: null, applicants: {}, paid: false, paidOwn: null, returns: [], questions: [] });

export const useWork = create<WorkState>()(
  persist(
    (set) => ({
      ...empty(),
      setShop: (shop) => set({ shop }),
      askSeller: (productId, topic, title, phrase) =>
        set((state) => {
          const same = state.questions.find((item) => item.productId === productId && item.topic === topic);
          if (!same) return { questions: [{ id: crypto.randomUUID(), productId, topic, title, phrases: [phrase], count: 1, isMine: true, answer: "" }, ...state.questions] };
          // 한 손님이 같은 뜻으로 여러 번 물어도 한 명으로 센다.
          return { questions: state.questions.map((item) => (item !== same ? item : { ...item, isMine: true, count: item.count + (item.isMine ? 0 : 1), phrases: [phrase, ...item.phrases.filter((old) => old !== phrase)].slice(0, 4) })) };
        }),
      answerQuestion: (id, answer) => set((state) => ({ questions: state.questions.map((item) => (item.id === id ? { ...item, answer } : item)) })),
      openSampleShop: () => {
        const name = "하루바지";
        const { listings, orders, returns, questions } = sampleShopData(name);
        useShop.getState().addSampleOrders(orders);
        // 로그아웃한 뒤 다시 열어도 같은 예시가 두 번 나오지 않게, 남아 있던 예시는 새것으로 바꾼다.
        const renew = <T extends { id: string }>(fresh: T[], old: T[]) => [...fresh, ...old.filter(({ id }) => !fresh.some((item) => item.id === id))];
        set((state) => ({ shop: { name, documents: ["business", "account", "address"], status: "approved" }, listings: renew(listings, state.listings), returns: renew(returns, state.returns), questions: renew(questions, state.questions) }));
      },
      setStock: (id, size, colorIndex, stock) =>
        set((state) => ({
          listings: state.listings.map((listing) => (listing.id !== id ? listing : {
            ...listing, draft: { ...listing.draft, rows: listing.draft.rows.map((row) => (row.size === size ? { ...row, stock: row.stock.map((old, i) => (i === colorIndex ? String(stock) : old)) } : row)) },
          })),
        })),
      setSale: (ids, percent) => set((state) => ({ listings: state.listings.map((listing) => (ids.includes(listing.id) ? { ...listing, product: { ...listing.product, salePercent: percent, salePrice: discounted(listing.product.price, percent) } } : listing)) })),
      askReturn: (request) => set((state) => ({ returns: [request, ...state.returns] })),
      updateReturn: (id, change) => set((state) => ({ returns: state.returns.map((item) => (item.id === id ? { ...item, ...change } : item)) })),
      cancelReturn: (id) => set((state) => ({ returns: state.returns.filter((item) => item.id !== id) })),
      setEditing: (editing) => set({ editing }),
      setBatch: (batch) => set({ batch }),
      submit: (drafts) =>
        set((state) => {
          const ids = new Set(drafts.map((draft) => draft.id));
          const added = drafts.map((draft) => toListing(draft, state.shop?.name ?? ""));
          return { listings: [...added, ...state.listings.filter((listing) => !ids.has(listing.id))] };
        }),
      setStatus: (ids, status) => set((state) => ({ listings: state.listings.map((listing) => (ids.includes(listing.id) ? { ...listing, status } : listing)) })),
      decideApplicant: (id, decision) => set((state) => ({ applicants: { ...state.applicants, [id]: decision ?? "" } })),
      setPaid: (paid, own = null) => set({ paid, paidOwn: paid ? own : null }),
      reset: () => set(empty()),
    }),
    { name: "takealook-work-v3", storage: createJSONStorage(() => localStorage) },
  ),
);

export const sellingOf = (listings: Listing[]): Product[] => listings.filter((listing) => listing.status === "selling").map((listing) => listing.product);
export function useSellingListings(): Product[] {
  return sellingOf(useWork((state) => state.listings));
}

/** 손님이 주문한 우리 가게 옷의 금액을 정산 줄로 바꾼다. */
export function ownPayout(shop: Shop | null, orders: Order[], listings: Listing[], returns: ReturnRequest[]): Payout | null {
  if (!shop || shop.status !== "approved") return null;
  const priceById = new Map(listings.filter((listing) => listing.shopName === shop.name).map((listing) => [listing.id, listing.product.price]));
  // 할인해서 판 옷은 손님이 낸 값으로 센다.
  const paidById = new Map(orders.flatMap(({ lines }) => lines).map(({ id, paidPrice }) => [id, paidPrice]));
  const amountOf = ({ id, productId, quantity }: { id: string; productId: string; quantity: number }) => (priceById.has(productId) ? (paidById.get(id) ?? priceById.get(productId)!) * quantity : 0);
  const sales = orders.filter((order) => !order.canceled).flatMap((order) => order.lines).reduce((sum, line) => sum + amountOf(line), 0);
  const sumOf = (isIncluded: (item: ReturnRequest) => boolean) =>
    returns.filter(isIncluded).reduce((sum, { line }) => sum + amountOf(line), 0);
  return { shopName: shop.name, sales, returned: sumOf((item) => item.status === "accepted"), held: sumOf((item) => item.status !== "accepted") };
}

/** 확정한 정산과 그 뒤에 남은 돈으로 나눈다. 확정할 때 미뤄 둔 반품 금액은 남은 돈에 다시 넣는다. */
export function splitPayout(own: Payout | null, confirmed: Payout | null): { sent: Payout | null; next: Payout | null } {
  if (!own || confirmed?.shopName !== own.shopName) return { sent: null, next: own };
  return { sent: confirmed, next: { shopName: own.shopName, sales: own.sales - confirmed.sales + confirmed.held, returned: own.returned - confirmed.returned, held: own.held } };
}
