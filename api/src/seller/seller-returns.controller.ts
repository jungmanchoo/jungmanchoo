import { Body, Controller, Get, HttpException, Param, Patch, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { LoginGuard } from "../auth/login.guard.js";
import { Db } from "../db.js";
import type { Page } from "../page.js";
import { readReturns, type ReturnView } from "../returns/return.js";
import { ShopId, ShopOwnerGuard } from "./shop.js";

// 여러 줄로 적을 수 있게 줄바꿈은 받는다.
const question = z.string("물어볼 말을 적어 주세요.").trim().min(1, "물어볼 말을 적어 주세요.").max(200, "200자까지 적을 수 있어요.").regex(/^(\P{Cc}|\n)*$/u, "쓸 수 없는 글자가 있어요.");
const decideSchema = z.discriminatedUnion("status", [z.object({ status: z.literal("question"), question }), z.object({ status: z.enum(["accepted", "asked"]) })], "status는 question, accepted, asked 가운데 하나예요.");

@Controller("seller/returns")
@UseGuards(LoginGuard, ShopOwnerGuard)
export class SellerReturnsController {
  constructor(private readonly db: Db) {}

  /** 한 가게의 반품은 많지 않아서 나누지 않고 한 번에 다 준다. */
  @Get()
  async list(@ShopId() brandId: string): Promise<Page<ReturnView>> {
    const items = await readReturns(this.db, { orderItem: { shipment: { brandId } } });
    return { items, nextCursor: null, total: items.length };
  }

  /** 새로 물으면 지난 답은 지운다. 받아도 재고는 그대로 두고, 옷이 돌아온 뒤 판매자가 고친다. */
  @Patch(":id")
  decide(@ShopId() brandId: string, @Param("id") id: string, @Body({ schema: decideSchema }) change: z.infer<typeof decideSchema>): Promise<ReturnView> {
    const none = () => new HttpException({ code: "RETURN_NOT_FOUND", message: "없는 반품 신청이에요." }, 404);
    if (!z.uuid().safeParse(id).success) throw none();
    const mine = { id, orderItem: { shipment: { brandId } } };
    return this.db.$transaction(async (tx) => {
      // 손님이 신청을 취소하거나 답하는 것과 겹치지 않게 잡아 둔다.
      const [row] = await tx.$queryRaw<{ status: string }[]>`SELECT status::text FROM return_requests WHERE id = ${id}::uuid FOR UPDATE`;
      const [request] = row ? await tx.returnRequest.findMany({ where: mine, include: { orderItem: { select: { productId: true, shipment: { select: { order: { select: { userId: true } } } } } } } }) : [];
      if (!request) throw none();
      await tx.returnRequest.update({ where: { id }, data: change.status === "question" ? { ...change, answer: null } : change });
      // 받은 반품은 손님의 행동 기록에 남기고, 되돌리면 지운다.
      if ((row.status === "accepted") !== (change.status === "accepted")) {
        const { orderItemId, orderItem: { productId, shipment: { order: { userId } } } } = request;
        if (change.status === "accepted") await tx.productAction.create({ data: { userId, productId, orderItemId, action: "return" } });
        else {
          const last = await tx.productAction.findFirst({ where: { orderItemId, action: "return" }, orderBy: { id: "desc" } });
          if (last) await tx.productAction.delete({ where: { id: last.id } });
        }
      }
      return (await readReturns(tx, mine))[0];
    });
  }
}
