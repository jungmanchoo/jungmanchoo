import { Controller, Get, HttpException, Param, Query } from "@nestjs/common";
import { z } from "zod";
import { Db } from "../db.js";
import { Prisma } from "../generated/prisma/client.js";
import { type Page, writeCursor } from "../page.js";
import { type Product, readProducts } from "./product.js";
import { matching, type ProductCursor, type ProductQuery, productQuerySchema } from "./product-query.js";

type ProductDetail = {
  product: Product;
  stock: { size: string; colorName: string; left: number | null }[];
  viewerCount: null;
  similarBodies: null;
};

@Controller("products")
export class ProductsController {
  constructor(private readonly db: Db) {}

  @Get()
  async list(@Query({ schema: productQuerySchema }) query: ProductQuery): Promise<Page<Product>> {
    const matched = matching(query);
    const after = query.after ? Prisma.sql`WHERE (key, id) < (${query.after[1]}::float8, ${query.after[2]}::uuid)` : Prisma.empty;
    const [rows, [{ total }]] = await Promise.all([
      // 다음 쪽이 있는지 보려고 하나 더 읽는다.
      this.db.$queryRaw<{ id: string; key: number }[]>`SELECT id, key FROM (${matched}) AS matched ${after} ORDER BY key DESC, id DESC LIMIT ${query.limit + 1}`,
      this.db.$queryRaw<[{ total: number }]>`SELECT count(*)::int AS total FROM (${matched}) AS matched`,
    ]);
    const shown = rows.slice(0, query.limit);
    const last = shown.at(-1);
    return {
      items: await readProducts(this.db, shown.map(({ id }) => id)),
      nextCursor: last && rows.length > shown.length ? writeCursor([query.sort, last.key, last.id] satisfies ProductCursor) : null,
      total,
    };
  }

  @Get(":id")
  async read(@Param("id") id: string): Promise<ProductDetail> {
    const found = z.uuid().safeParse(id).success && (await this.db.product.findUnique({
      where: { id, status: "selling" },
      select: { variants: { include: { size: true, color: true }, orderBy: [{ size: { sortOrder: "asc" } }, { color: { sortOrder: "asc" } }] } },
    }));
    const [product] = found ? await readProducts(this.db, [id]) : [];
    if (!found || !product) throw new HttpException({ code: "PRODUCT_NOT_FOUND", message: "없는 상품이에요." }, 404);
    return {
      product,
      stock: found.variants.map(({ size, color, stock }) => ({ size: size.label, colorName: color.name, left: stock })),
      // 지금 보는 사람과 비슷한 몸의 구매 기록은 아직 세지 않는다. 0으로 적으면 아무도 없는 것으로 보인다.
      viewerCount: null,
      similarBodies: null,
    };
  }
}
