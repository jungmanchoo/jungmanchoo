import { BadRequestException, Body, Controller, Get, HttpException, type INestApplication, Module, Post } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { afterAll, beforeAll, expect, test } from "vitest";
import { AppModule } from "./app.module.js";
import { readEnv } from "./env.js";

@Controller("broken")
class BrokenController {
  @Get("order")
  order() {
    throw new HttpException({ code: "ORDER_NOT_FOUND", message: "없는 주문이에요." }, 404);
  }
  @Get("crash")
  crash() {
    throw new Error("비밀번호가 든 내부 오류");
  }
  @Get("fields")
  fields() {
    throw new BadRequestException(["price must be an integer"]);
  }
  @Post("echo")
  echo(@Body() body: unknown) {
    return body;
  }
}

@Module({ imports: [AppModule], controllers: [BrokenController] })
class TestModule {}

let app: INestApplication;
let url: string;
beforeAll(async () => {
  app = await NestFactory.create(TestModule, { logger: false });
  await app.listen(0, "127.0.0.1");
  url = await app.getUrl();
});
afterAll(() => app.close());

const ask = async (path: string, init?: RequestInit) => {
  const response = await fetch(url + path, init);
  return { status: response.status, body: await response.json() };
};
const post = (body: string) => ask("/broken/echo", { method: "POST", headers: { "Content-Type": "application/json" }, body });

test("상태 확인 주소는 ok를 답한다", async () => {
  expect(await ask("/health")).toEqual({ status: 200, body: { status: "ok" } });
});

test("직접 정한 오류는 code와 message를 그대로 답한다", async () => {
  expect(await ask("/broken/order")).toEqual({ status: 404, body: { code: "ORDER_NOT_FOUND", message: "없는 주문이에요." } });
});

test("예상하지 못한 오류는 내용을 숨기고 500을 답한다", async () => {
  expect(await ask("/broken/crash")).toEqual({ status: 500, body: { code: "INTERNAL_SERVER_ERROR", message: "잠시 뒤에 다시 해 주세요." } });
});

test("여러 칸이 틀리면 details에 담는다", async () => {
  expect(await ask("/broken/fields")).toEqual({ status: 400, body: { code: "BAD_REQUEST", message: "입력한 값을 확인해 주세요.", details: ["price must be an integer"] } });
});

test("없는 주소, 깨진 JSON, 너무 큰 본문도 같은 모양으로 답한다", async () => {
  expect(await ask("/nowhere")).toMatchObject({ status: 404, body: { code: "NOT_FOUND", message: expect.any(String) } });
  expect(await post("{")).toMatchObject({ status: 400, body: { code: "BAD_REQUEST", message: expect.any(String) } });
  expect(await post(JSON.stringify("x".repeat(200_000)))).toMatchObject({ status: 413, body: { code: "PAYLOAD_TOO_LARGE", message: expect.any(String) } });
});

test("설정이 비어 있으면 기본값을 쓰고, 틀리면 서버를 켜지 않는다", () => {
  const DATABASE_URL = "postgresql://api@localhost/api";
  expect(readEnv({ DATABASE_URL })).toEqual({ port: 4000, webOrigin: "http://localhost:3000", databaseUrl: DATABASE_URL, bodyServerUrl: "http://localhost:8000", modelsFile: "" });
  expect(readEnv({ DATABASE_URL, PORT: "8080", WEB_ORIGIN: "https://example.com", BODY_SERVER_URL: "http://127.0.0.1:9000", MODELS_FILE: "/models/models.json" })).toEqual({ port: 8080, webOrigin: "https://example.com", databaseUrl: DATABASE_URL, bodyServerUrl: "http://127.0.0.1:9000", modelsFile: "/models/models.json" });
  for (const PORT of ["abc", "0", "-1", "70000", "80.5"]) expect(() => readEnv({ DATABASE_URL, PORT })).toThrow("PORT");
  for (const WEB_ORIGIN of ["localhost:3000", "http://localhost:3000/", "*"]) expect(() => readEnv({ DATABASE_URL, WEB_ORIGIN })).toThrow("WEB_ORIGIN");
  for (const BODY_SERVER_URL of ["localhost:8000", "http://localhost:8000/", "*"]) expect(() => readEnv({ DATABASE_URL, BODY_SERVER_URL })).toThrow("BODY_SERVER_URL");
  expect(readEnv({ DATABASE_URL, BODY_SERVER_URL: "" }).bodyServerUrl).toBe("http://localhost:8000");
  for (const url of [undefined, "", "mysql://api:secret@localhost/api"]) expect(() => readEnv({ DATABASE_URL: url })).toThrow(/^DATABASE_URL이 없거나(?!.*secret)/);
});
