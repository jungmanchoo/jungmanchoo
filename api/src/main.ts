import { existsSync } from "node:fs";
import { NestFactory } from "@nestjs/core";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { AppModule } from "./app.module.js";
import { useBodyParsers } from "./body-parser.js";
import { Env } from "./env.js";

if (existsSync(".env")) process.loadEnvFile();

const app = await NestFactory.create<NestExpressApplication>(AppModule);
const { port, webOrigin } = app.get(Env);
// 화면이 쿠키를 함께 보내므로 주소를 하나로 정해 둔다.
app.enableCors({ origin: webOrigin, credentials: true, methods: ["GET", "POST", "PUT", "PATCH", "DELETE"] });
// 413에도 CORS 헤더가 붙게 enableCors 뒤에 붙인다.
useBodyParsers(app);
app.enableShutdownHooks();
await app.listen(port);
