/* 주문 금액을 정하는 임시 값. 서버가 생기면 서버로 옮긴다. */
export const HEM_PRICE = 3000;
export const coupons = [
  { id: "welcome", name: "첫 주문 5,000원", minus: 5000, over: 30000 },
  { id: "winter", name: "겨울옷 10,000원", minus: 10000, over: 100000 },
  { id: "hem", name: "수선비 무료", minus: 3000, over: 0 },
];
export const payWays = { card: "신용카드", bank: "계좌 이체", easy: "간편 결제" };
export const repairShops = [
  { id: "a", name: "동네바늘", stars: 5, days: 2, extra: 0 },
  { id: "b", name: "고운수선", stars: 4, days: 1, extra: 2000 },
  { id: "c", name: "한땀공방", stars: 5, days: 4, extra: 1000 },
];

export const daysText = (days: number) => (days === 1 ? "하루" : `${days}일`);

/** 판매자가 보낸 쿠폰. 그 가게의 옷에만 쓴다. 금액은 숫자로, 가게 이름은 따로 저장하고 보여 줄 이름은 여기서 만든다. */
export const sellerCouponOf = (marks: Record<string, string>) =>
  marks.sellerCoupon ? { id: "seller", name: `${marks.sellerCouponShop} ${Number(marks.sellerCoupon).toLocaleString("ko-KR")}원`, minus: Number(marks.sellerCoupon), over: 10000, brand: marks.sellerCouponShop } : null;
