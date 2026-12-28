import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { startApp, type TestApp } from "../testing.js";

let app: TestApp;
beforeAll(async () => {
  app = await startApp();
});
afterAll(() => app.close());
beforeEach(() => app.db.lagRecord.deleteMany());

const send = (body: object) => app.ask("POST", "/lag", { body: { run: "1-a", mode: "avatar", version: "v1", top: "", pants: "바지_M", rows: [{ motion: "걷기", late_ms: 40, fps: 60 }], ...body } });
const summary = async () => (await app.ask("GET", "/lag")).body;

test("잰 것이 없으면 빈 값을 준다", async () => {
  expect(await summary()).toEqual({ avg: [], last: { avatar: [], webcam: [], compare: [] } });
});

test("버전과 동작마다 평균을 내고, 재지 못한 값은 null로 둔다", async () => {
  expect((await send({ run: "1-a" })).status).toBe(204);
  await send({ run: "2-a", rows: [{ motion: "걷기", late_ms: 60, fps: null }] });
  await send({ run: "3-a", version: "v2", rows: [{ motion: "걷기", late_ms: 20 }] });
  const { avg } = await summary();
  expect(avg).toMatchObject([
    { mode: "avatar", version: "v1", motion: "걷기", n: 2, late_ms: 50, fps: 60, e2e_ms: null },
    { mode: "avatar", version: "v2", motion: "걷기", n: 1, late_ms: 20, fps: null },
  ]);
});

test("방식마다 마지막에 잰 것을 동작 순서대로 준다", async () => {
  await send({ run: "1-a" });
  await send({ run: "2-a", rows: [{ motion: "앉기", late_ms: 30 }, { motion: "걷기", late_ms: 35 }] });
  await send({ run: "3-w", mode: "webcam", rows: [{ motion: "입기 (자동)", e2e_ms: 110 }] });
  const { last } = await summary();
  expect(last.avatar.map(({ motion }: { motion: string }) => motion)).toEqual(["앉기", "걷기"]);
  expect(last.webcam).toMatchObject([{ version: "v1", motion: "입기 (자동)", e2e_ms: 110, fps: null }]);
});

test("비교 화면의 기록은 아바타의 마지막 기록과 섞이지 않는다", async () => {
  await send({ run: "1-a" });
  await send({ run: "2-c", mode: "compare", version: "비교", rows: [{ motion: "상의·하의 바꾸기", late_ms: -5 }] });
  const { last } = await summary();
  expect(last.avatar).toMatchObject([{ version: "v1", motion: "걷기" }]);
  expect(last.compare).toMatchObject([{ version: "비교", late_ms: -5 }]);
});

test("같은 기록을 다시 보내도 한 번만 남는다", async () => {
  await send({});
  expect((await send({})).status).toBe(204);
  expect(await app.db.lagRecord.count()).toBe(1);
});

test("입지 않은 옷은 null로 적고, 모르는 칸은 버린다", async () => {
  await send({ email: "a@example.com", rows: [{ motion: "걷기", late_ms: 40, face: "x" }] });
  const [row] = await app.db.lagRecord.findMany();
  expect(row).toMatchObject({ top: null, pants: "바지_M" });
  expect(Object.keys(row.numbers as object)).not.toContain("face");
});

test("모양이 다르면 400이고 적지 않는다", async () => {
  for (const body of [{ mode: "video" }, { rows: [] }, { rows: Array(31).fill({ motion: "걷기" }) }, { run: "" }, { run: "가".repeat(41) }, { rows: [{ motion: "걷기", late_ms: "40" }] }, { rows: [{ motion: "걷기", late_ms: 1e308 }] }, { rows: [{ motion: "걷기", late_ms: -1e308 }] }]) expect((await send(body)).status).toBe(400);
  expect(await app.db.lagRecord.count()).toBe(0);
});
