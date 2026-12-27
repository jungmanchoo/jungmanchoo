import type { Connection } from "../db.js";
import { type Order, readOrders } from "../orders/order.js";

/** docs/api.md 8번의 SellerShipment */
export type SellerShipment = Order["shipments"][number] & Pick<Order, "orderNumber" | "orderedAt" | "canceledAt" | "receiver" | "items"> & {
  orderId: string;
  buyerName: string;
  /** 밑단을 줄일 수선집. 줄일 옷이 없으면 null */
  repairShop: string | null;
};

/** 배송을 ids의 순서대로 읽는다. 같은 주문에 든 다른 가게의 옷은 넣지 않는다. */
export async function readShipments(db: Connection, ids: string[]): Promise<SellerShipment[]> {
  const rows = await db.shipment.findMany({ where: { id: { in: ids } }, select: { id: true, order: { select: { id: true, user: { select: { name: true } }, repairShop: { select: { name: true } } } } } });
  const orders = new Map((await readOrders(db, { id: { in: rows.map(({ order }) => order.id) } })).map((order) => [order.id, order]));
  const found = new Map(rows.map(({ id, order: { id: orderId, user, repairShop } }) => {
    const { orderNumber, orderedAt, canceledAt, receiver, shipments, items } = orders.get(orderId)!;
    const shipment = shipments.find((each) => each.id === id)!;
    const mine = items.filter((item) => shipment.itemIds.includes(item.id));
    return [id, { ...shipment, orderId, orderNumber, orderedAt, canceledAt, buyerName: user.name, receiver, items: mine, repairShop: mine.some(({ hemCutCm }) => hemCutCm > 0) ? (repairShop?.name ?? null) : null }];
  }));
  return ids.flatMap((id) => found.get(id) ?? []);
}
