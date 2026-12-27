import { Body, Controller, Get, HttpException, Post, Put, UseGuards } from "@nestjs/common";
import type { z } from "zod";
import { LoginGuard, UserId } from "../auth/login.guard.js";
import { changeAlone } from "../cart/cart.js";
import { Db } from "../db.js";
import { checkName, orNameTaken, type Shop, shopSchema, toShop } from "./shop.js";

const noShop = () => new HttpException({ code: "SHOP_NOT_FOUND", message: "아직 입점을 신청하지 않았어요." }, 404);

/** 입점 신청. 승인되기 전에도 부를 수 있다. */
@Controller("seller/shop")
@UseGuards(LoginGuard)
export class ShopController {
  constructor(private readonly db: Db) {}

  @Get()
  async read(@UserId() ownerId: string): Promise<Shop> {
    const shop = await this.db.brand.findUnique({ where: { ownerId } });
    if (!shop) throw noShop();
    return toShop(shop);
  }

  @Post()
  apply(@UserId() ownerId: string, @Body({ schema: shopSchema }) { name }: z.output<typeof shopSchema>): Promise<Shop> {
    return changeAlone(this.db, { userId: ownerId }, async (tx) => {
      if (await tx.brand.findUnique({ where: { ownerId } })) throw new HttpException({ code: "ALREADY_APPLIED", message: "이미 입점을 신청했어요." }, 409);
      await checkName(tx, name, ownerId);
      return toShop(await tx.brand.create({ data: { name, ownerId, status: "review" } }));
    }).catch(orNameTaken);
  }

  /** 고쳐서 다시 신청하기. 승인된 가게의 이름은 손님이 보고 있어서 아직 바꾸지 못하고, 거절된 가게는 한 번만 다시 신청한다. */
  @Put()
  applyAgain(@UserId() ownerId: string, @Body({ schema: shopSchema }) { name }: z.output<typeof shopSchema>): Promise<Shop> {
    return changeAlone(this.db, { userId: ownerId }, async (tx) => {
      await checkName(tx, name, ownerId);
      // 읽고 나서 고치는 사이에 운영자가 승인하거나 거절하지 못하게 잡아 둔다.
      await tx.$queryRaw`SELECT id FROM brands WHERE owner_id = ${ownerId}::uuid FOR UPDATE`;
      const shop = await tx.brand.findUnique({ where: { ownerId } });
      if (!shop) throw noShop();
      if (shop.status === "approved") throw new HttpException({ code: "ALREADY_APPROVED", message: "승인된 가게의 이름은 아직 바꿀 수 없어요." }, 409);
      if (shop.status === "refused" && shop.reappliedAt) throw new HttpException({ code: "SHOP_REFUSED", message: "다시 신청한 것도 거절돼서 더 신청할 수 없어요." }, 409);
      return toShop(await tx.brand.update({ where: { ownerId }, data: { name, status: "review", requestNote: null, ...(shop.status === "refused" && { reappliedAt: new Date() }) } }));
    }).catch(orNameTaken);
  }
}
