"use client";
import type { WrittenRepairReview } from "@/features/care/repair-rules";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { Receiver, ReviewFit } from "@/api/contract";
import { SERVER } from "@/api/server";
import type { GarmentKind, Size } from "@/features/catalog/catalog-types";
import { type BasicInfo, estimateBody } from "@/features/fit/body";
import { type Choice, type Member, sampleMember, type Slot } from "./shop-store";

/* 쇼핑 한 바퀴 밖의 기능(룩북, 커뮤니티, 선물, 친구, 후기)이 쓰는 가짜 저장소 */

export type Outfit = Partial<Record<Slot, Choice>>;
export type Look = { id: string; name: string; outfit: Outfit };
/** 손님이 사진으로 넣은 옷. photo는 작게 줄인 JPG(data URL)이고 이 브라우저에만 둔다. kind는 비슷한 옷을 추천할 때 쓰고, 예전에 넣은 옷에는 없다. */
export type PhotoCloth = { id: string; name: string; photo: string; kind?: GarmentKind };
/** 룩로그에 붙일 종이 모양 */
export type Paper = "magazine" | "polaroid" | "note" | "stamp" | "news";
/** 룩로그에서 먼저 보일 모습 */
export type View = "mannequin" | "ar";
export type Post = { id: string; author: string; body: Member["body"]; heightCm: number; text: string; outfit: Outfit; bought: boolean; wants: number; isShort?: boolean; mine?: boolean; paper?: Paper; view?: View };
export type WrittenReview = { productId: string; name: string; heightCm: number; size: Size; stars: number; fit: string; text: string };
export type Gift = { id: string; productId: string; from: string; to: string; message: string; size?: Size; receivedId?: string; receiver?: Receiver };
export type Repair = { id: string; title: string; detail: string; shop: string; price: number };
export type Friend = { id: string; member: Member; relation: string; shares: boolean };

const person = (name: string, sex: BasicInfo["sex"], heightCm: number, weightKg: number, age: number, preference: Member["preference"] = "relaxed"): Member => {
  const info = { sex, heightCm, weightKg, age };
  return { name, info, body: estimateBody(info), preference };
};
const pick = (productId: string, colorName: string, size: Size = "M", hemCutCm = 0): Choice => ({ productId, colorName, size, hemCutCm });
const post = (id: string, member: Member, text: string, outfit: Outfit, bought: boolean, wants: number, paper: Paper, isShort = false): Post =>
  ({ id, author: member.name, body: member.body, heightCm: member.info.heightCm, text, outfit, bought, wants, paper, isShort });

const people = {
  harin: person("하린", "female", 163, 53, 26), minjae: person("민재", "male", 178, 72, 29), sua: person("수아", "female", 164, 57, 24),
  muheon: sampleMember, yuna: person("유나", "female", 168, 58, 33), jihun: person("지훈", "male", 175, 68, 27),
  seoyeon: person("서연", "female", 155, 47, 25), geonu: person("건우", "male", 180, 77, 34), naeun: person("나은", "female", 171, 61, 30), taeo: person("태오", "male", 176, 71, 22),
};

/** 내가 올린 글. 예시 손님(민준)으로 들어오면 미리 넣어 둔 민준의 글도 내 글이다. */
export const isMine = (post: Post, member: Member) => !!post.mine || (post.author === member.name && post.heightCm === member.info.heightCm);

