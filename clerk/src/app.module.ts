import { type DynamicModule, Module } from "@nestjs/common";
import { APP_FILTER, NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { Clerk } from "./agent.js";
import type { Db } from "./db.js";
import type { Env } from "./env.js";
import { ErrorFilter } from "./error.filter.js";
import { GarmentStore } from "./garments/store.js";
import { HealthController } from "./health.controller.js";
import type { Chat, Embed, See } from "./llm.js";
import { MessagesController, SHOPPER_SOURCE } from "./messages.controller.js";

/** 서버 밖에 있어서 시험할 때 가짜로 바꾸는 것 */
export type Outside = { db: Db; embed: Embed | null; ai: { chat: Chat; see: See } };
type Settings = Pick<Env, "webOrigin" | "shopper" | "imageOrigins">;

@Module({})
export class AppModule {
  static with({ shopper, imageOrigins }: Settings, { db, embed, ai }: Outside): DynamicModule {
    return {
      module: AppModule,
      controllers: [HealthController, MessagesController],
      providers: [
        { provide: APP_FILTER, useClass: ErrorFilter },
        { provide: Clerk, useValue: new Clerk(ai, new GarmentStore(db, embed), imageOrigins, "shopApiUrl" in shopper ? shopper.shopApiUrl : undefined) },
        { provide: SHOPPER_SOURCE, useValue: shopper },
      ],
    };
  }
}

/** main.ts와 테스트가 같은 설정으로 서버를 만든다. */
export async function createApp(settings: Settings, outside: Outside, options: { logger?: false } = {}): Promise<NestExpressApplication> {
  // Nest는 기본으로 폼(urlencoded)도 읽는다. 다른 사이트의 폼이 손님의 쿠키로 말을 걸 수 없게 JSON만 읽는다.
  const app = await NestFactory.create<NestExpressApplication>(AppModule.with(settings, outside), { ...options, bodyParser: false });
  // 화면이 줄인 사진(긴 쪽 1024px)이 함께 온다.
  app.useBodyParser("json", { limit: "3mb" });
  // 한 곳에서 너무 많이 부르는지 IP로 센다. 사설망에 있는 우리 프록시가 적어 준 주소만 믿는다.
  app.set("trust proxy", "loopback, linklocal, uniquelocal");
  app.enableCors({ origin: settings.webOrigin, credentials: true });
  return app;
}
