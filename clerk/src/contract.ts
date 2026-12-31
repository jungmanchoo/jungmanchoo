import { BadRequestException } from "@nestjs/common";
import type { Color, Kind } from "./garment.js";
import { isInline } from "./photo.js";

/*
 * 화면과 껄룩이 서버가 주고받는 값. 기준은 화면의 web/src/features/clerk/agent-contract.ts이고, 바꾸면 docs/api.md 10번까지 셋을 같이 고친다.
 * 답은 SSE이고, 한 덩어리가 "data: {ClerkEvent JSON}"과 빈 줄이다. 답은 반드시 done이나 error로 끝난다.
 */

export type PageView = { path: string; productId?: string; size?: string; /** 상품 화면에서 손님이 고른 색 */ colorName?: string; visibleProductIds: string[] };
/** imageUrls는 화면이 줄인 사진의 data URL이나, 정해 둔 곳에 있는 사진의 주소 */
export type ClerkRequest = { conversationId: string; text: string; imageUrls: string[]; page: PageView };

export type PointTarget = { kind: "product"; productId: string } | { kind: "size"; size: string } | { kind: "sizeTable" };
export type NewCartItem = { productId: string; size: string; colorName: string; hemCutCm: number };
/** 기억할 취향. 모양은 화면의 web/src/api/contract.ts와 같다. text는 손님에게 다시 보여 줄 문장이고, likes는 좋아하면 true, 피하면 false. maxPrice는 이 값(원) 아래를 좋아한다는 뜻이다. */
export type NewMemory = { text: string; likes: boolean; conditions: { kinds?: Kind[]; types?: string[]; colors?: Color[]; maxPrice?: number } };
/** 손님이 눌러야만 하는 일. 서버는 제안만 하고, 실제로 바꾸는 요청은 손님이 누른 뒤에 화면이 보낸다. */
export type ClerkOffer =
  | { kind: "addToCart"; label: string; item: NewCartItem }
  | { kind: "wear"; label: string; item: NewCartItem }
  | { kind: "askSeller"; label: string; productId: string; topic: string; title: string; question: string }
  | { kind: "remember"; label: string; memory: NewMemory }
  | { kind: "open"; label: string; path: string }
  | { kind: "say"; label: string };
export type Basis = { label: string; value: string };

export type ClerkEvent =
  | { type: "working"; text: string }
  | { type: "say"; text: string; basis?: Basis }
  | { type: "products"; productIds: string[] }
  | { type: "compare"; productIds: string[]; rows: { label: string; values: (string | null)[] }[]; pick: string | null }
  | { type: "notFound"; conditions: string[] }
  | { type: "go"; path: string }
  | { type: "point"; target: PointTarget }
  | { type: "offer"; offers: ClerkOffer[] }
  | { type: "done" }
  | { type: "error"; code: string; message: string };

/** 로그인하지 않은 손님의 대화는 이 번호로만 구별하므로, 남이 짐작할 수 없는 값이어야 한다. */
const isUuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const MAX_TEXT = 1_000;
const MAX_PHOTOS = 3;
const MAX_VISIBLE = 100;

/** 화면이 보낸 값을 확인한다. 틀린 칸은 모두 모아 한 번에 알린다. */
export function parseRequest(body: unknown): ClerkRequest {
  const wrong: string[] = [];
  const given = isRecord(body) ? body : {};
  const page = isRecord(given.page) ? given.page : {};
  const check = <T>(ok: boolean, value: unknown, problem: string) => { if (!ok) wrong.push(problem); return value as T; };
  const isShort = (value: unknown, max: number): value is string => typeof value === "string" && value.length > 0 && value.length <= max;
  const isList = (value: unknown, count: number, length: number) => Array.isArray(value) && value.length <= count && value.every((one) => isShort(one, length));

  const conversationId = check<string>(typeof given.conversationId === "string" && isUuid.test(given.conversationId), given.conversationId, "conversationId는 crypto.randomUUID()로 만든 값이어야 합니다.");
  // data URL의 길이는 본문의 크기(app.module.ts)로 막는다.
  const photos: unknown = given.imageUrls ?? [];
  const imageUrls = check<string[]>(Array.isArray(photos) && photos.length <= MAX_PHOTOS && photos.every((one) => isShort(one, 2_000) || (typeof one === "string" && isInline(one))), photos, `imageUrls는 사진의 주소나 data URL ${MAX_PHOTOS}개까지의 배열이어야 합니다.`);
  const text = typeof given.text === "string" ? given.text.trim() : "";
  if (typeof given.text !== "string" || text.length > MAX_TEXT) wrong.push(`text는 ${MAX_TEXT}자까지의 글이어야 합니다.`);
  else if (text === "" && Array.isArray(imageUrls) && imageUrls.length === 0) wrong.push("text나 imageUrls 가운데 하나는 있어야 합니다.");
  const path = check<string>(isShort(page.path, 500), page.path, "page.path가 있어야 합니다.");
  const productId = check<string | undefined>(page.productId === undefined || isShort(page.productId, 100), page.productId, "page.productId는 100자까지의 글이어야 합니다.");
  const size = check<string | undefined>(page.size === undefined || isShort(page.size, 20), page.size, "page.size는 20자까지의 글이어야 합니다.");
  const colorName = check<string | undefined>(page.colorName === undefined || isShort(page.colorName, 50), page.colorName, "page.colorName은 50자까지의 글이어야 합니다.");
  const visibleProductIds = check<string[]>(isList(page.visibleProductIds, MAX_VISIBLE, 100), page.visibleProductIds, `page.visibleProductIds는 상품 번호 ${MAX_VISIBLE}개까지의 배열이어야 합니다.`);

  if (wrong.length > 0) throw new BadRequestException({ code: "BAD_REQUEST", message: "입력한 값을 확인해 주세요.", details: wrong });
  return { conversationId, text, imageUrls, page: { path, productId, size, colorName, visibleProductIds } };
}

export const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
