import { Body, Controller, Delete, Get, HttpCode, HttpException, Param, Patch, Post, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { LoginGuard, UserId } from "../auth/login.guard.js";
import { changeAlone } from "../cart/cart.js";
import { Db } from "../db.js";
import { ReturnReason } from "../generated/prisma/enums.js";
import type { Page } from "../page.js";
import { noReturn, readReturns, type ReturnView, wordsSchema } from "./return.js";

const word = (name: string) => z.string().trim().min(1, `${name}: 비었으면 null로 보내 주세요.`).max(20, `${name}: 20자까지예요.`).regex(/^\P{Cc}*$/u, `${name}: 쓸 수 없는 글자가 있어요.`).nullable();
const askSchema = z.object({
  orderItemId: z.uuid("orderItemId는 주문한 옷의 번호예요."),
  quantity: z.int("quantity는 정수예요.").min(1, "한 벌부터 반품할 수 있어요.").max(99),
  reason: z.enum(ReturnReason),
  misfit: word("misfit"),
  triedFit: word("triedFit"),
}).refine(({ reason, misfit }) => misfit === null || reason === "misfit", "misfit은 reason이 misfit일 때만 보내 주세요.")
  .refine(({ misfit, triedFit }) => triedFit === null || misfit !== null, "triedFit은 misfit과 함께 보내 주세요.");
const answerSchema = z.object({ answer: wordsSchema("답을 적어 주세요.") });
const disputeSchema = z.object({ dispute: wordsSchema("운영자에게 할 말을 적어 주세요.") });

const refuse = (code: string, message: string) => new HttpException({ code, message }, 409);
const ofBuyer = (userId: string, id?: string) => ({ id, orderItem: { shipment: { order: { userId } } } });

/** 손님의 반품 신청. 판매자가 받거나 묻는 주소는 seller/seller-returns.controller.ts에 있다. */
@Controller("returns")
@UseGuards(LoginGuard)
export class ReturnsController {
  constructor(private readonly db: Db) {}

  /** 한 손님의 반품은 많지 않아서 나누지 않고 한 번에 다 준다. */
  @Get()
  async list(@UserId() userId: string): Promise<Page<ReturnView>> {
    const items = await readReturns(this.db, ofBuyer(userId));
    return { items, nextCursor: null, total: items.length };
  }

  @Post()
  ask(@UserId() userId: string, @Body({ schema: askSchema }) { orderItemId, quantity, ...reason }: z.infer<typeof askSchema>): Promise<ReturnView> {
    return changeAlone(this.db, { userId }, async (tx) => {
      const item = await tx.orderItem.findFirst({ where: { id: orderItemId, shipment: { order: { userId } } }, include: { returns: true, shipment: { include: { order: true } } } });
      if (!item) throw new HttpException({ code: "ORDER_ITEM_NOT_FOUND", message: "주문한 옷이 아니에요." }, 404);
      const { status, canceledAt, order } = item.shipment;
      if (order.canceledAt || canceledAt) throw refuse("NOT_RETURNABLE", "취소한 주문이에요.");
      if (status !== "shipped" && status !== "delivered") throw refuse("NOT_RETURNABLE", "판매자가 옷을 보낸 뒤에 신청할 수 있어요.");
      if (item.hemCutCm > 0) throw refuse("NOT_RETURNABLE", "수선한 옷은 반품할 수 없어요.");
      if (item.returns.reduce((sum, one) => sum + one.quantity, quantity) > item.quantity) throw refuse("ALREADY_REQUESTED", "이미 반품을 신청한 옷이에요.");
      const { id } = await tx.returnRequest.create({ data: { orderItemId, quantity, ...reason } });
      return (await readReturns(tx, ofBuyer(userId, id)))[0];
    });
  }

  /** 판매자가 물어봤을 때만 답한다. 답하면 다시 판매자가 볼 차례가 된다. */
  @Patch(":id")
  answer(@UserId() userId: string, @Param("id") id: string, @Body({ schema: answerSchema }) { answer }: z.infer<typeof answerSchema>): Promise<ReturnView> {
    return changeAlone(this.db, { userId }, async (tx) => {
      const [request] = await this.find(tx, userId, id);
      const { count } = await tx.returnRequest.updateMany({ where: { id: request.id, status: "question" }, data: { answer, status: "asked" } });
      if (count === 0) throw refuse("NOT_ASKED", "판매자가 물어본 것이 없어요.");
      return (await readReturns(tx, ofBuyer(userId, id)))[0];
    });
  }

  /** 거절당한 손님이 운영자에게 확인을 부탁한다. 운영자가 정한 뒤에는 다시 부탁할 수 없다. */
  @Post(":id/dispute")
  @HttpCode(200)
  dispute(@UserId() userId: string, @Param("id") id: string, @Body({ schema: disputeSchema }) { dispute }: z.infer<typeof disputeSchema>): Promise<ReturnView> {
    return changeAlone(this.db, { userId }, async (tx) => {
      const [request] = await this.find(tx, userId, id);
      const { count } = await tx.returnRequest.updateMany({ where: { id: request.id, status: "refused", settledAt: null }, data: { dispute, status: "disputed" } });
      if (count === 0) throw refuse("NOT_REFUSED", "판매자가 거절한 반품만 운영자에게 부탁할 수 있어요.");
      return (await readReturns(tx, ofBuyer(userId, id)))[0];
    });
  }

  @Delete(":id")
  @HttpCode(204)
  cancel(@UserId() userId: string, @Param("id") id: string): Promise<void> {
    return changeAlone(this.db, { userId }, async (tx) => {
      const [request] = await this.find(tx, userId, id);
      // 그사이에 판매자가 받기로 했으면 지우지 않는다. 거절한 것을 지우고 다시 신청하지도 못한다.
      const { count } = await tx.returnRequest.deleteMany({ where: { id: request.id, status: { in: ["asked", "question"] } } });
      if (count === 0) throw request.status === "refused" || request.status === "disputed" ? refuse("ALREADY_REFUSED", "판매자가 거절한 신청이라 취소할 수 없어요.") : refuse("ALREADY_ACCEPTED", "판매자가 반품을 받기로 해서 취소할 수 없어요.");
    });
  }

  private async find(tx: Parameters<typeof readReturns>[0], userId: string, id: string) {
    const found = z.uuid().safeParse(id).success ? await readReturns(tx, ofBuyer(userId, id)) : [];
    if (found.length === 0) throw noReturn();
    return found;
  }
}
