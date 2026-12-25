import { Controller, Delete, Get, HttpCode, HttpException, Param, Put, Query, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { LoginGuard, UserId } from "../auth/login.guard.js";
import { Db } from "../db.js";
import { limitSchema, type Page, readCursor, writeCursor } from "../page.js";
import { type Product, readProducts } from "../products/product.js";

/** 마지막에 본 찜의 시각과 상품 번호. PostgreSQL에는 0년이 없다. */
const cursorSchema = z.tuple([z.iso.datetime().refine((time) => !time.startsWith("0000")), z.uuid()]);
const listSchema = z.object({
  limit: limitSchema,
  cursor: z.string().transform((text, context) => {
    const cursor = readCursor(cursorSchema, text);
    if (cursor) return cursor;
    context.addIssue({ code: "custom", message: "받은 nextCursor를 그대로 보내 주세요." });
    return z.NEVER;
  }).optional(),
});

/** 옷 찜. 브랜드 찜은 /me/brands */
@Controller("me/wishes")
@UseGuards(LoginGuard)
export class WishesController {
  constructor(private readonly db: Db) {}

  /** 나중에 찜한 옷부터. 그만 파는 옷은 상세를 열 수 없으므로 뺀다. */
  @Get()
  async list(@UserId() userId: string, @Query({ schema: listSchema }) { limit, cursor }: z.output<typeof listSchema>): Promise<Page<Product>> {
    const mine = { userId, product: { status: "selling" } } as const;
    const [createdAt, productId] = cursor ?? [];
    const [rows, total] = await Promise.all([
      this.db.wish.findMany({
        where: { ...mine, ...(cursor && { OR: [{ createdAt: { lt: createdAt } }, { createdAt, productId: { lt: productId } }] }) },
        orderBy: [{ createdAt: "desc" }, { productId: "desc" }],
        take: limit + 1,
      }),
      this.db.wish.count({ where: mine }),
    ]);
    const shown = rows.slice(0, limit);
    const last = shown.at(-1);
    return {
      items: await readProducts(this.db, shown.map((wish) => wish.productId)),
      nextCursor: last && rows.length > limit ? writeCursor([last.createdAt, last.productId]) : null,
      total,
    };
  }

  @Put(":productId")
  @HttpCode(204)
  async add(@UserId() userId: string, @Param("productId") productId: string) {
    const isSelling = z.uuid().safeParse(productId).success && (await this.db.product.count({ where: { id: productId, status: "selling" } })) > 0;
    if (!isSelling) throw new HttpException({ code: "PRODUCT_NOT_FOUND", message: "없는 상품이에요." }, 404);
    await this.db.wish.createMany({ data: { userId, productId }, skipDuplicates: true });
  }

  @Delete(":productId")
  @HttpCode(204)
  async remove(@UserId() userId: string, @Param("productId") productId: string) {
    if (z.uuid().safeParse(productId).success) await this.db.wish.deleteMany({ where: { userId, productId } });
  }
}
