import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { PostgreSqlContainer } from "@testcontainers/postgresql";

/** 테스트마다 쓰고 버리는 DB를 Docker로 켠다. 내 컴퓨터의 연습 DB나 공유 DB는 건드리지 않는다. */
export default async function startDb() {
  const image = readFileSync("compose.yml", "utf8").match(/image: (\S+)/)![1];
  const db = await new PostgreSqlContainer(image).start();
  process.env.DATABASE_URL = db.getConnectionUri();
  execFileSync("pnpm", ["db:deploy"], { stdio: "pipe", shell: process.platform === "win32" });
  return () => db.stop();
}
