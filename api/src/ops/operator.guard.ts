import { type CanActivate, type ExecutionContext, HttpException, Injectable } from "@nestjs/common";
import type { Request } from "express";
import { Db } from "../db.js";

/** 운영자만 부를 수 있는 주소에 붙인다. LoginGuard 뒤에 적는다. */
@Injectable()
export class OperatorGuard implements CanActivate {
  constructor(private readonly db: Db) {}

  async canActivate(context: ExecutionContext) {
    const { userId } = context.switchToHttp().getRequest<Request & { userId: string }>();
    const { role } = await this.db.user.findUniqueOrThrow({ where: { id: userId }, select: { role: true } });
    if (role !== "operator") throw new HttpException({ code: "FORBIDDEN", message: "운영자만 볼 수 있어요." }, 403);
    return true;
  }
}
