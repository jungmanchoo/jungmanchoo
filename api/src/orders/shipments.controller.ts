import { Controller, HttpCode, HttpException, Param, Post, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { LoginGuard, UserId } from "../auth/login.guard.js";
import { changeAlone } from "../cart/cart.js";
import { Db } from "../db.js";
import { type Order, readOrders } from "./order.js";

/** 손님이 받는 배송. 판매자가 보내는 주소는 seller/seller-shipments.controller.ts에 있다. */
@Controller("shipments")
@UseGuards(LoginGuard)
export class ShipmentsController {
  constructor(private readonly db: Db) {}

  /** "잘 받았어요". 택배사와 잇기 전이라 도착했는지는 손님이 알려 준다. 두 번 눌러도 결과는 같다. */
  @Post(":id/received")
  @HttpCode(200)
  receive(@UserId() userId: string, @Param("id") id: string): Promise<Order> {
    return changeAlone(this.db, { userId }, async (tx) => {
      const shipment = z.uuid().safeParse(id).success && (await tx.shipment.findFirst({ where: { id, order: { userId } } }));
      if (!shipment) throw new HttpException({ code: "SHIPMENT_NOT_FOUND", message: "없는 배송이에요." }, 404);
      // 보낸 배송은 취소할 수 없으므로 단계만 본다.
      const { count } = await tx.shipment.updateMany({ where: { id, status: { in: ["shipped", "delivered"] } }, data: { status: "delivered" } });
      if (count === 0) throw new HttpException({ code: "NOT_SHIPPED", message: "판매자가 아직 옷을 보내지 않았어요." }, 409);
      return (await readOrders(tx, { id: shipment.orderId }))[0];
    });
  }
}
