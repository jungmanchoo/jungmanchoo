import { afterAll, beforeAll, expect, test } from "vitest";
import { writeCursor } from "../page.js";
import { join, startApp, type TestApp } from "../testing.js";

let app: TestApp;
beforeAll(async () => {
  app = await startApp();
});
afterAll(() => app?.close());

test("찜하고 빼는 것은 여러 번 보내도 결과가 같다", async () => {
  const [shirt] = await app.shop("찜가게", [{}]);
  const { cookie } = await join(app);
  const list = async () => (await app.ask("GET", "/me/wishes", { cookie })).body;
  // 단추를 빠르게 두 번 눌러 동시에 와도 한 번만 찜한다.
  const added = await Promise.all([1, 2, 3].map(() => app.ask("PUT", `/me/wishes/${shirt.id}`, { cookie })));
  expect(added.map(({ status }) => status)).toEqual([204, 204, 204]);
  expect(await list()).toMatchObject({ items: [{ id: shirt.id, brand: "찜가게" }], nextCursor: null, total: 1 });
  for (let i = 0; i < 2; i++) expect((await app.ask("DELETE", `/me/wishes/${shirt.id}`, { cookie })).status).toBe(204);
  expect(await list()).toEqual({ items: [], nextCursor: null, total: 0 });
});

test("나중에 찜한 옷부터 나오고, 넘기는 사이에 찜을 빼도 빠지는 옷이 없다", async () => {
  const made = await app.shop("찜쪽가게", Array.from({ length: 5 }, () => ({})));
  const { id: userId, cookie } = await join(app);
  // 뒤의 두 벌은 찜한 시각이 같다.
  await app.db.wish.createMany({ data: made.map(({ id }, index) => ({ userId, productId: id, createdAt: new Date(Date.UTC(2026, 11, Math.max(2, 5 - index))) })) });
  const first = (await app.ask("GET", "/me/wishes?limit=2", { cookie })).body;
  await app.ask("DELETE", `/me/wishes/${made[1].id}`, { cookie });
  const second = (await app.ask("GET", `/me/wishes?limit=2&cursor=${first.nextCursor}`, { cookie })).body;
  const third = (await app.ask("GET", `/me/wishes?limit=2&cursor=${second.nextCursor}`, { cookie })).body;
  expect([first, second, third].flatMap(({ items }) => items.map(({ id }: { id: string }) => id))).toEqual([made[0], made[1], made[2], made[4], made[3]].map(({ id }) => id));
  expect([first.total, second.total, third.nextCursor]).toEqual([5, 4, null]);
  const yearZero = writeCursor(["0000-01-01T00:00:00Z", made[0].id]);
  for (const cursor of ["abc", yearZero]) expect((await app.ask("GET", `/me/wishes?cursor=${cursor}`, { cookie })).status).toBe(400);
});

test("없는 옷과 팔지 않는 옷은 찜할 수 없고, 찜한 뒤 그만 팔면 목록에서 빠진다", async () => {
  const [review, shirt] = await app.shop("찜준비가게", [{ status: "review", listedAt: null }, {}]);
  const { cookie } = await join(app);
  for (const id of [review.id, "00000000-0000-7000-8000-00000000ffff", "없는번호"]) {
    expect(await app.ask("PUT", `/me/wishes/${encodeURIComponent(id)}`, { cookie })).toMatchObject({ status: 404, body: { code: "PRODUCT_NOT_FOUND" } });
  }
  await app.ask("PUT", `/me/wishes/${shirt.id}`, { cookie });
  await app.db.product.update({ where: { id: shirt.id }, data: { status: "fix" } });
  expect((await app.ask("GET", "/me/wishes", { cookie })).body).toEqual({ items: [], nextCursor: null, total: 0 });
});

test("로그인하지 않으면 401이고, 남의 찜은 보이지 않는다", async () => {
  const [shirt] = await app.shop("찜남의가게", [{}]);
  const [mine, other] = [await join(app), await join(app)];
  await app.ask("PUT", `/me/wishes/${shirt.id}`, { cookie: mine.cookie });
  await app.ask("DELETE", `/me/wishes/${shirt.id}`, { cookie: other.cookie });
  expect((await app.ask("GET", "/me/wishes", { cookie: other.cookie })).body.total).toBe(0);
  expect((await app.ask("GET", "/me/wishes", { cookie: mine.cookie })).body.total).toBe(1);
  for (const [method, path] of [["GET", ""], ["PUT", `/${shirt.id}`], ["DELETE", `/${shirt.id}`]]) {
    expect(await app.ask(method, `/me/wishes${path}`)).toMatchObject({ status: 401, body: { code: "UNAUTHENTICATED" } });
  }
});
