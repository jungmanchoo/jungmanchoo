// 아직 DB에 반영하지 않은 migration을 찾습니다. deploy/deploy.sh가 새 api를 켜기 전에 부릅니다.
// 사용법: node prisma/pending.mjs
// 끝 번호: 0 없음, 10 자동으로 반영해도 됨, 11 사람이 봐야 함, 1 확인하지 못함
import { readdirSync, readFileSync } from "node:fs";
import { PrismaPg } from "@prisma/adapter-pg";
import { isRisky } from "./risky.mjs";

const db = await new PrismaPg({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 10_000 }).connect();
const { rows } = await db.queryRaw({
  sql: "SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL",
  args: [],
  argTypes: [],
});
await db.dispose();

const done = new Set(rows.map(([name]) => name));
const folder = new URL("migrations/", import.meta.url);
const pending = readdirSync(folder, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && !done.has(entry.name))
  .map(({ name }) => ({ name, risky: isRisky(readFileSync(new URL(`${name}/migration.sql`, folder), "utf8")) }));

for (const { name, risky } of pending) console.log(`${name}${risky ? " (사람이 봐야 함)" : ""}`);
if (pending.length > 0) process.exitCode = pending.some(({ risky }) => risky) ? 11 : 10;
