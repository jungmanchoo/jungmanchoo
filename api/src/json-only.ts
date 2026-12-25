import { HttpException } from "@nestjs/common";
import type { NextFunction, Request, Response } from "express";

/** 본문이 있으면 JSON만 받는다. HTML 폼을 받으면 다른 사이트가 손님을 자기 계정으로 몰래 로그인시킬 수 있다. */
export function jsonOnly(request: Request, _response: Response, next: NextFunction) {
  // 본문이 없으면 is()가 null을 준다.
  if (request.is("json") === false) throw new HttpException({ code: "UNSUPPORTED_MEDIA_TYPE", message: "JSON으로 보내 주세요." }, 415);
  next();
}
