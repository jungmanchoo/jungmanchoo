"use client";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { SERVER } from "@/api/server";
import type { BodyPart, Memory, NewMemory, PayWay, Receiver } from "@/api/contract";
import type { GarmentKind, Size } from "@/features/catalog/catalog-types";
import { estimateBody, type BasicInfo, type Body, type FitPreference } from "@/features/fit/body";

/* 서버가 생기기 전까지 이 브라우저에만 저장하는 가짜 저장소. API가 생기면 서버 값은 TanStack Query로 옮긴다. */

export type Member = {
  name: string; info: BasicInfo; body: Body; preference: FitPreference;
  /** 손님이 직접 잰 치수. 여기 없고 photoParts에 있으면 사진으로 잰 값, 둘 다 없으면 키와 몸무게로 짐작한 값이다. */
  measuredParts?: BodyPart[];
  /** 사진으로 잰 치수. 옛 저장값에는 없다. */
  photoParts?: BodyPart[];
};
export type Choice = { productId: string; size: Size; colorName: string; hemCutCm: number; /** 비교 화면에서 수선해서 저장한 옷이면 고친 곳. 예: "허리 줄임 2.4cm" */ mend?: string };
/** 가진 옷. 주문으로 들어온 옷만 주문을 취소할 때 함께 뺀다. */
export type Owned = Choice & { fromOrder?: boolean };
export type CartLine = Choice & { id: string; quantity: number; checked: boolean; /** 주문한 때의 한 벌 값 */ paidPrice?: number };
export type Order = { id: string; orderedAt: string; lines: CartLine[]; total: number; isSample?: boolean; hems?: number; discount?: number; receiver?: Receiver; payWay?: PayWay; couponId?: string; /** 밑단을 줄인 수선집 */ repairShopId?: string; canceled?: boolean; canceledAt?: string; /** 판매자가 보내지 못해 취소한 가게와 까닭 */ refused?: { brand: string; lineIds: string[]; reason: string; at: string }[] };
/** 주문 가운데 손님도 판매자도 취소하지 않은 옷 */
export const boughtLines = (orders: Order[]) => orders.filter(({ canceled }) => !canceled).flatMap(({ lines, refused = [] }) => lines.filter(({ id }) => !refused.some(({ lineIds }) => lineIds.includes(id))));
export type AlertKind = GarmentKind;
export type Slot = "top" | "bottom" | "outer";

export const slotOf = (kind: GarmentKind): Slot => (kind === "pants" || kind === "skirt" ? "bottom" : kind === "outer" ? "outer" : "top");

type ShopState = {
  /** 체형까지 입력한 회원 */
  member: Member | null;
  /** 가입한 이름. 체형을 건너뛰면 member는 비고 이 값만 있다. */
  account: string | null;
  /** 쇼핑몰 서버에 로그인한 회원의 번호. 연습 서버를 쓰면 늘 null */
  accountId: string | null;
  wishes: string[];
  owned: Owned[];
  recent: string[];
  wearing: Partial<Record<Slot, Choice>>;
  cart: CartLine[];
  orders: Order[];
  personalized: boolean;
  photoAsked: boolean;
  /** 가입을 마치면 돌아갈 화면. 없으면 홈 */
  returnTo: string | null;
  /** 새 옷 알림을 켠 종류와 "다음에"를 고른 종류. 한 번 거절한 종류는 다시 묻지 않는다. */
  alerts: AlertKind[];
  declinedAlerts: AlertKind[];
  /** 껄룩이가 기억하는 취향. 새것부터 */
  memories: Memory[];
  join: (member: Member) => void;
  signUp: (name: string) => void;
  signOut: () => void;
  remember: (memory: NewMemory) => Memory;
  forget: (id: string) => void;
  wish: (productId: string, on: boolean) => void;
  view: (productId: string) => void;
  wear: (slot: Slot, choice: Choice | null) => void;
  addToCart: (choice: Choice) => void;
  updateLine: (id: string, change: Partial<CartLine>) => void;
  removeLine: (id: string) => void;
  addOrder: (order: Order) => void;
  cancelOrder: (id: string) => void;
  /** 판매자가 자기 가게 옷만 취소한다. 남은 옷이 없으면 주문도 취소한다. */
  refuseLines: (id: string, brand: string, lineIds: string[], reason: string) => void;
  addSampleOrders: (orders: Order[]) => void;
  answerAlert: (kind: AlertKind, accepted: boolean) => void;
  stopAlert: (kind: AlertKind) => void;
  set: (change: Partial<Pick<ShopState, "personalized" | "photoAsked" | "returnTo">>) => void;
  reset: () => void;
};

/** 연습 서버의 옷장에 처음부터 있는 예시 옷. 쇼핑몰 서버에 이으면 손님이 산 적 없는 옷이라 넣지 않는다. */
const sampleOwned: Owned[] = [{ productId: "knit", size: "M", colorName: "크림", hemCutCm: 0 }, { productId: "shirt-jacket", size: "M", colorName: "카멜", hemCutCm: 0 }];

const empty = {
  member: null, account: null, accountId: null, wishes: [], recent: [], wearing: {}, cart: [], orders: [],
  owned: SERVER ? [] : sampleOwned,
  personalized: true, photoAsked: false,
  returnTo: null, alerts: [], declinedAlerts: [], memories: [],
};

