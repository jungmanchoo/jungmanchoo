import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { startApp, type TestApp } from "../testing.js";

let app: TestApp;
beforeAll(async () => {
  app = await startApp();
  await app.shop("검색어 시험", [{ name: "누빔 점퍼 XQ" }, { name: "골지 가디건" }, { name: "싱글 롱 코트", note: "가죽 끈을 다시 발목까지 내렸어요." }, { name: "아직 확인 중인 망토", status: "review" }]);
});
afterAll(() => app.close());
beforeEach(() => app.db.searchCount.deleteMany());

const search = async (q: unknown, times = 1) => {
  for (let count = 0; count < times; count++) expect((await app.ask("POST", "/searches", { body: { q } })).status).toBe(204);
};
const popular = async () => (await app.ask("GET", "/searches/popular")).body;

test("많이 찾은 말부터 나오고, 한 번만 찾은 말은 나오지 않는다", async () => {
  await search("가디건", 2);
  await search("누빔 점퍼", 3);
  await search("골지");
  expect(await popular()).toEqual({ items: ["누빔 점퍼", "가디건"], nextCursor: null, total: 2 });
});

test("대소문자와 띄어쓰기만 다르면 같은 말로 센다", async () => {
  await search("점퍼 XQ");
  await search("  점퍼   xq ");
  expect((await popular()).items).toEqual(["점퍼 xq"]);
});

test("찾은 옷이 없는 말과 한 글자는 DB에도 적지 않는다", async () => {
  for (const q of ["010-1234-5678", "가디건 010-1234-5678", "망토", "점", " ", ""]) await search(q, 2);
  expect(await app.db.searchCount.count()).toBe(0);
});

test("한 글자 조각이 있는 말은 옷에 그대로 적혀 있을 때만 센다", async () => {
  // "시 발"은 "다시 발목"의 가운데에도 있다.
  for (const q of ["시 발", "가 디 건", "코트 롱", "롱 코트"]) await search(q, 2);
  expect((await popular()).items).toEqual(["롱 코트"]);
});

test("7일이 지난 검색은 세지 않는다", async () => {
  const hoursAgo = (hours: number) => new Date(Date.now() - hours * 60 * 60 * 1000);
  await app.db.searchCount.createMany({ data: [{ hour: hoursAgo(7 * 24 + 1), word: "가디건", count: 9 }, { hour: hoursAgo(7 * 24 - 1), word: "점퍼", count: 2 }] });
  expect((await popular()).items).toEqual(["점퍼"]);
});

test("한꺼번에 찾아도 빠짐없이 센다", async () => {
  await Promise.all(Array.from({ length: 20 }, () => search("가디건")));
  const counts = await app.db.searchCount.findMany();
  expect(counts.reduce((sum, { count }) => sum + count, 0)).toBe(20);
});

test("검색할 수 없는 말은 400", async () => {
  for (const q of [undefined, 1, "가".repeat(101), Array(11).fill("가").join(" ")]) expect((await app.ask("POST", "/searches", { body: { q } })).status).toBe(400);
});
