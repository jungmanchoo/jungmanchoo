import type { NewCartItem } from "@/api/contract";
import type { Size } from "@/features/catalog/catalog-types";

/*
 * 화면과 껄룩이 에이전트가 주고받는 값.
 * 손님이 말하면 화면이 ClerkRequest를 보내고, 에이전트는 ClerkEvent를 하나씩 흘려보낸다.
 * POST /clerk/messages의 답은 SSE(text/event-stream)이고, 한 덩어리가 "data: {ClerkEvent JSON}"과 빈 줄이다. 연결을 닫으면 답이 끝난 것이다.
 * 서버 주소가 없으면 practice-agent.ts가 낱말 규칙으로 답한다.
 */

/** 손님이 지금 보고 있는 것. "이거", "여기 있는 거"를 알아들으려면 있어야 한다. */
export type PageView = {
  path: string;
  /** 상품 화면이면 그 상품 */
  productId?: string;
  size?: Size;
  /** 화면 안에 보이는 상품. 위에서부터 */
  visibleProductIds: string[];
};
/** conversationId는 창 하나의 대화를 묶는 번호. "더 싼 거"처럼 이어지는 말을 서버가 알아듣는 데 쓴다. */
export type ClerkRequest = {
  conversationId: string;
  text: string;
  /** 손님이 말과 함께 보낸 사진의 주소. 사진이 없으면 빈 배열이고, 사진 올리는 화면이 생기기 전까지는 늘 비어 있다. */
  imageUrls: string[];
  page: PageView;
};

/** 껄룩이가 걸어가서 가리킬 수 있는 곳 */
export type PointTarget = { kind: "product"; productId: string } | { kind: "size"; size: Size } | { kind: "sizeTable" };

/** 손님이 눌러야만 하는 일. 에이전트는 제안만 하고, 실제로 바꾸는 요청은 손님이 누른 뒤에 화면이 보낸다. */
export type ClerkOffer =
  | { kind: "addToCart"; label: string; item: NewCartItem }
  | { kind: "wear"; label: string; item: NewCartItem }
  | { kind: "askSeller"; label: string; productId: string; topic: string; title: string; question: string }
  | { kind: "open"; label: string; path: string }
  | { kind: "say"; label: string };

export type ClerkEvent =
  /** 도구를 부르는 동안 손님에게 보이는 말. 예: "맞는 사이즈를 재 보고 있어요" */
  | { type: "working"; text: string }
  | { type: "say"; text: string; basis?: { label: string; value: string } }
  | { type: "products"; productIds: string[] }
  | { type: "go"; path: string }
  | { type: "point"; target: PointTarget }
  | { type: "offer"; offers: ClerkOffer[] };
