import type { NewRepairReview, RepairReview, RepairShop, Shipment } from "../../api/contract";

/* 연습 서버의 수선집 후기 규칙. 실제 서버를 쓸 때는 서버가 정하고 화면은 받은 값을 보여 주기만 한다. */

export type WrittenRepairReview = { orderId: string; shopId: string; name: string; stars: number; text: string; createdAt: string };

const sample = (shopId: string, at: number, name: string, stars: number, text: string): WrittenRepairReview =>
  ({ orderId: `sample-${shopId}-${at}`, shopId, name, stars, text, createdAt: `2026-12-${28 - at * 3}T03:00:00.000Z` });
/** 임시: 연습 서버에서 별점과 후기가 보이게 넣은 예시. 연습 서버를 없앨 때 함께 지운다. */
export const sampleRepairReviews: WrittenRepairReview[] = [
  sample("a", 0, "민지", 5, "밑단을 딱 말한 만큼 줄여 주셨어요."),
  sample("a", 1, "서연", 4, "박음질이 원래 것처럼 깔끔해요."),
  sample("a", 2, "현우", 5, "이틀 만에 받았고 길이도 잘 맞아요."),
  sample("b", 0, "지호", 4, "하루 만에 끝나서 좋았어요."),
  sample("b", 1, "수아", 5, "급하게 맡겼는데 꼼꼼하게 해 주셨어요."),
  sample("b", 2, "도윤", 3, "빠르지만 실 색이 조금 달랐어요."),
  sample("c", 0, "하린", 5, "청바지 밑단 모양을 그대로 살려 주셨어요."),
  sample("c", 1, "태현", 5, "시간은 걸려도 손바느질이 정말 고와요."),
  sample("c", 2, "소민", 4, "결과는 만족하는데 나흘 걸렸어요."),
];

/** 최근 후기 먼저. 이름은 첫 글자만 남긴다. */
export const reviewsOfShop = (all: WrittenRepairReview[], shopId: string, me: string | null): RepairReview[] =>
  all.filter((review) => review.shopId === shopId).toSorted((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map(({ orderId, name, stars, text, createdAt }) => ({ id: orderId, name: `${[...name][0]}**`, stars, text, mine: name === me, createdAt }));

/** 별점 평균과 후기 수는 후기에서 센다. 후기가 없으면 평균은 모르는 값(null)이다. */
export function shopView({ id, name, days, extra }: Pick<RepairShop, "id" | "name" | "days" | "extra">, reviews: { stars: number }[]): RepairShop {
  const starAverage = reviews.length ? reviews.reduce((sum, { stars }) => sum + stars, 0) / reviews.length : null;
  return { id, name, days, extra, starAverage, reviewCount: reviews.length };
}

/** 밑단을 줄인 옷이 든 배송이 모두 도착했는지. 판매자가 취소한 배송은 빼고 본다. */
export const hemArrived = (shipments: Pick<Shipment, "itemIds" | "status" | "canceledAt">[], hemIds: string[]) => {
  const hemmed = shipments.filter(({ itemIds, canceledAt }) => !canceledAt && itemIds.some((id) => hemIds.includes(id)));
  return hemmed.length > 0 && hemmed.every(({ status }) => status === "delivered");
};

/** 후기를 쓸 주문의 상태 */
export type RepairState = { repaired: boolean; arrived: boolean; reviewed: boolean };

/** 후기를 쓸 수 없으면 쇼핑몰 서버와 같은 [상태, 코드, 말]. 쓸 수 있으면 null. order는 없는 주문이면 undefined */
export function repairReviewRefusal({ stars, text }: NewRepairReview, order: RepairState | undefined): [number, string, string] | null {
  const length = typeof text === "string" ? text.trim().length : 0;
  if (!Number.isInteger(stars) || stars < 1 || stars > 5 || length < 1 || length > 300) return [400, "BAD_REQUEST", "입력한 값을 확인해 주세요."];
  if (!order) return [404, "ORDER_NOT_FOUND", "없는 주문이에요."];
  if (!order.repaired) return [409, "NO_REPAIR", "수선을 맡긴 주문이 아니에요."];
  if (order.reviewed) return [409, "ALREADY_REVIEWED", "이미 후기를 쓴 주문이에요."];
  if (!order.arrived) return [409, "NOT_DELIVERED", "수선한 옷을 받은 뒤에 후기를 쓸 수 있어요."];
  return null;
}