const arFirst = ["p2", "p4", "p7", "p8", "p11"];
export const samplePosts: Post[] = ([
  post("p1", people.harin, "첫 출근 날 입었어요. 니트가 얇아서 코트 안에 입어도 안 껴요.", { top: pick("vneck", "연회색"), bottom: pick("wide-slacks", "베이지", "S", 3), outer: pick("long-coat", "차콜", "S") }, true, 128, "polaroid"),
  post("p2", people.minjae, "청바지에 셔츠 재킷 하나 걸치면 끝.", { top: pick("oxford", "화이트", "L"), bottom: pick("wide-denim", "진청", "M", 2), outer: pick("shirt-jacket", "네이비", "L") }, true, 94, "magazine", true),
  post("p3", people.sua, "살까 말까 고민 중인데 어때요?", { top: pick("knit", "올리브", "S"), bottom: pick("pleats-skirt", "장미", "S") }, false, 61, "note"),
  post("p4", people.muheon, "슬랙스 4cm 줄였더니 발목에 딱 떨어져요.", { top: pick("knit", "네이비", "S"), bottom: pick("slacks", "차콜", "M", 4) }, true, 73, "stamp", true),
  post("p5", people.yuna, "크롭 재킷에는 와이드가 제일 좋네요.", { top: pick("vneck", "와인"), bottom: pick("wide-denim", "인디고", "S", 4), outer: pick("crop-jacket", "블랙", "M") }, true, 152, "magazine", true),
  post("p6", people.jihun, "면접 때 입을 옷 골라 봤어요.", { top: pick("oxford", "하늘"), bottom: pick("tapered", "네이비") }, false, 47, "news"),
  post("p7", people.seoyeon, "작은 키에도 롱 코트 됩니다. 밑단만 줄이세요.", { top: pick("knit", "크림", "S"), bottom: pick("tapered", "블랙", "S", 6), outer: pick("long-coat", "베이지", "S") }, true, 210, "magazine"),
  post("p8", people.geonu, "코듀로이의 계절이 왔다", { top: pick("vneck", "연회색", "L"), bottom: pick("corduroy", "브라운", "L") }, true, 88, "polaroid"),
  post("p9", people.naeun, "빨간 재킷 살지 말지 골라 주세요", { top: pick("oxford", "화이트"), bottom: pick("slacks", "블랙"), outer: pick("crop-jacket", "체리") }, false, 134, "stamp"),
  post("p10", people.taeo, "위아래 네이비, 과한가요?", { top: pick("knit", "네이비", "L"), bottom: pick("tapered", "네이비", "L") }, false, 39, "note"),
  post("p11", people.sua, "와이드 슬랙스 한 벌로 일주일 버티기", { top: pick("vneck", "와인", "S"), bottom: pick("wide-slacks", "블랙", "S", 3) }, true, 176, "news"),
  post("p12", people.muheon, "주말엔 카멜", { top: pick("oxford", "하늘"), bottom: pick("wide-denim", "인디고", "L", 3), outer: pick("shirt-jacket", "카멜", "S") }, true, 65, "polaroid"),
] as Post[]).map((item) => ({ ...item, view: arFirst.includes(item.id) ? "ar" : "mannequin" }));
const sampleFriends: Friend[] = [
  { id: "f1", member: person("도하", "male", 174, 66, 27), relation: "친구", shares: true },
  { id: "f2", member: { ...person("엄마", "female", 158, 58, 57), name: "엄마" }, relation: "가족", shares: true },
  { id: "f3", member: people.minjae, relation: "친구", shares: false },
];

const ownReviews: WrittenReview[] = [
  { productId: "own-0", name: "준서", heightCm: 174, size: "M", stars: 5, fit: "맞아요", text: "허리는 딱 맞고 밑단만 3cm 줄였어요." },
  { productId: "own-0", name: "태현", heightCm: 181, size: "L", stars: 4, fit: "맞아요", text: "길이가 넉넉해서 좋아요. 색이 사진보다 조금 밝아요." },
  { productId: "own-1", name: "소민", heightCm: 162, size: "M", stars: 2, fit: "커요", text: "허리가 커서 벨트를 꼭 해야 해요." },
];

type LifeState = {
  looks: Look[];
  photoClothes: PhotoCloth[];
  posts: Post[];
  comments: Record<string, { name: string; text: string }[]>;
  reviews: WrittenReview[];
  repairReviews: WrittenRepairReview[];
  friends: Friend[];
  gifts: Gift[];
  repairs: Repair[];
  searches: string[];
  /** 이 브라우저가 오늘 인기 검색어에 보탠 말. 같은 말을 하루에 한 번만 센다. */
  counted: { day: string; words: string[] };
  taste: string | null;
  /** 옷장에서 옆에 세워 함께 입어 볼 친구 */
  togetherId: string | null;
  /** 켜고 끄거나 하나를 고른 값. 예: "coupon:welcome" = "yes", "follow:느린오후" = "yes" */
  marks: Record<string, string>;
  mark: (key: string, value?: string) => void;
  put: (change: Partial<Omit<LifeState, "mark" | "put" | "reset">>) => void;
  reset: () => void;
};

