import { type CanActivate, createParamDecorator, type ExecutionContext, HttpException, Injectable } from "@nestjs/common";
import type { Request } from "express";
import { Sessions } from "./sessions.js";

type LoggedInRequest = Request & { userId: string };

/** 로그인한 손님만 부를 수 있는 주소에 붙인다. */
@Injectable()
export class LoginGuard implements CanActivate {
  constructor(private readonly sessions: Sessions) {}

  async canActivate(context: ExecutionContext) {
    const request = context.switchToHttp().getRequest<LoggedInRequest>();
    const userId = await this.sessions.userIdOf(request);
    if (!userId) throw new HttpException({ code: "UNAUTHENTICATED", message: "로그인해 주세요." }, 401);
    request.userId = userId;
    return true;
  }
}

/** LoginGuard를 붙인 주소에서 로그인한 회원의 번호를 받는다. */
export const UserId = createParamDecorator((_: unknown, context: ExecutionContext) => context.switchToHttp().getRequest<LoggedInRequest>().userId);
