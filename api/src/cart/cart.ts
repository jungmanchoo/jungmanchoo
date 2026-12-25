import type { Connection, Db } from "../db.js";
import type { Page } from "../page.js";
import { isOnSale, type Product, readProducts } from "../products/product.js";

/** docs/api.md 4번의 CartItem */
export type CartItem = {
  id: string;
  product: Product;
  size: string;
  colorName: string;
  hemCutCm: number;
  quantity: number;
  checked: boolean;
  left: number | null;
};

export const MAX_QUANTITY = 99;

/** 장바구니의 주인. 회원이거나, 로그인하지 않은 손님(guests.ts) */
export type Owner = { userId: string; guestId?: undefined } | { guestId: string; userId?: undefined };

/** 한 손님의 장바구니와 주문을 바꾸는 일을 한 번에 하나씩 한다. 단추를 두 번 누르거나 두 기기에서 동시에 눌러도 섞이지 않는다. */
export const changeAlone = <T>(db: Db, { userId, guestId }: Owner, change: (tx: Connection) => Promise<T>) =>
  db.$transaction(async (tx) => {
    if (userId) await tx.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR NO KEY UPDATE`;
    else await tx.$queryRaw`SELECT id FROM guests WHERE id = ${guestId}::uuid FOR NO KEY UPDATE`;
    return change(tx);
  });

/** 담은 순서대로 읽는다. variantId는 재고를 줄일 때 쓰고 화면에는 보내지 않는다. */
export async function readCart(db: Connection, owner: Owner, onlyChecked = false): Promise<(CartItem & { variantId: string })[]> {
  const lines = await db.cartItem.findMany({
    where: { ...owner, ...(onlyChecked && { checked: true }) },
    include: { variant: { include: { size: true, color: true, product: { select: { status: true, brand: { select: { status: true } } } } } } },
    orderBy: { id: "asc" },
  });
  const products = new Map((await readProducts(db, [...new Set(lines.map(({ variant }) => variant.productId))])).map((product) => [product.id, product]));
  return lines.map(({ id, variantId, variant, hemCutCm, quantity, checked }) => ({
    id, variantId, hemCutCm, quantity, checked,
    // 장바구니의 옷은 상품이 지워지면 함께 지워지므로 늘 있다.
    product: products.get(variant.productId)!,
    size: variant.size.label,
    colorName: variant.color.name,
    left: isOnSale(variant.product) ? variant.stock : 0,
  }));
}

export const toCartItem = ({ variantId: _, ...item }: CartItem & { variantId: string }): CartItem => item;

/** 장바구니는 나누지 않고 한 번에 다 준다. */
export async function cartPage(db: Connection, owner: Owner): Promise<Page<CartItem>> {
  const items = (await readCart(db, owner)).map(toCartItem);
  return { items, nextCursor: null, total: items.length };
}
