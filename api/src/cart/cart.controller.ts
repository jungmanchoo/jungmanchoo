import { BadRequestException, Body, Controller, Delete, Get, HttpException, Param, Patch, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { Db } from "../db.js";
import { type Page, textSchema } from "../page.js";
import { onSale } from "../products/product.js";
import { type CartItem, cartPage, changeAlone, MAX_QUANTITY } from "./cart.js";
import { Guests } from "./guests.js";

/** 화면의 MAX_HEM_CUT_CM(web/src/features/fit/fit-rules.ts)과 같아야 한다. */
const MAX_HEM_CUT_CM = 6;

export const hemSchema = z.int("줄일 길이는 정수로 적어 주세요.").min(0, "줄일 길이는 0부터예요.").max(MAX_HEM_CUT_CM, `밑단은 ${MAX_HEM_CUT_CM}cm까지 줄일 수 있어요.`);
const newItemSchema = z.object({
  productId: z.uuid("상품 번호가 아니에요."),
  size: textSchema("사이즈를 골라 주세요."),
  colorName: textSchema("색을 골라 주세요."),
  hemCutCm: hemSchema,
});
const changeSchema = z.object({
  quantity: z.int("수량은 정수로 적어 주세요.").min(1, "수량은 1부터예요.").max(MAX_QUANTITY, `수량은 ${MAX_QUANTITY}까지예요.`),
  checked: z.boolean("checked는 true나 false예요."),
  hemCutCm: hemSchema,
}).partial();

const EMPTY: Page<CartItem> = { items: [], nextCursor: null, total: 0 };
export const onlyPants = () => new BadRequestException(["hemCutCm: 밑단은 바지만 줄일 수 있어요."]);
const noItem = () => new HttpException({ code: "NOT_FOUND", message: "장바구니에 없는 옷이에요." }, 404);

/** 로그인하지 않아도 쓴다. 주인이 누구인지는 Guests가 쿠키로 찾는다. */
@Controller("cart")
export class CartController {
  constructor(
    private readonly db: Db,
    private readonly guests: Guests,
  ) {}

  @Get()
  async read(@Req() request: Request): Promise<Page<CartItem>> {
    const owner = await this.guests.ownerOf(request);
    return owner ? cartPage(this.db, owner) : EMPTY;
  }

  @Post("items")
  async add(@Req() request: Request, @Res({ passthrough: true }) response: Response, @Body({ schema: newItemSchema }) { productId, size, colorName, hemCutCm }: z.infer<typeof newItemSchema>): Promise<Page<CartItem>> {
    return this.guests.welcome(request, response, async (tx, owner) => {
      const product = await tx.product.findUnique({
        where: { id: productId, ...onSale },
        select: { kind: true, variants: { where: { size: { label: size }, color: { name: colorName } } } },
      });
      if (!product) throw new HttpException({ code: "PRODUCT_NOT_FOUND", message: "없는 상품이에요." }, 404);
      const [variant] = product.variants;
      if (!variant) throw new BadRequestException(["size, colorName: 이 상품에 없는 사이즈나 색이에요."]);
      if (hemCutCm > 0 && product.kind !== "pants") throw onlyPants();
      if (variant.stock === 0) throw new HttpException({ code: "OUT_OF_STOCK", message: "방금 다 팔렸어요." }, 409);
      const line = { ...owner, variantId: variant.id, hemCutCm };
      const same = await tx.cartItem.findFirst({ where: line });
      // 체크를 풀어 둔 옷도 다시 담으면 사려는 것이므로 체크를 켠다.
      if (same) await tx.cartItem.update({ where: { id: same.id }, data: { quantity: Math.min(same.quantity + 1, MAX_QUANTITY), checked: true } });
      else await tx.cartItem.create({ data: line });
      // 추천이 읽는 기록. 로그인하지 않은 손님의 것은 남기지 않는다.
      if (owner.userId) await tx.productAction.create({ data: { userId: owner.userId, productId, action: "cart" } });
      return cartPage(tx, owner);
    });
  }

  @Patch("items/:id")
  async change(@Req() request: Request, @Param("id") id: string, @Body({ schema: changeSchema }) data: z.infer<typeof changeSchema>): Promise<Page<CartItem>> {
    const owner = z.uuid().safeParse(id).success ? await this.guests.ownerOf(request) : null;
    if (!owner) throw noItem();
    return changeAlone(this.db, owner, async (tx) => {
      const line = await tx.cartItem.findUnique({ where: { id, ...owner }, include: { variant: { select: { product: { select: { kind: true } } } } } });
      if (!line) throw noItem();
      if (data.hemCutCm && line.variant.product.kind !== "pants") throw onlyPants();
      const hemCutCm = data.hemCutCm ?? line.hemCutCm;
      const same = await tx.cartItem.findFirst({ where: { ...owner, variantId: line.variantId, hemCutCm, id: { not: id } } });
      if (same) await tx.cartItem.delete({ where: { id: same.id } });
      const quantity = Math.min((data.quantity ?? line.quantity) + (same?.quantity ?? 0), MAX_QUANTITY);
      await tx.cartItem.update({ where: { id }, data: { ...data, quantity } });
      return cartPage(tx, owner);
    });
  }

  @Delete("items/:id")
  async remove(@Req() request: Request, @Param("id") id: string): Promise<Page<CartItem>> {
    if (!z.uuid().safeParse(id).success) throw noItem();
    const owner = await this.guests.ownerOf(request);
    if (!owner) return EMPTY;
    return changeAlone(this.db, owner, async (tx) => {
      // 두 번 눌러 이미 없는 줄이어도 지금 장바구니를 돌려준다.
      await tx.cartItem.deleteMany({ where: { id, ...owner } });
      return cartPage(tx, owner);
    });
  }
}