/** 연습 서버의 룩북에 처음부터 있는 예시 */
const sampleLook: Look = { id: "look1", name: "출근하는 날", outfit: { top: pick("oxford", "화이트"), bottom: pick("slacks", "차콜", "M", 4) } };

const empty = () => ({
  looks: SERVER ? [] : [sampleLook],
  photoClothes: [], posts: samplePosts,
  comments: { p1: [{ name: "수아", text: "코트 색 뭐예요?" }, { name: "하린", text: "차콜이에요." }], p3: [{ name: "유나", text: "올리브 잘 어울려요. 사세요!" }], p9: [{ name: "수아", text: "사세요. 두 번 사세요." }, { name: "민재", text: "검정 바지랑 딱이에요." }], p7: [{ name: "하린", text: "몇 cm 줄이셨어요?" }, { name: "서연", text: "6cm요!" }] },
  reviews: ownReviews, repairReviews: [], friends: sampleFriends, gifts: [], repairs: [], searches: [], counted: { day: "", words: [] }, taste: null, togetherId: null, marks: {},
});

export const useLife = create<LifeState>()(
  persist(
    (set) => ({
      ...empty(),
      mark: (key, value = "") => set((state) => ({ marks: { ...state.marks, [key]: value } })),
      put: (change) => set(change),
      reset: () => set(empty()),
    }),
    {
      name: "takealook-life-v6", storage: createJSONStorage(() => localStorage), version: 2,
      // 예시 룩과, 예시 그림으로 넣었던 옷이 이미 적힌 브라우저에서도 뺀다.
      migrate: (saved) => {
        const before = saved as LifeState;
        const state = { ...before, photoClothes: before.photoClothes.filter(({ photo }) => !!photo) };
        return SERVER ? { ...state, looks: state.looks.filter(({ id }) => id !== sampleLook.id) } : state;
      },
    },
  ),
);

/** 켜고 끄는 값 하나 */
export function useMark(key: string): [string, (value: string) => void] {
  const value = useLife((state) => state.marks[key] ?? "");
  const mark = useLife((state) => state.mark);
  return [value, (next) => mark(key, next)];
}

/** 이름에서 늘 같은 숫자를 만든다. 조회수처럼 서버가 줄 값을 대신한다. */
export const fakeNumber = (key: string, min: number, max: number) => {
  let hash = 7;
  for (const letter of key) hash = (hash * 31 + letter.charCodeAt(0)) >>> 0;
  return min + (hash % (max - min + 1));
};

/** 배송 단계를 저장하는 이름. 한 주문에 여러 가게의 옷이 있으면 가게마다 따로 보낸다. */
export const shipKey = (orderId: string, shopName: string) => `ship:${orderId}:${shopName}`;
/** 후기의 번호. 판매자의 답글과 신고도 이 이름으로 적는다. */
export const reviewKey = (productId: string, name: string) => `${productId}:${name}`;
/** 산 사이즈가 어땠는지 화면에 적는 말 */
export const reviewFitNames: Record<ReviewFit, string> = { small: "작아요", right: "맞아요", large: "커요" };
/** 운영자가 이상 거래를 정한 결과를 적는 칸 */
export const tradeKey = (id: string) => `trade:${id}`;
export const tradeResults = { ok: "정상 거래로 처리했어요.", hold: "거래를 보류하고 손님과 판매자에게 알렸어요." } as const;
/** 운영자가 보류한 주문. 확인이 끝날 때까지 판매자가 보낼 수 없다. */
export const isHeld = (marks: Record<string, string>, orderId: string) => marks[tradeKey(orderId)] === tradeResults.hold;

// 탭을 두 개 열어 두면 먼저 연 탭이 옛 값을 통째로 덮어쓴다. 다른 탭이 적은 값을 읽어 와서 맞춘다.
// 조명처럼 잇달아 바뀌는 값은 멈춘 뒤에 한 번만 읽는다.
if (typeof window !== "undefined") {
  let waiting: ReturnType<typeof setTimeout> | undefined;
  window.addEventListener("storage", ({ key }) => {
    if (key !== useLife.persist.getOptions().name) return;
    clearTimeout(waiting);
    waiting = setTimeout(() => void useLife.persist.rehydrate(), 200);
  });
}