export const sameChoice = (a: Choice, b: Choice) =>
  a.productId === b.productId && a.size === b.size && a.colorName === b.colorName && a.hemCutCm === b.hemCutCm && (a.mend ?? "") === (b.mend ?? "");
/** 주문으로 들어온 옷은 주문이 취소되면 옷장에서도 뺀다. */
const stillOwned = (owned: Owned[], orders: Order[]) => {
  const bought = boughtLines(orders.filter((order) => !order.isSample));
  return owned.filter((item) => !item.fromOrder || bought.some((line) => sameChoice(line, item)));
};

export const useShop = create<ShopState>()(
  persist(
    (set, get) => ({
      ...empty,
      join: (member) => set({ member, account: member.name }),
      signUp: (account) => set({ account, member: null }),
      signOut: () => set({ account: null, member: null, returnTo: null }),
      remember: (memory) => {
        const same = get().memories.find(({ text }) => text === memory.text);
        const saved = { ...memory, id: same?.id ?? crypto.randomUUID(), createdAt: new Date().toISOString() };
        set((state) => ({ memories: [saved, ...state.memories.filter(({ id }) => id !== saved.id)] }));
        return saved;
      },
      forget: (id) => set((state) => ({ memories: state.memories.filter((memory) => memory.id !== id) })),
      wish: (productId, on) => set((state) => ({ wishes: [...(on ? [productId] : []), ...state.wishes.filter((id) => id !== productId)] })),
      view: (productId) => set((state) => ({ recent: [productId, ...state.recent.filter((id) => id !== productId)].slice(0, 8) })),
      wear: (slot, choice) => set((state) => ({ wearing: { ...state.wearing, [slot]: choice ?? undefined } })),
      addToCart: (choice) =>
        set((state) => {
          const same = state.cart.find((line) => sameChoice(line, choice));
          if (same) return { cart: state.cart.map((line) => (line === same ? { ...line, quantity: line.quantity + 1, checked: true } : line)) };
          return { cart: [...state.cart, { ...choice, id: crypto.randomUUID(), quantity: 1, checked: true }] };
        }),
      updateLine: (id, change) => set((state) => ({ cart: state.cart.map((line) => (line.id === id ? { ...line, ...change } : line)) })),
      removeLine: (id) => set((state) => ({ cart: state.cart.filter((line) => line.id !== id) })),
      addOrder: (order) =>
        set((state) => ({
          orders: [order, ...state.orders],
          cart: state.cart.filter((line) => !order.lines.some(({ id }) => id === line.id)),
          owned: [
            ...order.lines.map(({ productId, size, colorName, hemCutCm }) => {
              const line = { productId, size, colorName, hemCutCm };
              const had = state.owned.find((item) => sameChoice(item, line));
              return had ?? { ...line, fromOrder: true };
            }),
            ...state.owned.filter((item) => !order.lines.some((line) => sameChoice(line, item))),
          ],
        })),
      cancelOrder: (id) =>
        set((state) => {
          const orders = state.orders.map((order) => (order.id === id ? { ...order, canceled: true, canceledAt: new Date().toISOString() } : order));
          return { orders, owned: stillOwned(state.owned, orders) };
        }),
      refuseLines: (id, brand, lineIds, reason) =>
        set((state) => {
          const at = new Date().toISOString();
          const orders = state.orders.map((order) => {
            if (order.id !== id) return order;
            const changed: Order = { ...order, refused: [...(order.refused ?? []), { brand, lineIds, reason, at }] };
            return boughtLines([changed]).length > 0 ? changed : { ...changed, canceled: true, canceledAt: at };
          });
          return { orders, owned: stillOwned(state.owned, orders) };
        }),
      addSampleOrders: (orders) => set((state) => ({ orders: [...state.orders.filter(({ id }) => !orders.some((order) => order.id === id)), ...orders] })),
      answerAlert: (kind, accepted) => set((state) => (accepted ? { alerts: [...state.alerts, kind] } : { declinedAlerts: [...state.declinedAlerts, kind] })),
      stopAlert: (kind) => set((state) => ({ alerts: state.alerts.filter((item) => item !== kind), declinedAlerts: [...state.declinedAlerts, kind] })),
      set: (change) => set(change),
      reset: () => set(empty),
    }),
    {
      name: "takealook-shop-v2", storage: createJSONStorage(() => localStorage), version: 2,
      // 예시 옷과, 전에 "내 옷 등록하기"에서 그림으로 넣은 옷이 이미 적힌 브라우저에서도 뺀다. 서버에 연결하면 산 옷은 서버의 주문에서 온다.
      migrate: (saved) => {
        const state = saved as ShopState;
        return { ...state, owned: SERVER ? [] : state.owned.filter((item) => item.fromOrder || sampleOwned.some((sample) => sameChoice(sample, item))) };
      },
    },
  ),
);

export const sampleMember: Member = (() => {
  const info: BasicInfo = { sex: "male", heightCm: 176, weightKg: 70, age: 27 };
  return { name: "민준", info, body: estimateBody(info), preference: "snug" };
})();

/** 가입하지 않은 손님에게 입은 모습을 먼저 보여 줄 때 쓰는 몸 */
export const exampleGuest: Member = (() => {
  const info: BasicInfo = { sex: "female", heightCm: 168, weightKg: 56, age: 27 };
  return { name: "손님", info, body: estimateBody(info), preference: "snug" };
})();

/** 가입한 손님의 이름. 가입하지 않았으면 null */
export const useMyName = () => useShop((state) => state.account ?? state.member?.name ?? null);
