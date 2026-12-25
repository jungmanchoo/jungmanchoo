import { Body, Controller, Get, HttpException, Param, Patch, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { LoginGuard } from "../auth/login.guard.js";
import { Db } from "../db.js";
import type { Page } from "../page.js";
import { decideReturn, readReturns, type ReturnView, wordsSchema } from "../returns/return.js";
import { ShopId, ShopOwnerGuard } from "./shop.js";

const decideSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("question"), question: wordsSchema("물어볼 말을 적어 주세요.") }),
  z.object({ status: z.literal("refused"), refusal: wordsSchema("거절하는 이유를 적어 주세요.") }),
  z.object({ status: z.enum(["accepted", "asked"]) }),
], "status는 question, accepted, refused, asked 가운데 하나예요.");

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
    return decideReturn(this.db, id, { orderItem: { shipment: { brandId } } }, { refusal: null, ...change, ...(change.status === "question" && { answer: null }) }, ({ status, settledAt }) => {
      if (status === "disputed" || settledAt) throw new HttpException({ code: "WITH_OPERATOR", message: settledAt ? "운영자가 정한 반품이라 바꿀 수 없어요." : "운영자가 확인하고 있어서 바꿀 수 없어요." }, 409);
    });
  }
}
