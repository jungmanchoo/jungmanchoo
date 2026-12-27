import type { Connection } from "../db.js";
import { type Order, readOrders, type Receiver } from "../orders/order.js";

/** docs/api.md 8번의 SellerShipment */
export type SellerShipment = Order["shipments"][number] & Pick<Order, "orderNumber" | "orderedAt" | "items"> & {
  /** 취소한 주문은 보낼 일이 없어서 받는 사람을 알려 주지 않는다. */
  receiver: Receiver | null;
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
    const { orderNumber, orderedAt, receiver, shipments, items } = orders.get(orderId)!;
    const shipment = shipments.find((each) => each.id === id)!;
    // 손님이 취소하면 주문에, 판매자가 취소하면 배송에 적혀 있다.
    const canceledAt = shipment.canceledAt ?? orders.get(orderId)!.canceledAt;
    const mine = items.filter((item) => shipment.itemIds.includes(item.id));
    return [id, { ...shipment, orderId, orderNumber, orderedAt, canceledAt, buyerName: user.name, receiver: canceledAt ? null : receiver, items: mine, repairShop: mine.some(({ hemCutCm }) => hemCutCm > 0) ? (repairShop?.name ?? null) : null }];
  }));
  return ids.flatMap((id) => found.get(id) ?? []);
}
