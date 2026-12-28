import { Body, Controller, Get, HttpException, Param, Patch, Query, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { LoginGuard } from "../auth/login.guard.js";
import { Db } from "../db.js";
import { ProductStatus, ShopStatus } from "../generated/prisma/enums.js";
import { idCursorSchema, limitSchema, type Page, pageOf, textSchema } from "../page.js";
import { type Listing, readListings } from "../seller/listing.js";
import { type Shop, toShop } from "../seller/shop.js";
import { OperatorGuard } from "./operator.guard.js";

const shopsSchema = z.object({ limit: limitSchema, cursor: idCursorSchema.optional(), status: z.enum(ShopStatus).optional() });
const productsSchema = shopsSchema.extend({ status: z.enum(ProductStatus).optional() });
const requestNote = textSchema().trim().optional();
const needsNote = { path: ["requestNote"], message: "판매자가 무엇을 고칠지 적어 주세요." };
const shopSchema = z.object({ status: z.enum(ShopStatus), name: textSchema().optional(), requestNote })
  .refine(({ status, requestNote }) => status !== "needsInfo" || requestNote, needsNote)
  .refine(({ status, requestNote }) => status !== "refused" || requestNote, { path: ["requestNote"], message: "거절하는 이유를 적어 주세요." })
  .refine(({ status, name }) => status === "review" || name !== undefined, { path: ["name"], message: "확인한 가게 이름을 함께 보내 주세요." });
const decideSchema = z.object({ items: z.array(z.object({ id: z.uuid(), updatedAt: z.iso.datetime() })).min(1, "옷을 골라 주세요.").max(50, "한 번에 50벌까지 정할 수 있어요."), status: z.enum(ProductStatus), requestNote })
  .refine(({ status, requestNote }) => status !== "fix" || requestNote, needsNote);

/** 크롤링한 옷처럼 주인이 없는 브랜드는 운영자가 확인할 것이 아니라서 나오지 않는다. */
const owned = { ownerId: { not: null } };

@Controller("ops")
@UseGuards(LoginGuard, OperatorGuard)
export class OpsController {
  constructor(private readonly db: Db) {}

  /** 먼저 신청한 가게부터 */
  @Get("shops")
  async shops(@Query({ schema: shopsSchema }) { limit, cursor, status }: z.output<typeof shopsSchema>): Promise<Page<Shop>> {
    const where = { ...owned, status };
    const [rows, total] = await Promise.all([
      this.db.brand.findMany({ where: { ...where, ...(cursor && { id: { gt: cursor } }) }, orderBy: { id: "asc" }, take: limit + 1 }),
      this.db.brand.count({ where }),
    ]);
    const page = pageOf(rows, limit, total);
    return { ...page, items: page.items.map(toShop) };
  }

  /** 되돌릴 때가 아니면 운영자가 본 이름(name)을 견준다. 거절은 확인을 기다리는 가게에만 한다. */
  @Patch("shops/:id")
  async decideShop(@Param("id") id: string, @Body({ schema: shopSchema }) { status, name, requestNote }: z.output<typeof shopSchema>): Promise<Shop> {
    const found = z.uuid().safeParse(id).success && (await this.db.brand.findFirst({ where: { id, ...owned } }));
    if (!found) throw new HttpException({ code: "SHOP_NOT_FOUND", message: "없는 가게예요." }, 404);
    // 읽고 나서 고치는 사이에 판매자가 이름을 바꿀 수 있어서, 고칠 때 한 번에 견준다.
    const shop = await this.db.$transaction(async (tx) => {
      const [changed] = await tx.brand.updateManyAndReturn({
        where: { id, ...(status !== "review" && { name }), ...(status === "refused" && { status: "review" }) },
        data: { status, requestNote: status === "needsInfo" || status === "refused" ? requestNote : null },
      });
      if (!changed) return;
      // 승인이 바뀌면 손님에게 보이는 옷이 바뀌는데 옷의 줄은 그대로라, /products/changes에 나오게 시각을 고친다(DB가 실제 시각을 넣는다).
      // 주문과 같은 번호 순서로 잡고, 담기와 보기를 막지 않는 잠금을 쓴다.
      const selling = await tx.$queryRaw<{ id: string }[]>`SELECT id FROM products WHERE brand_id = ${id}::uuid AND status = 'selling' ORDER BY id FOR NO KEY UPDATE`;
      await tx.$executeRaw`UPDATE products SET updated_at = now() WHERE id = ANY(${selling.map((product) => product.id)}::uuid[])`;
      return changed;
    });
    if (!shop) throw new HttpException({ code: "SHOP_CHANGED", message: "그사이 신청한 내용이 바뀌었어요. 다시 확인해 주세요." }, 409);
    return toShop(shop);
  }

  /** 먼저 올린 옷부터 */
  @Get("products")
  async products(@Query({ schema: productsSchema }) { limit, cursor, status }: z.output<typeof productsSchema>): Promise<Page<Listing>> {
    const where = { status, brand: owned };
    const [rows, total] = await Promise.all([
      this.db.product.findMany({ where: { ...where, ...(cursor && { id: { gt: cursor } }) }, select: { id: true }, orderBy: { id: "asc" }, take: limit + 1 }),
      this.db.product.count({ where }),
    ]);
    const page = pageOf(rows, limit, total);
    return { ...page, items: await readListings(this.db, page.items.map(({ id }) => id)) };
  }

  /** 한 벌이라도 없거나, 판매를 시작하려는데 운영자가 본 뒤에 바뀌었으면 모두 그대로 둔다. */
  @Patch("products")
  decideProducts(@Body({ schema: decideSchema }) { items: seen, status, requestNote }: z.output<typeof decideSchema>): Promise<Page<Listing>> {
    const seenAt = new Map(seen.map(({ id, updatedAt }) => [id, Date.parse(updatedAt)]));
    const ids = [...seenAt.keys()];
    return this.db.$transaction(async (tx) => {
      // 주문도 상품을 번호 순서로 잡는다. 순서가 다르면 서로 기다리다 멈춘다(prisma/README.md).
      const found = await tx.$queryRaw<{ id: string; updatedAt: Date }[]>`
        SELECT p.id, p.updated_at AS "updatedAt" FROM products p JOIN brands b ON b.id = p.brand_id WHERE p.id = ANY(${ids}::uuid[]) AND b.owner_id IS NOT NULL ORDER BY p.id FOR UPDATE OF p`;
      if (found.length !== ids.length) throw new HttpException({ code: "PRODUCT_NOT_FOUND", message: "그사이 없어진 옷이 있어요." }, 404);
      if (status === "selling" && found.some(({ id, updatedAt }) => updatedAt.getTime() !== seenAt.get(id))) throw new HttpException({ code: "LISTING_CHANGED", message: "그사이 판매자가 고친 옷이 있어요. 다시 확인해 주세요." }, 409);
      // 판매를 시작한 시각은 처음 것을 그대로 둔다. 되돌렸다가 다시 승인해도 신상품 맨 앞으로 가지 않는다.
      await tx.$executeRaw`
        UPDATE products SET status = ${status}::product_status, request_note = ${status === "fix" ? requestNote : null}, listed_at = CASE WHEN ${status} = 'selling' THEN coalesce(listed_at, now()) ELSE listed_at END WHERE id = ANY(${ids}::uuid[])`;
      const items = await readListings(tx, found.map(({ id }) => id));
      return { items, nextCursor: null, total: items.length };
    });
  }
}
