import { HttpException } from "@nestjs/common";
import { z } from "zod";
import type { Connection, Db } from "../db.js";
import type { Prisma } from "../generated/prisma/client.js";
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
  refusal: string | null;
  dispute: string | null;
  settledAt: string | null;
  createdAt: string;
};

/** 조건에 맞는 반품 신청을 최근 것부터 읽는다. */
export async function readReturns(db: Connection, where: Prisma.ReturnRequestWhereInput): Promise<ReturnView[]> {
  const rows = await db.returnRequest.findMany({
    where, orderBy: { id: "desc" },
    include: { orderItem: { select: { shipment: { select: { orderId: true, order: { select: { user: { select: { name: true } } } } } } } } },
  });
  const orders = await readOrders(db, { id: { in: [...new Set(rows.map(({ orderItem }) => orderItem.shipment.orderId))] } });
  const items = new Map(orders.flatMap((order) => order.items.map((item) => [item.id, item])));
  return rows.map(({ id, orderItemId, orderItem, quantity, reason, misfit, triedFit, status, question, answer, refusal, dispute, settledAt, createdAt }) => ({
    // 주문한 옷이 지워지면 반품도 함께 지워지므로 늘 있다.
    id, item: items.get(orderItemId)!, quantity, buyerName: orderItem.shipment.order.user.name,
    reason, misfit, triedFit, status, question, answer, refusal, dispute, settledAt: settledAt?.toISOString() ?? null, createdAt: createdAt.toISOString(),
  }));
}

/** 여러 줄로 적을 수 있는 말. 줄바꿈은 받고 다른 제어 문자는 막는다. */
export const wordsSchema = (missing: string, max = 200) => z.string(missing).trim().min(1, missing).max(max, `${max}자까지 적을 수 있어요.`).regex(/^(\P{Cc}|\n)*$/u, "쓸 수 없는 글자가 있어요.");

export const noReturn = () => new HttpException({ code: "RETURN_NOT_FOUND", message: "없는 반품 신청이에요." }, 404);

/**
 * 판매자나 운영자가 반품을 정한다. 손님이 답하거나 취소하는 것과 겹치지 않게 줄을 잡은 뒤 allow가 지금 상태를 확인한다.
 * 받은 반품은 손님의 행동 기록에 남기고, 되돌리면 지운다.
 */
export async function decideReturn(db: Db, id: string, where: Prisma.ReturnRequestWhereInput, change: Prisma.ReturnRequestUpdateInput & { status: ReturnStatus }, allow: (now: { status: ReturnStatus; settledAt: Date | null }) => void): Promise<ReturnView> {
  if (!z.uuid().safeParse(id).success) throw noReturn();
  return db.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM return_requests WHERE id = ${id}::uuid FOR UPDATE`;
    const request = await tx.returnRequest.findFirst({ where: { ...where, id }, include: { orderItem: { select: { productId: true, shipment: { select: { order: { select: { userId: true } } } } } } } });
    if (!request) throw noReturn();
    allow(request);
    await tx.returnRequest.update({ where: { id }, data: change });
    if ((request.status === "accepted") !== (change.status === "accepted")) {
      const { orderItemId, orderItem: { productId, shipment: { order: { userId } } } } = request;
      if (change.status === "accepted") await tx.productAction.create({ data: { userId, productId, orderItemId, action: "return" } });
      else {
        const last = await tx.productAction.findFirst({ where: { orderItemId, action: "return" }, orderBy: { id: "desc" } });
        if (last) await tx.productAction.delete({ where: { id: last.id } });
      }
    }
    return (await readReturns(tx, { id }))[0];
  });
}
