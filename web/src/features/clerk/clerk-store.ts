"use client";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { Size } from "@/features/catalog/catalog-types";
import type { ClerkEvent, ClerkOffer, PointTarget } from "./agent-contract";
import type { Drop } from "./clerk-types";

export type Line = { id: number; from: "guest" | "clerk"; text: string; /** 손님이 보낸 사진. 새로고침하면 사라진다. */ photo?: string; /** 손님이 말한 화면의 주소 */ path?: string; basis?: { label: string; value: string }; productIds?: string[]; compare?: Extract<ClerkEvent, { type: "compare" }>; offers?: ClerkOffer[]; /** 옷을 못 찾았을 때 손님이 눌러서 뺄 수 있는 조건 */ drops?: Drop[] };

type ClerkState = {
  lines: Line[];
  open: boolean;
  /** 쉬는 중이면 바닥에 웅크리고 자고, 돌아다니거나 먼저 말하지 않는다. */
  resting: boolean;
  working: string;
  target: PointTarget | null;
  /** 다른 화면이 껄룩이에게 부탁한 말. 껄룩이가 읽고 비운다. */
  request: string;
  /** 부탁한 말을 이 화면에서만 묻는다. 비어 있으면 어디서든 묻는다. */
  requestPath: string;
  /** 상품 화면에서 손님이 보고 있는 사이즈 */
  sizes: { productId: string; picked: Size[] } | null;
  /** 손님이 마지막으로 말한 화면. 답이 오기 전에 화면을 옮겨도 알 수 있게, 답이 온 화면이 아니라 물은 화면을 적는다. */
  askedOn: string;
  /** 껄룩이가 먼저 한 말을 손님이 닫은 횟수. 두 번이면 더는 먼저 말하지 않는다. */
  shooed: number;
  add: (line: Omit<Line, "id">) => void;
  pickSize: (productId: string, size: Size) => void;
  set: (change: Partial<Pick<ClerkState, "open" | "resting" | "working" | "target" | "request" | "requestPath" | "askedOn" | "shooed">>) => void;
};

let lineId = 0;
export const useClerk = create<ClerkState>()(persist((set) => ({
  lines: [], open: false, resting: false, working: "", target: null, request: "", requestPath: "", askedOn: "", sizes: null, shooed: 0,
  add: (line) => set((state) => ({ lines: [...state.lines, { ...line, id: ++lineId }].slice(-30) })),
  pickSize: (productId, size) => set(({ sizes }) => ({ sizes: { productId, picked: [...(sizes?.productId === productId ? sizes.picked : []), size].slice(-4) } })),
  set: (change) => set(change),
}), { name: "takealook-clerk", storage: createJSONStorage(() => sessionStorage), partialize: ({ resting, shooed }) => ({ resting, shooed }) }));

/** 손님이 껄룩이를 껐는지. 쉬게 한 것과 달리 브라우저를 닫았다 열어도 그대로 둔다. */
export const useClerkOff = create<{ off: boolean }>()(persist((): { off: boolean } => ({ off: false }), { name: "takealook-clerk-off" }));
export const turnOffClerk = () => {
  useClerkOff.setState({ off: true });
  useClerk.getState().set({ open: false, target: null, request: "" });
};

/** 어느 화면에서든 껄룩이를 부른다. 꺼 두었으면 켠다. 말을 넘기면 바로 답한다. */
export const callClerk = (request = "") => {
  useClerkOff.setState({ off: false });
  useClerk.getState().set({ open: true, resting: false, request, requestPath: "" });
};

/** 로그인이나 체형이 없어서 못 한 답이 마지막에 남아 있으면 걷어 내고, 그 말을 한 화면으로 돌아왔을 때 다시 묻는다. "기억해 줘"는 손님이 다시 누르게 남겨 둔다. */
export const askAgain = () => useClerk.setState(({ lines }) => {
  const offers = lines.at(-1)?.offers ?? [];
  const asked = lines.findLastIndex(({ from }) => from === "guest");
  const wasStuck = offers.some((offer) => offer.kind === "open" && (offer.path === "/login" || offer.path === "/join")) && !offers.some(({ kind }) => kind === "remember");
  // 사진은 다시 보내지 않으므로, 사진을 보고 한 답은 그대로 둔다.
  return asked >= 0 && wasStuck && !lines[asked].photo ? { lines: lines.slice(0, asked), request: lines[asked].text, requestPath: lines[asked].path ?? "" } : {};
});
