/* 주문 금액을 정하는 임시 값. 서버가 생기면 서버로 옮긴다. */
export const HEM_PRICE = 3000;
export const coupons = [
  { id: "welcome", name: "첫 주문 5,000원", minus: 5000, over: 30000 },
  { id: "winter", name: "겨울옷 10,000원", minus: 10000, over: 100000 },
  { id: "hem", name: "수선비 무료", minus: 3000, over: 0 },
];
export const payWays = { card: "신용카드", bank: "계좌 이체", easy: "간편 결제" };
export const repairShops = [
  { id: "a", name: "동네바늘", stars: 5, days: "2일", extra: 0 },
  { id: "b", name: "고운수선", stars: 4, days: "하루", extra: 2000 },
  { id: "c", name: "한땀공방", stars: 5, days: "4일", extra: 1000 },
];
