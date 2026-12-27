import { BadRequestException, Body, Controller, Get, Headers, HttpCode, HttpException, Param, Post, Query, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { LoginGuard, UserId } from "../auth/login.guard.js";
import { changeAlone, toCartItem } from "../cart/cart.js";
import { Db } from "../db.js";
import { PayWay } from "../generated/prisma/enums.js";
import { idCursorSchema, limitSchema, type Page, pageOf } from "../page.js";
import { changeStock, type Order, readOrders } from "./order.js";
import { calculate, type Quote, type QuoteRequest, quoteSchema } from "./quote.js";

const line = (name: string, max: number) => z.string(`${name} 칸이 없어요.`).trim().max(max, `${name}: ${max}자까지예요.`).regex(/^\P{Cc}*$/u, `${name}: 쓸 수 없는 글자가 있어요.`);
const filled = (name: string, max: number) => line(name, max).min(1, `${name}: 꼭 적어 주세요.`);
const orderSchema = quoteSchema.extend({
  receiver: z.object({ name: filled("이름", 20), phone: filled("전화번호", 20), address: filled("주소", 200), addressDetail: line("자세한 주소", 100), memo: line("배송 메모", 100) }),
  payWay: z.enum(PayWay),
  expectedTotal: z.int("expectedTotal은 정수예요."),
});
const keySchema = z.string().regex(/^[\x21-\x7e]{1,100}$/);

const listSchema = z.object({ limit: limitSchema, cursor: idCursorSchema.optional() });

const noOrder = () => new HttpException({ code: "ORDER_NOT_FOUND", message: "없는 주문이에요." }, 404);

@Controller("orders")
@UseGuards(LoginGuard)
export class OrdersController {
  constructor(private readonly db: Db) {}

  @Post("quote")
  @HttpCode(200)
  async quote(@UserId() userId: string, @Body({ schema: quoteSchema }) request: QuoteRequest): Promise<Quote> {
    const { items, goods, hems, discount, shipping, total, coupons } = await calculate(this.db, userId, request);
    return { items: items.map(toCartItem), goods, hems, discount, shipping, total, coupons: coupons.map(({ userCouponId: _, ...coupon }) => coupon) };
  }

  /** 결제 방식을 정하기 전이라, 주문하면 바로 결제된 것으로 본다(docs/api.md 14번). */
  @Post()
  order(@UserId() userId: string, @Headers("idempotency-key") key: string | undefined, @Body({ schema: orderSchema }) body: z.infer<typeof orderSchema>): Promise<Order> {
    const idempotencyKey = keySchema.safeParse(key).data;
    if (!idempotencyKey) throw new BadRequestException(["Idempotency-Key: 주문마다 새로 만든 값을 머리글에 넣어 주세요."]);
    // 도중에 거절하면 재고와 장바구니가 모두 처음으로 돌아간다.
    return changeAlone(this.db, { userId }, async (tx) => {
      const [made] = await readOrders(tx, { userId, idempotencyKey });
      if (made) return made;

      const { items, goods, hems, discount, shipping, total, userCouponId, repairShopId, needsRepairShop } = await calculate(tx, userId, body);
      if (items.length === 0) throw new HttpException({ code: "EMPTY_CART", message: "주문할 옷이 없어요." }, 400);
      if (needsRepairShop) throw new BadRequestException(["repairShopId: 밑단을 줄일 수선집을 골라 주세요."]);
      const stopped = items.filter(({ left }) => left === 0).map(({ variantId }) => variantId);
      const changed = await changeStock(tx, items.map(({ product, variantId, quantity }) => ({ productId: product.id, variantId, change: -quantity })));
      const short = new Set([...stopped, ...changed.short]);
      if (short.size > 0) {
        throw new HttpException({ code: "OUT_OF_STOCK", message: "그사이 다 팔린 옷이 있어요.", details: { itemIds: items.filter(({ variantId }) => short.has(variantId)).map(({ id }) => id) } }, 409);
      }
      if (total !== body.expectedTotal) throw new HttpException({ code: "PRICE_CHANGED", message: "그사이 금액이 바뀌었어요. 새 금액을 확인하고 다시 눌러 주세요." }, 409);

      const { name: receiverName, phone: receiverPhone, address, addressDetail, memo } = body.receiver;
      const { id } = await tx.order.create({
        data: { userId, idempotencyKey, goods, hems, discount, shipping, total, payWay: body.payWay, userCouponId, repairShopId, receiverName, receiverPhone, address, addressDetail, memo },
      });
      // 브랜드마다 따로 보내므로 배송도 브랜드마다 하나씩 만든다.
      const brands = new Map(await Promise.all([...new Set(items.map(({ product }) => product.brand))].map(async (name) => [name, (await tx.brand.findUniqueOrThrow({ where: { name } })).id] as const)));
      for (const [brand, brandId] of brands) {
        const shipment = await tx.shipment.create({ data: { orderId: id, brandId } });
        const bought = await tx.orderItem.createManyAndReturn({
          select: { id: true, productId: true },
          data: items.filter(({ product }) => product.brand === brand).map(({ product, variantId, colorName, size, hemCutCm, quantity }) => ({
            shipmentId: shipment.id, productId: product.id, variantId, name: product.name, colorName, sizeLabel: size, hemCutCm, quantity, price: product.salePrice,
            colorHex: product.colors.find(({ name }) => name === colorName)!.hex, stockTaken: !changed.unknown.includes(variantId),
          })),
        });
        await tx.productAction.createMany({ data: bought.map(({ id: orderItemId, productId }) => ({ userId, productId, action: "buy" as const, orderItemId })) });
      }
      await tx.cartItem.deleteMany({ where: { id: { in: items.map((item) => item.id) } } });
      const [order] = await readOrders(tx, { id });
      return order;
    });
  }

  @Get()
  async list(@UserId() userId: string, @Query({ schema: listSchema }) { limit, cursor }: z.output<typeof listSchema>): Promise<Page<Order>> {
    const [orders, total] = await Promise.all([readOrders(this.db, { userId, ...(cursor && { id: { lt: cursor } }) }, limit + 1), this.db.order.count({ where: { userId } })]);
    return pageOf(orders, limit, total);
  }

  @Get(":id")
  async read(@UserId() userId: string, @Param("id") id: string): Promise<Order> {
    const [order] = z.uuid().safeParse(id).success ? await readOrders(this.db, { id, userId }) : [];
    if (!order) throw noOrder();
    return order;
  }

  /** 재고를 돌려놓는다. 쿠폰은 취소한 주문을 빼고 세므로 저절로 다시 쓸 수 있다. */
  @Post(":id/cancel")
  @HttpCode(200)
  cancel(@UserId() userId: string, @Param("id") id: string): Promise<Order> {
    if (!z.uuid().safeParse(id).success) throw noOrder();
    return changeAlone(this.db, { userId }, async (tx) => {
      const order = await tx.order.findUnique({ where: { id, userId } });
      if (!order) throw noOrder();
      if (!order.canceledAt) {
        // 판매자가 그사이에 준비를 시작하지 못하게 배송을 잡아 둔다. 판매자 주소도 이 줄을 고친다.
        const shipments = await tx.$queryRaw<{ id: string; status: string; canceledAt: Date | null }[]>`SELECT id, status::text, canceled_at AS "canceledAt" FROM shipments WHERE order_id = ${id}::uuid ORDER BY id FOR UPDATE`;
        const left = shipments.filter(({ canceledAt }) => !canceledAt);
        if (left.some(({ status }) => status !== "paid")) throw new HttpException({ code: "ALREADY_PREPARING", message: "판매자가 준비를 시작해서 취소할 수 없어요." }, 409);
        // 그사이 판매자가 모두 취소했으면 주문은 이미 취소되어 있다. 판매자가 취소한 옷의 재고는 돌려놓지 않는다.
        if (left.length > 0) await tx.order.update({ where: { id }, data: { canceledAt: new Date() } });
        const items = await tx.orderItem.findMany({ where: { stockTaken: true, shipmentId: { in: left.map((shipment) => shipment.id) } } });
        await changeStock(tx, items.map(({ productId, variantId, quantity }) => ({ productId, variantId, change: quantity })));
      }
      const [canceled] = await readOrders(tx, { id });
      return canceled;
    });
  }
}
