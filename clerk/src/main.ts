import { existsSync } from "node:fs";
import { Logger } from "@nestjs/common";
import pg from "pg";
import { createApp } from "./app.module.js";
import { readEnv } from "./env.js";
import { startSync } from "./garments/sync.js";
import { makeChat, makeEmbed } from "./llm.js";

if (existsSync(".env")) process.loadEnvFile();
const env = readEnv(process.env);
const logger = new Logger("Clerk");
if (!env.embed) logger.warn("EMBED_API_KEY가 없어 낱말로만 옷을 찾습니다.");
if ("example" in env.shopper) logger.warn(`모든 손님을 예시 손님(${env.shopper.example})으로 봅니다.`);

// allowExitOnIdle이 없으면 서버를 끌 때 쉬고 있는 연결이 끊길 때까지 10초쯤 기다린다.
// query_timeout이 없으면 질의하는 사이에 DB가 사라졌을 때 끝없이 기다려서, 바뀐 상품을 다시 받지 않는다.
const db = new pg.Pool({ connectionString: env.databaseUrl, connectionTimeoutMillis: 5_000, query_timeout: 20_000, allowExitOnIdle: true });
// 쉬고 있던 연결이 끊겨도 서버가 꺼지지 않게 한다. 다음 질의는 새 연결로 한다.
db.on("error", (error) => logger.error(`DB 연결이 끊김: ${error.message}`));

const embed = env.embed && makeEmbed(env.embed);
const app = await createApp(env, { db, embed, ai: makeChat(env.chat) });
app.enableShutdownHooks();
await app.listen(env.port);
startSync(env.shopper, db, embed);
