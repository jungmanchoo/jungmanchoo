import { spawnSync } from "node:child_process";
import { afterAll, beforeAll, expect, test } from "vitest";
import { Db } from "../src/db.js";
import { readEnv } from "../src/env.js";
import { isRisky } from "./risky.mjs";

test.each([
  'ALTER TABLE "users" ADD COLUMN "role" "user_role" NOT NULL DEFAULT \'member\';',
  'ALTER TABLE "orders" ADD COLUMN "fee" DECIMAL(10,2) NOT NULL DEFAULT 0,\nADD COLUMN "note" TEXT;',
  'CREATE TYPE "sex" AS ENUM (\'female\'); ALTER TYPE "sex" ADD VALUE \'male\';',
  'CREATE TABLE "returns" ("id" UUID NOT NULL, "note" TEXT NOT NULL);',
  'ALTER TABLE "a" ADD CONSTRAINT "a_fkey" FOREIGN KEY ("b_id") REFERENCES "b"("id") ON DELETE CASCADE ON UPDATE CASCADE;',
  'ALTER TABLE "a" ADD CONSTRAINT "a_note" CHECK ("note" IS NOT NULL OR "kind" = \'x\');',
  'CREATE TRIGGER "touch" AFTER INSERT OR UPDATE OR DELETE ON "a" EXECUTE FUNCTION touch();',
])("더하기만 하는 SQL은 자동으로 반영한다: %s", (sql) => expect(isRisky(sql)).toBe(false));

test.each([
  'ALTER TABLE "users" DROP COLUMN "name";',
  'drop table "users";',
  'ALTER TABLE "users" RENAME COLUMN "name" TO "nickname";',
  'TRUNCATE "users";',
  'DELETE FROM "users";',
  'ALTER TABLE "users" ALTER COLUMN "name" SET NOT NULL;',
  'ALTER TABLE "users" ALTER COLUMN "age" SET DATA TYPE TEXT;',
  'ALTER TABLE "users" ALTER COLUMN "age" TYPE text;',
  'ALTER TABLE "users" ADD COLUMN "email" TEXT NOT NULL;',
  'ALTER TABLE "users" ADD "email" TEXT NOT NULL;',
  'ALTER TABLE "orders" ADD COLUMN "note" TEXT DEFAULT \'\',\nADD COLUMN "fee" DECIMAL(10,2) NOT NULL;',
])("값이 사라지거나 옛 서버가 멈출 수 있는 SQL은 사람에게 맡긴다: %s", (sql) => expect(isRisky(sql)).toBe(true));

const db = new Db(readEnv(process.env));
const run = (env = {}) => {
  const { status, stdout } = spawnSync("node", ["prisma/pending.mjs"], { encoding: "utf8", env: { ...process.env, ...env } });
  return { status, stdout };
};
// 다른 테스트는 이 표를 읽지 않는다.
const forget = (name: string) => db.$executeRaw`UPDATE _prisma_migrations SET rolled_back_at = now() WHERE migration_name = ${name}`;
const remember = () => db.$executeRaw`UPDATE _prisma_migrations SET rolled_back_at = NULL`;

beforeAll(async () => { await remember(); });
afterAll(async () => { await remember(); await db.$disconnect(); });

test("DB의 기록과 견줘 남은 migration을 알린다", async () => {
  expect(run()).toEqual({ status: 0, stdout: "" });
  await forget("20261226050000_add_shops");
  expect(run()).toEqual({ status: 10, stdout: "20261226050000_add_shops\n" });
  await forget("20261225020000_connect_checks_and_gender");
  expect(run()).toEqual({ status: 11, stdout: "20261225020000_connect_checks_and_gender (사람이 봐야 함)\n20261226050000_add_shops\n" });
});

test("DB에 묻지 못하면 바꿀 것이 없다고 하지 않는다", () => {
  expect(run({ DATABASE_URL: "postgresql://api@127.0.0.1:1/api" }).status).toBe(1);
  expect(run({ DATABASE_URL: "" }).status).toBe(1);
});

test("표를 바꿀 때 다른 접속이 잡고 있으면 10초만 기다린다", () => {
  const input = "DO $$ BEGIN ASSERT current_setting('lock_timeout') = '10s'; END $$;";
  const { status, stderr } = spawnSync("node_modules/.bin/prisma", ["db", "execute", "--stdin"], { input, encoding: "utf8", shell: process.platform === "win32" });
  expect(status, stderr).toBe(0);
});
