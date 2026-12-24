import { BadRequestException } from "@nestjs/common";

/*
 * 화면과 껄룩이 서버가 주고받는 값. web/src/features/clerk/agent-contract.ts와 같은 모양이다.
 * 답은 SSE이고, 한 덩어리가 "data: {ClerkEvent JSON}"과 빈 줄이다. 답은 반드시 done이나 error로 끝난다.
 */

export type PageView = { path: string; productId?: string; size?: string; visibleProductIds: string[] };
export type ClerkRequest = { conversationId: string; text: string; imageUrls: string[]; page: PageView };

export type PointTarget = { kind: "product"; productId: string } | { kind: "size"; size: string } | { kind: "sizeTable" };
export type NewCartItem = { productId: string; size: string; colorName: string; hemCutCm: number };
/** 손님이 눌러야만 하는 일. 서버는 제안만 하고, 실제로 바꾸는 요청은 손님이 누른 뒤에 화면이 보낸다. */
export type ClerkOffer =
  | { kind: "addToCart"; label: string; item: NewCartItem }
  | { kind: "wear"; label: string; item: NewCartItem }
  | { kind: "askSeller"; label: string; productId: string; topic: string; title: string; question: string }
  | { kind: "open"; label: string; path: string }
  | { kind: "say"; label: string };
export type Basis = { label: string; value: string };

export type ClerkEvent =
  | { type: "working"; text: string }
  | { type: "say"; text: string; basis?: Basis }
  | { type: "products"; productIds: string[] }
  | { type: "go"; path: string }
  | { type: "point"; target: PointTarget }
  | { type: "offer"; offers: ClerkOffer[] }
  | { type: "done" }
  | { type: "error"; code: string; message: string };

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

  const conversationId = check<string>(typeof given.conversationId === "string" && /^[\w-]{8,64}$/.test(given.conversationId), given.conversationId, "conversationId는 8~64자의 영문, 숫자, -, _여야 합니다.");
  const imageUrls = check<string[]>(isList(given.imageUrls ?? [], MAX_PHOTOS, 2_000), given.imageUrls ?? [], `imageUrls는 주소 ${MAX_PHOTOS}개까지의 배열이어야 합니다.`);
  const text = typeof given.text === "string" ? given.text.trim() : "";
  if (typeof given.text !== "string" || text.length > MAX_TEXT) wrong.push(`text는 ${MAX_TEXT}자까지의 글이어야 합니다.`);
  else if (text === "" && Array.isArray(imageUrls) && imageUrls.length === 0) wrong.push("text나 imageUrls 가운데 하나는 있어야 합니다.");
  const path = check<string>(isShort(page.path, 500), page.path, "page.path가 있어야 합니다.");
  const productId = check<string | undefined>(page.productId === undefined || isShort(page.productId, 100), page.productId, "page.productId는 100자까지의 글이어야 합니다.");
  const size = check<string | undefined>(page.size === undefined || isShort(page.size, 20), page.size, "page.size는 20자까지의 글이어야 합니다.");
  const visibleProductIds = check<string[]>(isList(page.visibleProductIds, MAX_VISIBLE, 100), page.visibleProductIds, `page.visibleProductIds는 상품 번호 ${MAX_VISIBLE}개까지의 배열이어야 합니다.`);

  if (wrong.length > 0) throw new BadRequestException({ code: "BAD_REQUEST", message: "입력한 값을 확인해 주세요.", details: wrong });
  return { conversationId, text, imageUrls, page: { path, productId, size, visibleProductIds } };
}

export const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
