import type { Connection } from "../db.js";
import { Prisma } from "../generated/prisma/client.js";
import type { PayWay, ShipmentStatus } from "../generated/prisma/enums.js";
import { type Product, readProducts } from "../products/product.js";

export type Receiver = { name: string; phone: string; address: string; addressDetail: string; memo: string };
/** docs/api.md 4번의 Order */
export type Order = {
  id: string;
  orderNumber: string;
  orderedAt: string;
  canceledAt: string | null;
  items: { id: string; productId: string; name: string; color: { name: string; hex: string }; size: string; hemCutCm: number; quantity: number; price: number; product: Product; reviewed: boolean }[];
  shipments: { id: string; brand: string; itemIds: string[]; status: ShipmentStatus; carrier: string | null; trackingNumber: string | null; canceledAt: string | null; cancelReason: string | null }[];
  receiver: Receiver;
  goods: number;
  hems: number;
  discount: number;
  shipping: number;
  total: number;
  payWay: PayWay;
  repairShop: { id: string; name: string; canReview: boolean } | null;
};

/** 수선한 옷을 모두 받았는지. 판매자가 취소한 배송은 빼고 본다. */
export function gotRepaired(shipments: { status: ShipmentStatus; canceledAt: Date | null; items: { hemCutCm: number }[] }[]) {
  const repaired = shipments.filter(({ canceledAt, items }) => !canceledAt && items.some(({ hemCutCm }) => hemCutCm > 0));
  return repaired.length > 0 && repaired.every(({ status }) => status === "delivered");
}

/** 조건에 맞는 주문을 최근 것부터 읽는다. 번호는 만든 시각 순서라 번호로 줄을 세운다. */
export async function readOrders(db: Connection, where: Prisma.OrderWhereInput, take?: number): Promise<Order[]> {
  const rows = await db.order.findMany({
    where, take, orderBy: { id: "desc" },
    include: { repairShop: { select: { id: true, name: true } }, repairReview: { select: { id: true } }, shipments: { orderBy: { id: "asc" }, include: { brand: true, items: { orderBy: { id: "asc" }, include: { review: { select: { id: true } } } } } } },
  });
  const productIds = rows.flatMap(({ shipments }) => shipments.flatMap(({ items }) => items.map(({ productId }) => productId)));
  const products = new Map((await readProducts(db, [...new Set(productIds)])).map((product) => [product.id, product]));
  return rows.map(({ id, orderNumber, orderedAt, canceledAt, shipments, receiverName, receiverPhone, address, addressDetail, memo, goods, hems, discount, shipping, total, payWay, repairShop, repairReview }) => ({
    id, orderNumber, orderedAt: orderedAt.toISOString(), canceledAt: canceledAt?.toISOString() ?? null,
    items: shipments.flatMap(({ items }) => items.map(({ id, productId, name, colorName, colorHex, sizeLabel, hemCutCm, quantity, price, review }) => ({
      id, productId, name, color: { name: colorName, hex: colorHex }, size: sizeLabel, hemCutCm, quantity, price,
      // 주문한 상품은 DB가 지우지 못하게 막으므로 늘 있다.
      product: products.get(productId)!,
      reviewed: review !== null,
    }))),
    shipments: shipments.map(({ id, brand, items, status, carrier, trackingNumber, canceledAt, cancelReason }) => ({
      id, brand: brand.name, itemIds: items.map((item) => item.id), status, carrier, trackingNumber, canceledAt: canceledAt?.toISOString() ?? null, cancelReason,
    })),
    receiver: { name: receiverName, phone: receiverPhone, address, addressDetail, memo },
    goods, hems, discount, shipping, total, payWay,
    repairShop: repairShop && { ...repairShop, canReview: !repairReview && gotRepaired(shipments) },
  }));
}

/**
 * 재고를 change만큼 더한다. 모르는 재고(null)는 그대로 둔다. short는 모자라서 줄이지 못한 variantId, unknown은 재고를 모르는 variantId다.
 * 모두가 product_id, id 순서로 고쳐야 두 주문이 서로를 기다리다 멈추지 않는다(prisma/README.md).
 */
export async function changeStock(tx: Connection, lines: { productId: string; variantId: string; change: number }[]) {
  const totals = new Map<string, { variantId: string; change: number }>();
  for (const { productId, variantId, change } of lines) {
    const key = `${productId} ${variantId}`;
    totals.set(key, { variantId, change: (totals.get(key)?.change ?? 0) + change });
  }
  // 재고를 고치면 DB가 상품도 잡으므로, 고칠 줄을 먼저 모두 잡는다. 한 줄씩 잡으면 같은 옷의 다른 사이즈를 사는 주문과 서로 기다린다.
  await tx.$queryRaw`SELECT id FROM product_variants WHERE id = ANY(${[...totals.values()].map(({ variantId }) => variantId)}::uuid[]) ORDER BY product_id, id FOR UPDATE`;
  const short: string[] = [];
  const unknown: string[] = [];
  for (const [, { variantId, change }] of [...totals].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const [changed] = await tx.$queryRaw<{ stock: number | null }[]>`UPDATE product_variants SET stock = stock + ${change}::int WHERE id = ${variantId}::uuid AND (stock IS NULL OR stock + ${change}::int >= 0) RETURNING stock`;
    if (!changed) short.push(variantId);
    else if (changed.stock === null) unknown.push(variantId);
  }
  return { short, unknown };
}
