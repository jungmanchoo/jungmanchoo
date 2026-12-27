import { type CanActivate, createParamDecorator, type ExecutionContext, HttpException, Injectable } from "@nestjs/common";
import type { Request } from "express";
import { z } from "zod";
import { type Connection, Db } from "../db.js";
import { type Brand, Prisma } from "../generated/prisma/client.js";
import type { ShopStatus } from "../generated/prisma/enums.js";

/** docs/api.md 8번의 Shop. 사업자 번호, 서류, 계좌, 반품 주소는 저장하는 방법을 정하기 전이라 아직 받지 않는다. */
export type Shop = { id: string; name: string; status: ShopStatus; requestNote: string | null; canReapply: boolean };
export const toShop = ({ id, name, status, requestNote, reappliedAt }: Brand): Shop => ({ id, name, status, requestNote, canReapply: status === "refused" && !reappliedAt });

export const shopSchema = z.object({
  name: z.string("가게 이름을 적어 주세요.").transform((name) => name.normalize("NFC").replace(/\s+/g, " ").trim())
    .pipe(z.string().min(1, "가게 이름을 적어 주세요.").max(16, "가게 이름은 16자까지예요.").regex(/^[^\p{Cc}\p{Cf}]*$/u, "가게 이름에 쓸 수 없는 글자가 있어요.")),
});

const nameTaken = () => new HttpException({ code: "SHOP_NAME_TAKEN", message: "이미 있는 가게 이름이에요. 다른 이름을 적어 주세요." }, 409);

/** 손님이 헷갈리지 않게, 띄어쓰기나 대소문자만 다른 이름도 겹친 것으로 본다. */
export async function checkName(tx: Connection, name: string, ownerId: string) {
  // 비슷한 이름을 동시에 보내면 한 사람씩 확인한다. DB의 규칙은 글자가 똑같은 이름만 막는다.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(lower(replace(${name}, ' ', '')), 0))`;
  const [same] = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM brands WHERE lower(replace(name, ' ', '')) = lower(replace(${name}, ' ', '')) AND owner_id IS DISTINCT FROM ${ownerId}::uuid LIMIT 1`;
  if (same) throw nameTaken();
}
/** 두 사람이 같은 이름을 동시에 보내면 checkName을 둘 다 지나므로, DB가 거절한 것도 같은 오류로 바꾼다. */
export const orNameTaken = (error: unknown): never => {
  throw error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002" ? nameTaken() : error;
};

type SellerRequest = Request & { userId: string; shopId: string };

/** 승인된 가게의 주인만 부를 수 있는 주소에 붙인다. LoginGuard 뒤에 적는다. */
@Injectable()
export class SellerGuard implements CanActivate {
  constructor(private readonly db: Db) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<SellerRequest>();
    const shop = await this.db.brand.findUnique({ where: { ownerId: request.userId } });
    if (shop?.status !== "approved") throw new HttpException({ code: "SHOP_NOT_APPROVED", message: "입점이 승인되면 할 수 있어요." }, 403);
    request.shopId = shop.id;
    return true;
  }
}

/** 가게가 있으면 승인과 상관없이 부를 수 있다. 운영자가 가게를 멈춰도 이미 받은 주문은 보내고 반품을 처리해야 한다. LoginGuard 뒤에 적는다. */
@Injectable()
export class ShopOwnerGuard implements CanActivate {
  constructor(private readonly db: Db) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<SellerRequest>();
    const shop = await this.db.brand.findUnique({ where: { ownerId: request.userId } });
    if (!shop) throw new HttpException({ code: "SHOP_NOT_FOUND", message: "아직 입점을 신청하지 않았어요." }, 404);
    request.shopId = shop.id;
    return true;
  }
}

/** SellerGuard나 ShopOwnerGuard를 붙인 주소에서 내 가게의 번호를 받는다. */
export const ShopId = createParamDecorator((_: unknown, context: ExecutionContext) => context.switchToHttp().getRequest<SellerRequest>().shopId);
