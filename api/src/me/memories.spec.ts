import { afterAll, beforeAll, expect, test } from "vitest";
import { join, startApp, type TestApp } from "../testing.js";
import { MAX_MEMORIES } from "./memories.controller.js";

let app: TestApp;
beforeAll(async () => {
  app = await startApp();
});
afterAll(() => app?.close());

const noSkirt = { text: "스커트는 안 입어요", likes: false, conditions: { kinds: ["skirt"] } };
const save = (cookie: string, body: unknown) => app.ask("POST", "/me/memories", { cookie, body });
const textsOf = async (cookie: string) => (await app.ask("GET", "/me/memories", { cookie })).body.items.map(({ text }: { text: string }) => text);

test("저장한 취향이 받은 그대로 나오고, 지우면 없어진다", async () => {
  const { cookie } = await join(app);
  const cheap = { text: "5만 원 아래 검은 니트만 사요", likes: true, conditions: { types: ["니트"], colors: ["black"], maxPrice: 50000 } };
  const saved = await save(cookie, noSkirt);
  expect(saved).toMatchObject({ status: 201, body: { ...noSkirt, id: expect.any(String), createdAt: expect.stringMatching(/Z$/) } });
  await save(cookie, cheap);
  const { body } = await app.ask("GET", "/me/memories", { cookie });
  expect(body).toMatchObject({ items: [cheap, noSkirt], nextCursor: null, total: 2 });
  expect(body.items[0].conditions).toEqual(cheap.conditions);
  for (let i = 0; i < 2; i++) expect((await app.ask("DELETE", `/me/memories/${saved.body.id}`, { cookie })).status).toBe(204);
  expect(await textsOf(cookie)).toEqual([cheap.text]);
});

test("같은 말을 다시 저장하면 늘어나지 않고 가장 나중에 한 말이 된다", async () => {
  const { cookie } = await join(app);
  const likesSkirt = { ...noSkirt, text: "스커트 좋아해요", likes: true };
  const first = await save(cookie, noSkirt);
  await save(cookie, likesSkirt);
  expect(await textsOf(cookie)).toEqual([likesSkirt.text, noSkirt.text]);
  const again = await save(cookie, { ...noSkirt, text: ` ${noSkirt.text} ` });
  expect(again).toMatchObject({ status: 201, body: { id: first.body.id } });
  expect(await textsOf(cookie)).toEqual([noSkirt.text, likesSkirt.text]);
});

test("로그인하지 않으면 401이고, 남의 취향은 보거나 지울 수 없다", async () => {
  const [mine, other] = [await join(app), await join(app)];
  const { body } = await save(mine.cookie, noSkirt);
  expect(await textsOf(other.cookie)).toEqual([]);
  await app.ask("DELETE", `/me/memories/${body.id}`, { cookie: other.cookie });
  expect(await textsOf(mine.cookie)).toEqual([noSkirt.text]);
  for (const [method, path] of [["GET", ""], ["POST", ""], ["DELETE", `/${body.id}`]]) {
    expect(await app.ask(method, `/me/memories${path}`, { body: method === "POST" ? noSkirt : undefined })).toMatchObject({ status: 401, body: { code: "UNAUTHENTICATED" } });
  }
});

test("동시에 눌러도 정해진 수까지만 저장하고, 가득 차도 있던 말은 다시 저장한다", async () => {
  const { id: userId, cookie } = await join(app);
  await app.db.memory.createMany({ data: Array.from({ length: MAX_MEMORIES - 1 }, (_, index) => ({ userId, text: `취향 ${index}`, likes: true })) });
  const answers = await Promise.all([1, 2, 3].map((number) => save(cookie, { ...noSkirt, text: `새 취향 ${number}` })));
  expect(answers.map(({ status }) => status).sort()).toEqual([201, 409, 409]);
  expect(answers.find(({ status }) => status === 409)!.body.code).toBe("TOO_MANY_MEMORIES");
  expect((await save(cookie, { ...noSkirt, text: "취향 0" })).status).toBe(201);
  expect(await app.db.memory.count({ where: { userId } })).toBe(MAX_MEMORIES);
});

test("모양이 다른 값은 저장하지 않는다", async () => {
  const { cookie } = await join(app);
  const wrong = [
    { ...noSkirt, text: "  " }, { ...noSkirt, text: "가".repeat(101) }, { ...noSkirt, text: "치마\u0000" }, { ...noSkirt, likes: "false" }, { text: "치마", likes: false },
    ...[{ kinds: ["치마"] }, { colors: ["검정"] }, { types: ["니트\u0000"] }, { types: ["가".repeat(21)] }, { types: Array(21).fill("니트") }, { maxPrice: 0 }].map((conditions) => ({ ...noSkirt, conditions })),
  ];
  for (const body of wrong) expect((await save(cookie, body)).status, JSON.stringify(body)).toBe(400);
  expect(await textsOf(cookie)).toEqual([]);
});
