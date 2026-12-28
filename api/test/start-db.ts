import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { PostgreSqlContainer } from "@testcontainers/postgresql";

/**
 * 테스트마다 쓰고 버리는 DB를 Docker로 켠다. 내 컴퓨터의 연습 DB나 공유 DB는 건드리지 않는다.
 * GitHub의 Windows와 맥에서는 Docker로 켤 수 없어서, CI가 켜 둔 빈 DB(TEST_DATABASE_URL)를 쓴다.
 */
export default async function startDb() {
  const given = process.env.TEST_DATABASE_URL;
  if (given && !(process.env.CI && ["localhost", "127.0.0.1"].includes(new URL(given).hostname))) throw new Error("TEST_DATABASE_URL은 CI가 같은 컴퓨터에 켠 DB에만 쓸 수 있습니다.");
  const image = readFileSync("compose.yml", "utf8").match(/image: (\S+)/)![1];
  const db = given ? null : await new PostgreSqlContainer(image).start();
  process.env.DATABASE_URL = given || db!.getConnectionUri();
  execFileSync("pnpm", ["db:deploy"], { stdio: "pipe", shell: process.platform === "win32" });
  return () => db?.stop();
}
