import { existsSync } from "node:fs";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module.js";
import { readEnv } from "./env.js";

if (existsSync(".env")) process.loadEnvFile();
const { port, webOrigin } = readEnv(process.env);

const app = await NestFactory.create(AppModule);
// 화면이 쿠키를 함께 보내므로 주소를 하나로 정해 둔다.
app.enableCors({ origin: webOrigin, credentials: true });
await app.listen(port);
