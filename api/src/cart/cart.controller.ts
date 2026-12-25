import { BadRequestException, Body, Controller, Delete, Get, HttpException, Param, Patch, Post, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { LoginGuard, UserId } from "../auth/login.guard.js";
import { Db } from "../db.js";
import type { Page } from "../page.js";
import { type CartItem, cartPage, changeAlone } from "./cart.js";

const MAX_QUANTITY = 99;
/** 화면의 MAX_HEM_CUT_CM(web/src/features/fit/fit-rules.ts)과 같아야 한다. */
const MAX_HEM_CUT_CM = 6;

const hemSchema = z.int("줄일 길이는 정수로 적어 주세요.").min(0, "줄일 길이는 0부터예요.").max(MAX_HEM_CUT_CM, `밑단은 ${MAX_HEM_CUT_CM}cm까지 줄일 수 있어요.`);
const newItemSchema = z.object({
  productId: z.uuid("상품 번호가 아니에요."),
  size: z.string("사이즈를 골라 주세요."),
  colorName: z.string("색을 골라 주세요."),
  hemCutCm: hemSchema,
});
const changeSchema = z.object({
  quantity: z.int("수량은 정수로 적어 주세요.").min(1, "수량은 1부터예요.").max(MAX_QUANTITY, `수량은 ${MAX_QUANTITY}까지예요.`),
  checked: z.boolean("checked는 true나 false예요."),
  hemCutCm: hemSchema,
}).partial();

const onlyPants = () => new BadRequestException(["hemCutCm: 밑단은 바지만 줄일 수 있어요."]);
const noItem = () => new HttpException({ code: "NOT_FOUND", message: "장바구니에 없는 옷이에요." }, 404);

/** 지금은 로그인한 손님의 장바구니만 있다. 로그인하지 않은 손님의 장바구니는 기억하는 방법을 정한 뒤에 만든다(docs/api.md 14번). */
@Controller("cart")
@UseGuards(LoginGuard)
export class CartController {
  constructor(private readonly db: Db) {}

  @Get()
  read(@UserId() userId: string): Promise<Page<CartItem>> {
    return cartPage(this.db, userId);
  }

  @Post("items")
  add(@UserId() userId: string, @Body({ schema: newItemSchema }) { productId, size, colorName, hemCutCm }: z.infer<typeof newItemSchema>): Promise<Page<CartItem>> {
    return changeAlone(this.db, userId, async (tx) => {
      const product = await tx.product.findUnique({
        where: { id: productId, status: "selling" },
        select: { kind: true, variants: { where: { size: { label: size }, color: { name: colorName } } } },
      });
      if (!product) throw new HttpException({ code: "PRODUCT_NOT_FOUND", message: "없는 상품이에요." }, 404);
      const [variant] = product.variants;
      if (!variant) throw new BadRequestException(["size, colorName: 이 상품에 없는 사이즈나 색이에요."]);
      if (hemCutCm > 0 && product.kind !== "pants") throw onlyPants();
      if (variant.stock === 0) throw new HttpException({ code: "OUT_OF_STOCK", message: "방금 다 팔렸어요." }, 409);
      const line = { userId, variantId: variant.id, hemCutCm };
      const same = await tx.cartItem.findUnique({ where: { userId_variantId_hemCutCm: line } });
      if (same) await tx.cartItem.update({ where: { id: same.id }, data: { quantity: Math.min(same.quantity + 1, MAX_QUANTITY) } });
      else await tx.cartItem.create({ data: line });
      return cartPage(tx, userId);
    });
  }

  @Patch("items/:id")
  change(@UserId() userId: string, @Param("id") id: string, @Body({ schema: changeSchema }) data: z.infer<typeof changeSchema>): Promise<Page<CartItem>> {
    if (!z.uuid().safeParse(id).success) throw noItem();
    return changeAlone(this.db, userId, async (tx) => {
      const line = await tx.cartItem.findUnique({ where: { id, userId }, include: { variant: { select: { product: { select: { kind: true } } } } } });
      if (!line) throw noItem();
      if (data.hemCutCm && line.variant.product.kind !== "pants") throw onlyPants();
      const hemCutCm = data.hemCutCm ?? line.hemCutCm;
      const same = await tx.cartItem.findFirst({ where: { userId, variantId: line.variantId, hemCutCm, id: { not: id } } });
      if (same) await tx.cartItem.delete({ where: { id: same.id } });
      const quantity = Math.min((data.quantity ?? line.quantity) + (same?.quantity ?? 0), MAX_QUANTITY);
      await tx.cartItem.update({ where: { id }, data: { ...data, quantity } });
      return cartPage(tx, userId);
    });
  }

  @Delete("items/:id")
  remove(@UserId() userId: string, @Param("id") id: string): Promise<Page<CartItem>> {
    if (!z.uuid().safeParse(id).success) throw noItem();
    return changeAlone(this.db, userId, async (tx) => {
      // 두 번 눌러 이미 없는 줄이어도 지금 장바구니를 돌려준다.
      await tx.cartItem.deleteMany({ where: { id, userId } });
      return cartPage(tx, userId);
    });
  }
}
