import type { CartItem } from "@/api/contract";
import { HEM_PRICE } from "@/features/checkout/order-rules";

/** 밑단을 줄이면 수선비까지 더한 한 줄의 값 */
export const priceOf = ({ product, hemCutCm, quantity }: CartItem) => (product.salePrice + (hemCutCm > 0 ? HEM_PRICE : 0)) * quantity;

/** 고른 옷의 금액. 쿠폰까지 넣은 결제 금액은 서버가 계산한다. */
export function amountOf(lines: CartItem[]) {
  const goods = lines.reduce((sum, line) => sum + line.product.salePrice * line.quantity, 0);
  const hems = lines.reduce((sum, line) => sum + (line.hemCutCm > 0 ? HEM_PRICE * line.quantity : 0), 0);
  return { goods, hems, total: goods + hems, count: lines.reduce((sum, line) => sum + line.quantity, 0) };
}

// 수선만 다르게 두 줄 담은 같은 옷은 합쳐서 재고와 견준다.
const sameCloth = (a: CartItem, b: CartItem) => a.product.id === b.product.id && a.size === b.size && a.colorName === b.colorName;
/** 남은 것보다 많이 담았으면 남은 수. 재고를 모르거나 넉넉하면 null */
export function leftIfOver(cart: CartItem[], line: CartItem) {
  const asked = cart.filter((other) => sameCloth(line, other) && (other.checked || other === line)).reduce((sum, { quantity }) => sum + quantity, 0);
  return line.left !== null && asked > line.left ? line.left : null;
}
