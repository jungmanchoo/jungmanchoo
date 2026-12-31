import type { NewCartItem, NewMemory } from "@/api/contract";
import type { Size } from "@/features/catalog/catalog-types";

/*
 * 화면과 껄룩이 에이전트가 주고받는 값.
 * 손님이 말하면 화면이 ClerkRequest를 보내고, 에이전트는 ClerkEvent를 하나씩 흘려보낸다.
 * POST /clerk/messages의 답은 SSE(text/event-stream)이고, 한 덩어리가 "data: {ClerkEvent JSON}"과 빈 줄이다. 마지막에는 꼭 done이나 error가 온다.
 * 둘 다 없이 연결이 닫히면 답하다가 끊긴 것이다. 화면은 마지막 이벤트를 받고 20초 동안 소식이 없으면 연결을 끊으므로, 오래 걸리면 서버가 10초쯤마다 working을 보낸다.
 * 답하는 중에 손님이 새로 말하면 화면이 앞 연결을 끊고, 서버도 거기서 멈춘다.
 * 서버 주소가 없으면 practice-agent.ts가 낱말 규칙으로 답한다.
 */

/** 손님이 지금 보고 있는 것. "이거", "여기 있는 거"를 알아들으려면 있어야 한다. */
export type PageView = {
  path: string;
  /** 상품 화면이면 그 상품 */
  productId?: string;
  size?: Size;
  /** 상품 화면에서 손님이 고른 색 */
  colorName?: string;
  /** 화면 안에 보이는 상품. 위에서부터 */
  visibleProductIds: string[];
};
/** conversationId는 창 하나의 대화를 묶는 번호. "더 싼 거"처럼 이어지는 말을 서버가 알아듣는 데 쓴다. */
export type ClerkRequest = {
  conversationId: string;
  text: string;
  /** 손님이 말과 함께 보낸 사진. 화면이 줄인 사진의 data URL이나, 서버가 정해 둔 곳에 있는 사진의 주소. 세 장까지이고, 없으면 빈 배열 */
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
  /** 손님이 누르면 화면이 memory를 고치지 않고 POST /me/memories로 보낸다. */
  | { kind: "remember"; label: string; memory: NewMemory }
  | { kind: "open"; label: string; path: string }
  | { kind: "say"; label: string };

export type ClerkEvent =
  /** 도구를 부르는 동안 손님에게 보이는 말. 예: "맞는 사이즈를 재 보고 있어요" */
  | { type: "working"; text: string }
  | { type: "say"; text: string; basis?: { label: string; value: string } }
  | { type: "products"; productIds: string[] }
  /** 바로 앞에 보여 준 옷을 견준 표. 세 벌까지고, values는 productIds와 같은 순서다. 모르는 값은 null. pick은 권하는 옷의 번호고, 권할 까닭이 없으면 null. 까닭은 앞의 말에 있다. 말(say) 뒤에 온다. */
  | { type: "compare"; productIds: string[]; rows: { label: string; values: (string | null)[] }[]; pick: string | null }
  /** 옷을 하나도 못 찾았을 때 알아들은 조건. 예: ["검은색", "코트"]. 말(say) 뒤에 한 번 오고, 알아들은 조건이 없으면 오지 않는다. */
  | { type: "notFound"; conditions: string[] }
  | { type: "go"; path: string }
  | { type: "point"; target: PointTarget }
  | { type: "offer"; offers: ClerkOffer[] }
  /** 답이 끝났다. */
  | { type: "done" }
  /** 답하지 못했다. message는 개발자가 보는 말이고 손님에게는 보이지 않는다. */
  | { type: "error"; code: string; message: string };
