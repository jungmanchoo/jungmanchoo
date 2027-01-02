import type { IncomingMessage } from "node:http";
import type { NestExpressApplication } from "@nestjs/platform-express";
import type { Request } from "express";

const PHOTO_PATHS = ["/me/body/photos", "/me/body/photos/queue"];

/** 사진으로 재는 주소만 본문을 5MB까지 받는다. 나머지 주소는 100kb다. */
export function useBodyParsers(app: NestExpressApplication) {
  app.useBodyParser("json", {
    limit: "5mb",
    type: (request: IncomingMessage) => {
      const req = request as Request;
      return req.method === "POST" && PHOTO_PATHS.includes(req.path) && Boolean(req.is("json"));
    },
  });
  // 첫 파서만 두면 Nest가 jsonParser가 이미 있다고 보고 기본 파서를 더하지 않는다. 나머지 주소에도 필요하다.
  app.useBodyParser("json");
}
