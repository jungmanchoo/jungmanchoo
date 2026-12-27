import { BadRequestException, Body, Controller, Get, HttpCode, Param, Patch, Post, Put, Query, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { LoginGuard, UserId } from "../auth/login.guard.js";
import { changeAlone } from "../cart/cart.js";
import { Db } from "../db.js";
import { ProductStatus } from "../generated/prisma/enums.js";
import { idCursorSchema, limitSchema, type Page, pageOf, textSchema } from "../page.js";
import { type OddMeasure, oddMeasures, writeNote } from "./check.js";
import { checkSchema, leftSchema, type Listing, type ListingInput, listingSchema, noListing, readListings, refuseOdd, saveListing } from "./listing.js";
import { SellerGuard, ShopId } from "./shop.js";

const listSchema = z.object({ limit: limitSchema, cursor: idCursorSchema.optional(), status: z.enum(ProductStatus).optional(), q: textSchema().optional() });
const uploadSchema = z.object({ items: z.array(listingSchema).min(1, "올릴 옷이 없어요.").max(50, "한 번에 50벌까지 올릴 수 있어요.") });
const stockSchema = z.object({ size: z.string(), colorName: z.string(), left: leftSchema });

@Controller("seller/products")
@UseGuards(LoginGuard, SellerGuard)
export class SellerProductsController {
  constructor(private readonly db: Db) {}

  /** 나중에 올린 옷부터 */
  @Get()
  async list(@ShopId() brandId: string, @Query({ schema: listSchema }) { limit, cursor, status, q }: z.output<typeof listSchema>): Promise<Page<Listing>> {
    const mine = { brandId, status, ...(q && { name: { contains: q, mode: "insensitive" as const } }) };
    const [rows, total] = await Promise.all([
      this.db.product.findMany({ where: { ...mine, ...(cursor && { id: { lt: cursor } }) }, select: { id: true }, orderBy: { id: "desc" }, take: limit + 1 }),
      this.db.product.count({ where: mine }),
    ]);
    const page = pageOf(rows, limit, total);
    return { ...page, items: await readListings(this.db, page.items.map(({ id }) => id)) };
  }

  /** 올리기 전에 이상한 치수를 되묻고 설명 초안을 준다. 아무것도 저장하지 않는다. */
  @Post("check")
  @HttpCode(200)
  check(@Body({ schema: checkSchema }) input: z.output<typeof checkSchema>): { odd: OddMeasure[]; note: string | null } {
    return { odd: oddMeasures(input.kind, input.sizes, input.confirmed), note: writeNote(input) };
  }

  /** 한 벌이라도 틀리면 모두 올리지 않는다. */
  @Post()
  upload(@UserId() userId: string, @ShopId() brandId: string, @Body({ schema: uploadSchema }) { items }: z.output<typeof uploadSchema>): Promise<Page<Listing>> {
    refuseOdd(items);
    return changeAlone(this.db, { userId }, async (tx) => {
      const ids: string[] = [];
      for (const item of items) ids.push(await saveListing(tx, brandId, item));
      return { items: await readListings(tx, ids), nextCursor: null, total: ids.length };
    });
  }

  @Put(":id")
  change(@UserId() userId: string, @ShopId() brandId: string, @Param("id") id: string, @Body({ schema: listingSchema }) input: ListingInput): Promise<Listing> {
    if (!z.uuid().safeParse(id).success) throw noListing();
    refuseOdd([input]);
    return changeAlone(this.db, { userId }, async (tx) => {
      const [listing] = await readListings(tx, [await saveListing(tx, brandId, input, id)]);
      return listing;
    });
  }

  /** 재고만 고치면 운영자가 다시 확인하지 않는다. */
  @Patch(":id/stock")
  async changeStock(@ShopId() brandId: string, @Param("id") id: string, @Body({ schema: stockSchema }) { size, colorName, left }: z.output<typeof stockSchema>): Promise<Listing> {
    if (!z.uuid().safeParse(id).success || !(await this.db.product.findUnique({ where: { id, brandId } }))) throw noListing();
    const { count } = await this.db.productVariant.updateMany({ where: { productId: id, size: { label: size }, color: { name: colorName } }, data: { stock: left } });
    if (count === 0) throw new BadRequestException(["size, colorName: 이 옷에 없는 사이즈나 색이에요."]);
    const [listing] = await readListings(this.db, [id]);
    return listing;
  }
}
