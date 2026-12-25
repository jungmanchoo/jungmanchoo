import { z } from "zod";
import { type CartItem, readCart } from "../cart/cart.js";
import type { Connection } from "../db.js";

/** 밑단 한 벌을 줄이는 값(원). 임시 값이고, 팀이 정하면 바꾼다(docs/api.md 14번). */
const HEM_PRICE = 3000;
/** 배송비(원). 임시 값 */
const SHIPPING = 0;

export const quoteSchema = z.object({ couponId: z.uuid("쿠폰 번호가 아니에요.").nullable(), repairShopId: z.uuid("수선집 번호가 아니에요.").nullable() });
export type QuoteRequest = z.infer<typeof quoteSchema>;

export type Coupon = { id: string; name: string; brand: null; minus: number; over: number; usable: boolean; state: "available" | "used" };
export type Quote = { items: CartItem[]; goods: number; hems: number; discount: number; shipping: number; total: number; coupons: Coupon[] };

const sum = (numbers: number[]) => numbers.reduce((total, each) => total + each, 0);

/** 지금 주문하면 낼 돈. 화면에 보여 줄 때와 주문할 때 같은 계산을 쓴다. */
export async function calculate(db: Connection, userId: string, { couponId, repairShopId }: QuoteRequest) {
  const items = await readCart(db, { userId }, true);
  const repairShop = repairShopId ? await db.repairShop.findUnique({ where: { id: repairShopId } }) : null;
  const goods = sum(items.map(({ product, quantity }) => product.salePrice * quantity));
  const hemCount = sum(items.map(({ hemCutCm, quantity }) => (hemCutCm > 0 ? quantity : 0)));
  const hems = hemCount > 0 ? HEM_PRICE * hemCount + (repairShop?.extraPrice ?? 0) : 0;

  // 취소한 주문에 쓴 쿠폰은 다시 쓸 수 있다.
  const owned = await db.userCoupon.findMany({ where: { userId }, include: { coupon: true, orders: { where: { canceledAt: null }, select: { id: true } } }, orderBy: { id: "asc" } });
  const coupons = owned
    .filter(({ orders }) => orders.length === 0)
    .map(({ id: userCouponId, coupon: { id, name, minus, over, needsHem } }) => ({ userCouponId, id, name, brand: null, minus, over, usable: goods >= over && (!needsHem || hems > 0), state: "available" as const }))
    .sort((a, b) => Number(b.usable) - Number(a.usable));
  const used = coupons.find(({ id, usable }) => usable && id === couponId);
  const discount = Math.min(goods + hems, used?.minus ?? 0);
  return {
    items, goods, hems, discount, shipping: SHIPPING, total: goods + hems + SHIPPING - discount, coupons,
    userCouponId: used?.userCouponId ?? null,
    needsRepairShop: hemCount > 0 && !repairShop,
    repairShopId: hemCount > 0 ? (repairShop?.id ?? null) : null,
  };
}
