import { Body, Controller, Get, HttpException, Param, Patch, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { LoginGuard } from "../auth/login.guard.js";
import { Db } from "../db.js";
import type { Page } from "../page.js";
import { decideReturn, readReturns, type ReturnView } from "../returns/return.js";
import { OperatorGuard } from "./operator.guard.js";

const settleSchema = z.object({ status: z.enum(["accepted", "refused"], "status는 accepted나 refused예요.") });

/** 판매자가 거절해서 손님이 확인을 부탁한 반품 */
@Controller("ops/returns")
@UseGuards(LoginGuard, OperatorGuard)
export class OpsReturnsController {
  constructor(private readonly db: Db) {}

  @Get()
  async list(): Promise<Page<ReturnView>> {
    const items = await readReturns(this.db, { status: "disputed" });
    return { items, nextCursor: null, total: items.length };
  }

  /** 운영자가 정하면 끝이다. 판매자도 손님도 바꾸지 못한다. */
  @Patch(":id")
  settle(@Param("id") id: string, @Body({ schema: settleSchema }) { status }: z.infer<typeof settleSchema>): Promise<ReturnView> {
    return decideReturn(this.db, id, {}, { status, settledAt: new Date() }, (now) => {
      if (now.status !== "disputed") throw new HttpException({ code: "NOT_DISPUTED", message: "손님이 확인을 부탁한 반품이 아니에요." }, 409);
    });
  }
}
