/** 아직 겉모습만 있는 기능을 사이트에 보일지. 12월 30일 발표에서 진짜처럼 보이지 않게 잠시 숨긴다. 실제로 되게 만든 기능부터 true로 바꾼다. */
export const shows: Record<"today" | "alerts" | "photoSearch" | "gift" | "askSeller" | "friends", boolean> = {
  /** 오늘 뭐 입지 */
  today: false,
  /** 알림함, 새 옷 알림, 재입고 알림 */
  alerts: false,
  /** 사진으로 찾기 */
  photoSearch: false,
  /** 선물하기와 선물 받기 */
  gift: false,
  /** 판매자에게 묻기와 내 질문 */
  askSeller: false,
  /** 옷장에서 친구와 함께 입기와 마이페이지의 친구. 친구를 맺는 서버가 없어서 예시 세 명만 나온다. */
  friends: false,
};
