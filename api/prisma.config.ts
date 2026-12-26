import { existsSync } from "node:fs";
import { defineConfig } from "prisma/config";

// 이미 적어 준 DATABASE_URL이 있으면 .env보다 먼저 쓴다.
if (existsSync(".env")) process.loadEnvFile();
const url = process.env.DATABASE_URL ?? "";

// 아래 명령은 표를 통째로 지우거나 고칠 수 있어서 내 컴퓨터의 DB에만 쓴다. 공유 DB에는 migrate deploy만 쓴다.
const command = process.argv.slice(2).join(" ");
const localOnly = /\b(migrate (dev|reset)|db (push|execute))\b/.test(command);
const isLocal = URL.canParse(url) && ["localhost", "127.0.0.1"].includes(new URL(url).hostname);
// --url로 다른 DB를 고르면 DATABASE_URL을 보지 않으므로 함께 막는다.
if (localOnly && (!isLocal || /--url\b/.test(command))) throw new Error("이 명령은 내 컴퓨터의 DB에만 쓸 수 있습니다. api/.env의 DATABASE_URL을 확인하세요.");

// 다른 접속이 표를 잡고 있으면 10초만 기다린다. 더 기다리면 그 뒤에 온 손님의 요청까지 함께 멈춘다.
function withLockTimeout(address: string) {
  const target = new URL(address);
  target.searchParams.set("options", "-c lock_timeout=10s");
  return target.href;
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: URL.canParse(url) ? withLockTimeout(url) : url },
});
