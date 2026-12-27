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

  /** 고쳐서 다시 신청하기. 승인된 가게의 이름은 손님이 보고 있어서 아직 바꾸지 못한다. */
  @Put()
  applyAgain(@UserId() ownerId: string, @Body({ schema: shopSchema }) { name }: z.output<typeof shopSchema>): Promise<Shop> {
    return changeAlone(this.db, { userId: ownerId }, async (tx) => {
      await checkName(tx, name, ownerId);
      // 운영자가 그사이에 승인했으면 바꾸지 않도록 상태까지 한 번에 견준다.
      const { count } = await tx.brand.updateMany({ where: { ownerId, status: { not: "approved" } }, data: { name, status: "review", requestNote: null } });
      const shop = await tx.brand.findUnique({ where: { ownerId } });
      if (!shop) throw noShop();
      if (count === 0) throw new HttpException({ code: "ALREADY_APPROVED", message: "승인된 가게의 이름은 아직 바꿀 수 없어요." }, 409);
      return toShop(shop);
    }).catch(orNameTaken);
  }
}
