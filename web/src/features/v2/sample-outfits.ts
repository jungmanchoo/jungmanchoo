import { type Pick, productOf } from "./sample-chat";
import { type Cover, looks, photo, walkingCoat, warmKnit } from "./sample-home";
import type { Day } from "./sample-looklog";

/* 임시: 이 파일의 코디와 까닭은 모두 디자인의 예시다. 코디를 서버에 이을 때 지운다(docs/specs/web-v2.md의 "코디").
   사진이 없는 옷(토트백, 기모 이너, 기모 슬랙스, 니트 집업, 운동복 바지)은 사진이 있는 비슷한 예시 옷으로 바꿨다. */

/** 입는 날과 스타일이 비슷한 코디끼리 묶는다. 룩로그로 이어 갈 때 먼저 보여 줄 날과 스타일이기도 하다. */
const moods = { neat: { day: "출근", style: "테일러드룩" }, easy: { day: "주말", style: "놈코어룩" } } satisfies Record<string, { day: Day; style: string }>;

export type Outfit = { id: string; title: string; note: string; cover: Cover; /** 사진 아래와 제목 줄의 색 */ color: string; light?: boolean; mood: keyof typeof moods; picks: Pick[]; /** 내 룩북에 있거나 룩로그에서 온 코디 */ from?: "내 룩북" | "룩로그" };

const pick = (id: string, reason = productOf(id).reason): Pick => ({ id, reason });
const ofHome = (id: keyof typeof looks, mood: Outfit["mood"], picks: Pick[]): Outfit => ({ ...looks[id], mood, picks });
const ofLog = (id: string, title: string, who: string, mood: Outfit["mood"], cover: Cover, color: string, light: boolean, picks: Pick[]): Outfit => ({ id, title, note: `${who}님의 코디`, cover, color, light, mood, picks, from: "룩로그" });

const outfits: Outfit[] = [
  ofHome("winter-work", "neat", [pick("half-coat", "정장에도 니트에도 어울려요"), pick("cashmere", "셔츠 없이도 단정해 보여요"), pick("slacks"), pick("loafer", "전체 분위기를 깔끔하게 잡아줘요")]),
  ofHome("warm-slim", "neat", [pick("short-padding", "허리선이 보여 부해 보이지 않아요"), pick("long-coat"), pick("turtle", "두꺼운 니트 대신 껴입기 좋아요"), pick("slacks", "다리선이 깔끔해요")]),
  ofHome("knit-3days", "easy", [pick("wide-slacks", "첫째 날, 편안한 출근룩"), pick("raw-denim", "둘째 날, 가벼운 주말룩"), pick("blazer", "셋째 날, 단정한 약속룩"), pick("chelsea", "세 코디에 모두 어울려요")]),
  ofHome("first-work", "neat", [pick("blazer", "어떤 하의와도 맞추기 쉬워요"), pick("oxford", "재킷 안에 입기 좋아요"), pick("slacks", "오래 앉아 있어도 편해요"), pick("loafer")]),
  ofHome("low-price", "easy", [pick("sweatshirt", "여러 하의와 돌려 입기 좋아요"), pick("denim"), pick("canvas")]),
  { id: "my-work", title: "겨울 출근룩", note: "니트에 코트를 걸친 한 벌", cover: { ...looks["winter-work"].cover, backdrop: undefined, wall: "camel" }, color: "#e6bf8a", mood: "neat", from: "내 룩북", picks: [pick("half-coat"), pick("cream-knit", "얼굴이 밝아 보여요"), pick("slacks"), pick("chelsea")] },
  ofLog("neat-jacket", "재킷으로 단정하게", "코트입는날", "neat", { photo: photo("blazer") }, "#2b3213", true, [pick("blazer"), pick("oxford", "재킷 안에 입기 좋아요"), pick("wide-slacks"), pick("loafer")]),
  ofLog("neat-coat", "롱코트로 깔끔하게", "니트조아", "neat", walkingCoat, "#c0e3f7", false, [pick("long-coat"), pick("turtle"), pick("slacks", "다리선이 깔끔해요"), pick("chelsea")]),
  { id: "my-walk", title: "주말 산책룩", note: "편하게 걷기 좋은 한 벌", cover: { photo: photo("closet/book-2") }, color: "#dbe8c4", mood: "easy", from: "내 룩북", picks: [pick("cardigan", "입고 벗기 편해요"), pick("sweatshirt"), pick("chino", "오래 걸어도 편해요")] },
  ofLog("easy-knit", "포근한 니트 데일리룩", "주말엔산책", "easy", warmKnit, "#c0e3f7", false, [pick("duffle"), pick("cable"), pick("corduroy")]),
  ofLog("easy-fleece", "플리스로 가볍게", "봄날산책", "easy", { photo: photo("fleece") }, "#bfe0cd", false, [pick("fleece"), pick("sweatshirt"), pick("raw-denim"), pick("canvas")]),
];

export const outfitOf = (id: string) => outfits.find((outfit) => outfit.id === id);
export const outfitPage = (id: string) => `/v2/outfits/${id}`;
/** 룩로그에서 먼저 보여 줄 날과 스타일 */
export const moodOf = ({ mood }: Outfit) => moods[mood];
/** 입는 날과 스타일이 비슷한 다른 코디. 내 룩북의 코디는 로그인한 손님에게만 보인다. */
export const similarOutfits = ({ id, mood }: Outfit, isMember: boolean) => outfits.filter((other) => other.from && other.id !== id && other.mood === mood && (isMember || other.from !== "내 룩북"));
