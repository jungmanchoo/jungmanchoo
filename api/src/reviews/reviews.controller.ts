import { Body, Controller, Delete, Get, HttpCode, HttpException, Param, Post, Query, Req, UseGuards } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";
import { LoginGuard, UserId } from "../auth/login.guard.js";
import { Sessions } from "../auth/sessions.js";
import { changeAlone } from "../cart/cart.js";
import { Db } from "../db.js";
import type { Prisma } from "../generated/prisma/client.js";
import { ReviewFit } from "../generated/prisma/enums.js";
import { idCursorSchema, limitSchema, type Page, pageOf } from "../page.js";
import { onSale } from "../products/product.js";
import { wordsSchema } from "../returns/return.js";
import { type Review, readReviews } from "./review.js";

const listSchema = z.object({ limit: limitSchema, cursor: idCursorSchema.optional() });
type ListQuery = z.output<typeof listSchema>;
const writeSchema = z.object({
  orderItemId: z.uuid("orderItemId는 주문한 옷의 번호예요."),
  stars: z.int("별점은 정수예요.").min(1, "별점은 1부터 5까지예요.").max(5, "별점은 1부터 5까지예요."),
  fit: z.enum(ReviewFit, "fit은 small, right, large 중 하나예요."),
  text: wordsSchema("입어 보니 어땠는지 적어 주세요.", 300),
  showHeight: z.boolean("키를 함께 보여 줄지 true나 false로 적어 주세요."),
});
const refuse = (code: string, message: string) => new HttpException({ code, message }, 409);

@Controller()
export class ReviewsController {
  constructor(
    private readonly db: Db,
    private readonly sessions: Sessions,
  ) {}

  /** 상품에 달린 후기. 로그인하지 않아도 본다. */
  @Get("products/:id/reviews")
  async ofProduct(@Req() request: Request, @Param("id") productId: string, @Query({ schema: listSchema }) query: ListQuery): Promise<Page<Review>> {
    const product = z.uuid().safeParse(productId).success && (await this.db.product.findUnique({ where: { id: productId, ...onSale }, select: { id: true } }));
    if (!product) throw new HttpException({ code: "PRODUCT_NOT_FOUND", message: "없는 상품이에요." }, 404);
    return this.page((await this.sessions.userIdOf(request)) ?? null, { productId }, query);
  }

  @Get("me/reviews")
  @UseGuards(LoginGuard)
  mine(@UserId() userId: string, @Query({ schema: listSchema }) query: ListQuery): Promise<Page<Review>> {
    return this.page(userId, { userId }, query);
  }

  /** 받은 옷에만 쓰고, 판매자는 자기 가게의 옷에 쓰지 못한다. 키는 손님이 보여 주겠다고 했을 때만, 쓴 때의 값을 남긴다. */
  @Post("reviews")
  @UseGuards(LoginGuard)
  write(@UserId() userId: string, @Body({ schema: writeSchema }) { orderItemId, showHeight, ...words }: z.infer<typeof writeSchema>): Promise<Review> {
    return changeAlone(this.db, { userId }, async (tx) => {
      const item = await tx.orderItem.findFirst({ where: { id: orderItemId, shipment: { order: { userId } } }, include: { review: true, shipment: { include: { brand: true } } } });
      if (!item) throw new HttpException({ code: "ORDER_ITEM_NOT_FOUND", message: "주문한 옷이 아니에요." }, 404);
      if (item.shipment.brand.ownerId === userId) throw refuse("OWN_PRODUCT", "내 가게의 옷에는 후기를 쓸 수 없어요.");
      if (item.shipment.status !== "delivered") throw refuse("NOT_DELIVERED", "옷을 받은 뒤에 후기를 쓸 수 있어요.");
      if (item.review) throw refuse("ALREADY_REVIEWED", "이미 후기를 쓴 옷이에요.");
      const body = showHeight ? await tx.bodyProfile.findUnique({ where: { userId }, select: { heightCm: true } }) : null;
      const { id } = await tx.review.create({ data: { ...words, orderItemId, userId, productId: item.productId, heightCm: body?.heightCm ?? null } });
      return (await readReviews(tx, userId, { id }))[0];
    });
  }

  /** 지우면 같은 옷에 다시 쓸 수 있다. */
  @Delete("reviews/:id")
  @HttpCode(204)
  @UseGuards(LoginGuard)
  async remove(@UserId() userId: string, @Param("id") id: string): Promise<void> {
    const { count } = z.uuid().safeParse(id).success ? await this.db.review.deleteMany({ where: { id, userId } }) : { count: 0 };
    if (count === 0) throw new HttpException({ code: "REVIEW_NOT_FOUND", message: "없는 후기예요." }, 404);
  }

  private async page(readerId: string | null, where: Prisma.ReviewWhereInput, { limit, cursor }: ListQuery): Promise<Page<Review>> {
    const [reviews, total] = await Promise.all([readReviews(this.db, readerId, { ...where, ...(cursor && { id: { lt: cursor } }) }, limit + 1), this.db.review.count({ where })]);
    return pageOf(reviews, limit, total);
  }
}
