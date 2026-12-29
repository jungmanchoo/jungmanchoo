import { BadRequestException, Body, Controller, Get, HttpCode, HttpException, Param, Post, Query, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";
import { LoginGuard, UserId } from "../auth/login.guard.js";
import { Sessions } from "../auth/sessions.js";
import { hemSchema, onlyPants } from "../cart/cart.controller.js";
import { Db } from "../db.js";
import { Env } from "../env.js";
import { Prisma } from "../generated/prisma/client.js";
import { toBodyProfile } from "../me/body.js";
import { limitSchema, type Page, readCursor, textSchema, writeCursor } from "../page.js";
import { findModel, type ProductModel } from "./models.js";
import { isOnSale, onSale, type Product, readProducts } from "./product.js";
import { matching, type ProductCursor, type ProductQuery, productQuerySchema, searchSchema, suggestedBrands, suggestedNames } from "./product-query.js";
import { alikeFor } from "./recommend.js";
import { unfinishedPattern } from "./search-words.js";

/** 최근 본 옷은 이만큼 보여 준다. */
const SEEN_COUNT = 8;
/** 화면이 몸에 맞지 않는 옷을 빼고 보여 주므로 넉넉하게 준다. */
const ALIKE_COUNT = 24;

/** 검색창이 적는 동안 보여 주는 줄의 수. 브랜드가 있으면 그만큼 옷 이름을 줄인다. */
const SUGGESTION_COUNT = 6;
const SUGGESTED_BRANDS = 2;

const suggestionsSchema = z.object({ q: searchSchema });

const trySchema = z.object({
  size: textSchema("입어 본 사이즈를 적어 주세요."),
  colorName: textSchema("입어 본 색을 적어 주세요."),
  hemCutCm: hemSchema,
});

const modelSchema = z.object({ size: textSchema("사이즈를 적어 주세요."), colorName: textSchema("색을 적어 주세요.") });

const timeMessage = "2026-12-28T00:00:00.000Z 같은 UTC 시각을 적어 주세요.";
// 0000년은 ISO로는 맞지만 PostgreSQL이 담지 못해 500이 된다.
const timeSchema = z.iso.datetime(timeMessage).refine((time) => !time.startsWith("0000"), timeMessage).transform((time) => new Date(time));
const changesSchema = z.object({
  since: timeSchema.optional(),
  limit: limitSchema,
  cursor: z.string().transform((text, context) => {
    const cursor = readCursor(z.tuple([timeSchema, z.uuid()]), text);
    if (cursor) return cursor;
    context.addIssue({ code: "custom", message: "받은 nextCursor를 그대로 보내 주세요." });
    return z.NEVER;
  }).optional(),
});

/** 상품의 재고를 사이즈, 색 순서로 읽는다. */
const stockQuery = { include: { size: true, color: true }, orderBy: [{ size: { sortOrder: "asc" } }, { color: { sortOrder: "asc" } }] } satisfies Prisma.ProductVariantFindManyArgs;
const toStock = (variants: Prisma.ProductVariantGetPayload<typeof stockQuery>[]) => variants.map(({ size, color, stock }) => ({ size: size.label, colorName: color.name, left: stock }));

type Stock = ReturnType<typeof toStock>;
type ProductChange = { productId: string; product: Product | null; stock: Stock; changedAt: string };

type ProductDetail = {
  product: Product;
  stock: Stock;
  viewerCount: null;
  similarBodies: null;
};

@Controller("products")
export class ProductsController {
  constructor(
    private readonly db: Db,
    private readonly sessions: Sessions,
    private readonly env: Env,
  ) {}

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

  /** 껄룩이 서버가 바뀐 옷을 따라간다. docs/api.md 10번. ":id"보다 위에 있어야 한다. */
  @Get("changes")
  async changes(@Query({ schema: changesSchema }) { since, limit, cursor }: z.output<typeof changesSchema>): Promise<Page<ProductChange>> {
    // since가 있으면 그만 파는 옷도 알려 준다. 판 적 없는 옷은 뺀다.
    const where: Prisma.ProductWhereInput = since ? { updatedAt: { gte: since }, listedAt: { not: null } } : onSale;
    const after: Prisma.ProductWhereInput = cursor ? { OR: [{ updatedAt: { gt: cursor[0] } }, { updatedAt: cursor[0], id: { gt: cursor[1] } }] } : {};
    const [rows, total] = await Promise.all([
      this.db.product.findMany({
        where: { AND: [where, after] },
        select: { id: true, updatedAt: true, status: true, brand: { select: { status: true } }, variants: stockQuery },
        orderBy: [{ updatedAt: "asc" }, { id: "asc" }],
        take: limit + 1,
      }),
      this.db.product.count({ where }),
    ]);
    const shown = rows.slice(0, limit);
    const last = shown.at(-1);
    const products = new Map((await readProducts(this.db, shown.filter(isOnSale).map(({ id }) => id))).map((product) => [product.id, product]));
    return {
      items: shown.map(({ id, updatedAt, variants }) => {
        const product = products.get(id) ?? null;
        return { productId: id, product, stock: product ? toStock(variants) : [], changedAt: updatedAt.toISOString() };
      }),
      nextCursor: last && rows.length > shown.length ? writeCursor([last.updatedAt.toISOString(), last.id]) : null,
      total,
    };
  }

  /** 검색창에 적는 동안 보여 줄 브랜드와 옷 이름 */
  @Get("suggestions")
  async suggestions(@Query({ schema: suggestionsSchema }) { q }: z.infer<typeof suggestionsSchema>): Promise<{ brands: string[]; names: string[] }> {
    const word = q.trim();
    if (!word) return { brands: [], names: [] };
    const suggest = async (unfinished?: string) => {
      const brands = await this.db.$queryRaw<{ name: string }[]>(suggestedBrands(word, SUGGESTED_BRANDS, unfinished));
      const names = await this.db.$queryRaw<{ name: string }[]>(suggestedNames(word, SUGGESTION_COUNT - brands.length, unfinished));
      return { brands: brands.map(({ name }) => name), names: names.map(({ name }) => name) };
    };
    const found = await suggest();
    // "슬랙스"를 적는 사이의 "슬래"처럼 찾은 것이 없으면, 이어질 수 있는 이름을 찾아 목록이 깜박이지 않게 한다.
    const unfinished = found.brands.length + found.names.length === 0 && unfinishedPattern(word);
    return unfinished ? suggest(unfinished) : found;
  }

  /** 최근 본 옷과, 손님의 기록과 닮은 옷. 로그인하지 않은 손님의 기록은 서버에 없다. */
  @Get("recent")
  async recent(@Req() request: Request): Promise<{ seen: Product[]; alike: Product[] }> {
    const userId = await this.sessions.userIdOf(request);
    if (!userId) return { seen: [], alike: [] };
    const views = await this.db.productView.findMany({ where: { userId, product: onSale }, orderBy: [{ viewedAt: "desc" }, { productId: "desc" }], take: SEEN_COUNT });
    const seen = views.map(({ productId }) => productId);
    const alike = await alikeFor(this.db, userId, { skip: seen, count: ALIKE_COUNT });
    return { seen: await readProducts(this.db, seen), alike: await readProducts(this.db, alike) };
  }

  @Post(":id/views")
  @HttpCode(204)
  async view(@Req() request: Request, @Param("id") id: string) {
    const [product, userId] = await Promise.all([this.selling(id), this.sessions.userIdOf(request)]);
    if (!userId) return;
    const viewedAt = new Date();
    await this.db.$transaction([
      this.db.productView.upsert({ where: { userId_productId: { userId, productId: product.id } }, update: { viewedAt }, create: { userId, productId: product.id, viewedAt } }),
      this.db.productAction.create({ data: { userId, productId: product.id, action: "view" } }),
    ]);
  }

  @Post(":id/tries")
  @HttpCode(204)
  async try(@Req() request: Request, @Param("id") id: string, @Body({ schema: trySchema }) { size, colorName, hemCutCm }: z.infer<typeof trySchema>) {
    const [product, userId] = await Promise.all([this.selling(id), this.sessions.userIdOf(request)]);
    if (!product.sizes.some(({ label }) => label === size) || !product.colors.some(({ name }) => name === colorName)) throw new BadRequestException(["size, colorName: 이 상품에 없는 사이즈나 색이에요."]);
    if (hemCutCm > 0 && product.kind !== "pants") throw onlyPants();
    if (userId) await this.db.productAction.create({ data: { userId, productId: product.id, action: "try", sizeLabel: size, colorName, hemCutCm } });
  }

  /** 손님과 비슷한 체형에 입힌 3D */
  @Get(":id/model")
  @UseGuards(LoginGuard)
  async model(@UserId() userId: string, @Param("id") id: string, @Query({ schema: modelSchema }) { size, colorName }: z.infer<typeof modelSchema>): Promise<ProductModel> {
    const [product, { bodyProfile, measurements }] = await Promise.all([
      this.selling(id),
      this.db.user.findUniqueOrThrow({ where: { id: userId }, select: { bodyProfile: true, measurements: true } }),
    ]);
    if (!bodyProfile) throw new HttpException({ code: "BODY_REQUIRED", message: "체형을 먼저 넣어 주세요." }, 409);
    const model = await findModel(this.env.modelsFile, toBodyProfile(bodyProfile, measurements), { productId: product.id, size, colorName });
    if (!model) throw new HttpException({ code: "MODEL_NOT_FOUND", message: "아직 3D로 만들지 않은 옷이에요." }, 404);
    return model;
  }

  private async selling(id: string) {
    const product = z.uuid().safeParse(id).success && (await this.db.product.findUnique({ where: { id, ...onSale }, select: { id: true, kind: true, sizes: { select: { label: true } }, colors: { select: { name: true } } } }));
    if (!product) throw new HttpException({ code: "PRODUCT_NOT_FOUND", message: "없는 상품이에요." }, 404);
    return product;
  }

  @Get(":id")
  async read(@Param("id") id: string): Promise<ProductDetail> {
    const found = z.uuid().safeParse(id).success && (await this.db.product.findUnique({
      where: { id, ...onSale },
      select: { variants: stockQuery },
    }));
    const [product] = found ? await readProducts(this.db, [id]) : [];
    if (!found || !product) throw new HttpException({ code: "PRODUCT_NOT_FOUND", message: "없는 상품이에요." }, 404);
    return {
      product,
      stock: toStock(found.variants),
      // 지금 보는 사람과 비슷한 몸의 구매 기록은 아직 세지 않는다. 0으로 적으면 아무도 없는 것으로 보인다.
      viewerCount: null,
      similarBodies: null,
    };
  }
}
