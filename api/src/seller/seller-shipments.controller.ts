import { Body, Controller, Get, HttpCode, HttpException, Param, Post, Query, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { LoginGuard } from "../auth/login.guard.js";
import { type Connection, Db } from "../db.js";
import type { ShipmentStatus } from "../generated/prisma/enums.js";
import { idCursorSchema, limitSchema, type Page, pageOf } from "../page.js";
import { readShipments, type SellerShipment } from "./shipment.js";
import { ShopId, ShopOwnerGuard } from "./shop.js";

const tabs = {
  new: { status: { in: ["paid", "preparing"] as ShipmentStatus[] }, order: { canceledAt: null } },
  sent: { status: { in: ["shipped", "delivered"] as ShipmentStatus[] }, order: { canceledAt: null } },
  canceled: { order: { canceledAt: { not: null } } },
};
const listSchema = z.object({ limit: limitSchema, cursor: idCursorSchema.optional(), tab: z.enum(["new", "sent", "canceled"]).default("new") });
const sendSchema = z.object({
  carrier: z.string("택배사를 적어 주세요.").trim().min(1, "택배사를 적어 주세요.").max(20, "택배사는 20자까지예요.").regex(/^\P{Cc}*$/u, "택배사에 쓸 수 없는 글자가 있어요."),
  trackingNumber: z.string("송장 번호를 적어 주세요.").transform((text) => text.replace(/[\s-]/g, "")).pipe(z.string().regex(/^[0-9A-Za-z]{8,20}$/, "송장 번호는 숫자와 영문 8자에서 20자예요.")),
});
const refuse = (code: string, message: string) => new HttpException({ code, message }, 409);

/** 우리 가게가 보낼 주문. 도착했는지는 택배사와 이어야 알 수 있어서 아직 바꾸지 않는다. */
@Controller("seller/shipments")
@UseGuards(LoginGuard, ShopOwnerGuard)
export class SellerShipmentsController {
  constructor(private readonly db: Db) {}

  /** 나중에 들어온 주문부터 */
  @Get()
  async list(@ShopId() brandId: string, @Query({ schema: listSchema }) { limit, cursor, tab }: z.output<typeof listSchema>): Promise<Page<SellerShipment>> {
    const mine = { brandId, ...tabs[tab] };
    const [rows, total] = await Promise.all([
      this.db.shipment.findMany({ where: { ...mine, ...(cursor && { id: { lt: cursor } }) }, select: { id: true }, orderBy: { id: "desc" }, take: limit + 1 }),
      this.db.shipment.count({ where: mine }),
    ]);
    const page = pageOf(rows, limit, total);
    return { ...page, items: await readShipments(this.db, page.items.map(({ id }) => id)) };
  }

  /** 준비를 시작하면 손님이 취소할 수 없다. 두 번 눌러도 결과는 같다. */
  @Post(":id/prepare")
  @HttpCode(200)
  prepare(@ShopId() brandId: string, @Param("id") id: string): Promise<SellerShipment> {
    return this.change(brandId, id, async (tx, status) => {
      if (status === "paid") await tx.shipment.update({ where: { id }, data: { status: "preparing" } });
    });
  }

  /** 보낸 뒤에 다시 부르면 잘못 적은 택배사와 송장 번호를 고친다. */
  @Post(":id/send")
  @HttpCode(200)
  send(@ShopId() brandId: string, @Param("id") id: string, @Body({ schema: sendSchema }) parcel: z.output<typeof sendSchema>): Promise<SellerShipment> {
    return this.change(brandId, id, async (tx, status) => {
      if (status === "paid") throw refuse("NOT_PREPARING", "준비를 시작한 뒤에 보낼 수 있어요.");
      await tx.shipment.update({ where: { id }, data: { ...parcel, ...(status === "preparing" && { status: "shipped" }) } });
    });
  }

  /** 손님의 취소와 겹치지 않게 배송을 먼저 잡고, 그 뒤에 취소했는지 읽는다. 취소하는 주소도 같은 줄을 잡는다. */
  private change(brandId: string, id: string, act: (tx: Connection, status: ShipmentStatus) => Promise<void>): Promise<SellerShipment> {
    const none = () => new HttpException({ code: "SHIPMENT_NOT_FOUND", message: "없는 주문이에요." }, 404);
    if (!z.uuid().safeParse(id).success) throw none();
    return this.db.$transaction(async (tx) => {
      const [row] = await tx.$queryRaw<{ status: ShipmentStatus }[]>`SELECT status::text FROM shipments WHERE id = ${id}::uuid AND brand_id = ${brandId}::uuid FOR UPDATE`;
      if (!row) throw none();
      if (await tx.order.findFirst({ where: { shipments: { some: { id } }, canceledAt: { not: null } }, select: { id: true } })) throw refuse("ORDER_CANCELED", "손님이 취소한 주문이에요.");
      await act(tx, row.status);
      return (await readShipments(tx, [id]))[0];
    });
  }
}
