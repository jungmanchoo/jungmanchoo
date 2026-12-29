import { Body, Controller, Get, HttpException, Param, Post, Query, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";
import { LoginGuard, UserId } from "../auth/login.guard.js";
import { Sessions } from "../auth/sessions.js";
import { changeAlone } from "../cart/cart.js";
import { type Connection, Db } from "../db.js";
import type { Prisma } from "../generated/prisma/client.js";
import { idCursorSchema, limitSchema, type Page, pageOf } from "../page.js";
import { wordsSchema } from "../returns/return.js";
import { hideName } from "../reviews/review.js";
import { gotRepaired } from "./order.js";

type RepairShop = { id: string; name: string; starAverage: number | null; reviewCount: number; days: number; extra: number };
type RepairReview = { id: string; name: string; stars: number; text: string; mine: boolean; createdAt: string };

const listSchema = z.object({ limit: limitSchema, cursor: idCursorSchema.optional() });
const writeSchema = z.object({
  orderId: z.uuid("orderId는 주문 번호예요."),
  stars: z.int("별점은 정수예요.").min(1, "별점은 1부터 5까지예요.").max(5, "별점은 1부터 5까지예요."),
  text: wordsSchema("수선이 어땠는지 적어 주세요.", 300),
});
const refuse = (code: string, message: string) => new HttpException({ code, message }, 409);

async function readRepairReviews(db: Connection, readerId: string | null, where: Prisma.RepairReviewWhereInput, take?: number): Promise<RepairReview[]> {
  const rows = await db.repairReview.findMany({ where, take, orderBy: { id: "desc" }, include: { order: { select: { userId: true, user: { select: { name: true } } } } } });
  return rows.map(({ id, order, stars, text, createdAt }) => ({ id, name: hideName(order.user.name), stars, text, mine: order.userId === readerId, createdAt: createdAt.toISOString() }));
}

@Controller()
export class RepairShopsController {
  constructor(
    private readonly db: Db,
    private readonly sessions: Sessions,
  ) {}

  /** 몇 곳뿐이라 나누지 않고 한 번에 다 준다. */
  @Get("repair-shops")
  async list(): Promise<Page<RepairShop>> {
    const items = await this.db.$queryRaw<RepairShop[]>`
      SELECT s.id, s.name, avg(r.stars)::float8 AS "starAverage", count(r.id)::int AS "reviewCount", s.days, s.extra_price AS extra
      FROM repair_shops s LEFT JOIN orders o ON o.repair_shop_id = s.id LEFT JOIN repair_reviews r ON r.order_id = o.id
      GROUP BY s.id ORDER BY s.id`;
    return { items, nextCursor: null, total: items.length };
  }

  /** 수선집에 달린 후기. 로그인하지 않아도 본다. */
  @Get("repair-shops/:id/reviews")
  async reviews(@Req() request: Request, @Param("id") repairShopId: string, @Query({ schema: listSchema }) { limit, cursor }: z.output<typeof listSchema>): Promise<Page<RepairReview>> {
    const shop = z.uuid().safeParse(repairShopId).success && (await this.db.repairShop.findUnique({ where: { id: repairShopId }, select: { id: true } }));
    if (!shop) throw new HttpException({ code: "REPAIR_SHOP_NOT_FOUND", message: "없는 수선집이에요." }, 404);
    const readerId = (await this.sessions.userIdOf(request)) ?? null;
    const where = { order: { repairShopId } };
    const [reviews, total] = await Promise.all([readRepairReviews(this.db, readerId, { ...where, ...(cursor && { id: { lt: cursor } }) }, limit + 1), this.db.repairReview.count({ where })]);
    return pageOf(reviews, limit, total);
  }

  /** 수선한 옷을 받은 손님이 주문 하나에 한 번만 쓴다. 어느 수선집인지는 주문에서 읽는다. */
  @Post("repair-reviews")
  @UseGuards(LoginGuard)
  write(@UserId() userId: string, @Body({ schema: writeSchema }) { orderId, stars, text }: z.infer<typeof writeSchema>): Promise<RepairReview> {
    return changeAlone(this.db, { userId }, async (tx) => {
      const order = await tx.order.findUnique({ where: { id: orderId, userId }, include: { repairReview: true, shipments: { include: { items: true } } } });
      if (!order) throw new HttpException({ code: "ORDER_NOT_FOUND", message: "없는 주문이에요." }, 404);
      if (!order.repairShopId) throw refuse("NO_REPAIR", "수선을 맡기지 않은 주문이에요.");
      if (!gotRepaired(order.shipments)) throw refuse("NOT_DELIVERED", "수선한 옷을 받은 뒤에 후기를 쓸 수 있어요.");
      if (order.repairReview) throw refuse("ALREADY_REVIEWED", "이미 수선 후기를 쓴 주문이에요.");
      const { id } = await tx.repairReview.create({ data: { orderId, stars, text } });
      return (await readRepairReviews(tx, userId, { id }))[0];
    });
  }
}
