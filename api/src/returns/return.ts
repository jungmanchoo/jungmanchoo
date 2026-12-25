import type { Connection } from "../db.js";
import type { ReturnReason, ReturnStatus } from "../generated/prisma/enums.js";
import { type Order, readOrders } from "../orders/order.js";

/** docs/api.md 5번의 ReturnRequest */
export type ReturnView = {
  id: string;
  item: Order["items"][number];
  quantity: number;
  buyerName: string;
  reason: ReturnReason;
  misfit: string | null;
  triedFit: string | null;
  status: ReturnStatus;
  question: string | null;
  answer: string | null;
  createdAt: string;
};

/** 이 손님의 반품 신청을 최근 것부터 읽는다. id를 주면 그 신청만 읽는다. */
export async function readReturns(db: Connection, userId: string, id?: string): Promise<ReturnView[]> {
  const rows = await db.returnRequest.findMany({
    where: { id, orderItem: { shipment: { order: { userId } } } }, orderBy: { id: "desc" },
    include: { orderItem: { select: { shipment: { select: { orderId: true, order: { select: { user: { select: { name: true } } } } } } } } },
  });
  const orders = await readOrders(db, { id: { in: [...new Set(rows.map(({ orderItem }) => orderItem.shipment.orderId))] } });
  const items = new Map(orders.flatMap((order) => order.items.map((item) => [item.id, item])));
  return rows.map(({ id, orderItemId, orderItem, quantity, reason, misfit, triedFit, status, question, answer, createdAt }) => ({
    // 주문한 옷이 지워지면 반품도 함께 지워지므로 늘 있다.
    id, item: items.get(orderItemId)!, quantity, buyerName: orderItem.shipment.order.user.name,
    reason, misfit, triedFit, status, question, answer, createdAt: createdAt.toISOString(),
  }));
}
