import { setTimeout as sleep } from "node:timers/promises";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { writeCursor } from "../page.js";
import { join, startApp, type TestApp } from "../testing.js";

let app: TestApp;
beforeAll(async () => { app = await startApp(); });
afterAll(() => app?.close());

type Change = { productId: string; product: { id: string; price: number } | null; stock: unknown[]; changedAt: string };

/** 모든 쪽을 모은다. 다른 테스트 파일이 같은 DB를 쓰므로 내 옷만 남긴다. */
async function changes(mine: { id: string }[], since?: string, limit = 50) {
  const ids = new Set(mine.map(({ id }) => id));
  const found: Change[] = [];
  let cursor: string | null = null;
  do {
    const params = new URLSearchParams({ limit: String(limit), ...(since && { since }), ...(cursor && { cursor }) });
    const { status, body } = await app.ask("GET", `/products/changes?${params}`);
    expect(status).toBe(200);
    found.push(...body.items.filter(({ productId }: Change) => ids.has(productId)));
    cursor = body.nextCursor;
  } while (cursor);
  return found;
}
const idsOf = (rows: Change[]) => rows.map(({ productId }) => productId);
/** 지금 DB의 시각. 앞뒤에 고친 옷과 같은 밀리초가 되지 않게 띄운다. */
async function now() {
  await sleep(5);
  const [{ time }] = await app.db.$queryRaw<[{ time: Date }]>`SELECT clock_timestamp() AS time`;
  await sleep(5);
  return time.toISOString();
}
const updatedAt = async (id: string) => (await app.db.product.findUniqueOrThrow({ where: { id } })).updatedAt;

test("since가 없으면 지금 파는 옷을 모두 준다", async () => {
  const [selling, sold, review, fix] = await app.shop("변경 첫 가게", [{}, {}, { status: "review" }, { status: "fix", requestNote: "고쳐 주세요." }]);
  const [closed] = await app.shop("변경 닫힌 가게", [{}]);
  await app.db.brand.update({ where: { id: closed.brandId }, data: { status: "review" } });
  await app.stock(selling.id, 3);
  await app.stock(sold.id, 0);
  await app.stock(sold.id, null, "흰색");

  const found = await changes([selling, sold, review, fix, closed], undefined, 1 + 1);
  expect(idsOf(found).sort()).toEqual([selling.id, sold.id].sort());
  const of = (id: string) => found.find(({ productId }) => productId === id)!;
  expect(of(selling.id)).toMatchObject({ product: { id: selling.id }, stock: [{ size: "M", colorName: "검정", left: 3 }], changedAt: (await updatedAt(selling.id)).toISOString() });
  // 두 색의 sortOrder가 같아 순서는 정해지지 않는다. 품절(0)과 모름(null)이 그대로인지 본다.
  expect(of(sold.id).stock).toHaveLength(2);
  expect(of(sold.id).stock).toEqual(expect.arrayContaining([{ size: "M", colorName: "검정", left: 0 }, { size: "M", colorName: "흰색", left: null }]));
  expect((await app.ask("GET", "/products/changes?limit=1")).body.total).toBeGreaterThanOrEqual(2);
});

test("since 뒤에 바뀐 옷을 먼저 바뀐 것부터 준다. 그만 파는 옷은 product가 null이고, 판 적 없는 옷은 없다", async () => {
  const [measured, stocked, priced, stopped, untouched, never] = await app.shop("변경 둘째 가게", [{}, {}, {}, {}, {}, { status: "review", listedAt: null }]);
  const variant = await app.stock(stocked.id, 5);
  await app.stock(stopped.id, 5);
  const size = await app.db.productSize.create({ data: { productId: measured.id, label: "M" } });
  const since = await now();

  const edits = [
    () => app.db.product.update({ where: { id: priced.id }, data: { salePrice: 9000 } }),
    () => app.db.productVariant.update({ where: { id: variant.id }, data: { stock: 4 } }),
    () => app.db.garmentMeasurement.create({ data: { sizeId: size.id, part: "chest_flat", cm: 50 } }),
    () => app.db.product.update({ where: { id: stopped.id }, data: { status: "review" } }),
    () => app.db.product.update({ where: { id: never.id }, data: { price: 20000, salePrice: 20000 } }),
  ];
  for (const edit of edits) {
    await edit();
    await sleep(5);
  }

  const found = await changes([measured, stocked, priced, stopped, untouched, never], since);
  expect(idsOf(found)).toEqual([priced.id, stocked.id, measured.id, stopped.id]);
  expect(found[0].product).toMatchObject({ price: 10000, salePrice: 9000 });
  expect(found[1].stock).toEqual([{ size: "M", colorName: "검정", left: 4 }]);
  expect(found[2].product).toMatchObject({ sizes: [{ size: "M", chestFlatCm: 50 }] });
  expect(found[3]).toMatchObject({ product: null, stock: [] });
});

test("바뀐 시각이 같은 옷도 쪽을 넘기며 한 번씩 나온다", async () => {
  const mine = await app.shop("변경 셋째 가게", [{}, {}, {}]);
  const ids = mine.map(({ id }) => id);
  const at = new Date("9000-01-01T00:00:00.000Z");
  // DB가 updated_at을 덮어쓰므로, 이 트랜잭션에서만 트리거를 끈다. 테스트 DB의 계정은 superuser다.
  await app.db.$transaction([
    app.db.$executeRaw`SET LOCAL session_replication_role = replica`,
    app.db.product.updateMany({ where: { id: { in: ids } }, data: { updatedAt: at } }),
  ]);
  expect(idsOf(await changes(mine, at.toISOString(), 1))).toEqual([...ids].sort());
  // 이때부터 바뀐 옷은 이 세 벌뿐이라 쪽의 크기와 total을 그대로 견줄 수 있다.
  const { body } = await app.ask("GET", `/products/changes?since=${at.toISOString()}&limit=2`);
  expect([body.items.length, body.total]).toEqual([2, 3]);
});

test("가게의 승인을 되돌리면 그 가게의 옷이 null로, 다시 승인하면 상품으로 나온다", async () => {
  const [seller, operator] = [await join(app), await join(app)];
  await app.db.user.update({ where: { id: operator.id }, data: { role: "operator" } });
  const { body: shop } = await app.ask("POST", "/seller/shop", { cookie: seller.cookie, body: { name: "변경 넷째 가게" } });
  const decide = async (status: string) => {
    const body = { status, name: shop.name, requestNote: "확인해 주세요." };
    expect((await app.ask("PATCH", `/ops/shops/${shop.id}`, { cookie: operator.cookie, body })).status).toBe(200);
  };
  await decide("approved");
  const make = (status: "selling" | "review") => app.db.product.create({ data: { brandId: shop.id, name: "옷", kind: "top", price: 10000, salePrice: 10000, status, listedAt: status === "selling" ? new Date() : null } });
  const [selling, review] = [await make("selling"), await make("review")];
  const reviewAt = await updatedAt(review.id);

  let since = await now();
  await decide("needsInfo");
  expect(await changes([selling, review], since)).toMatchObject([{ productId: selling.id, product: null, stock: [] }]);
  since = await now();
  await decide("approved");
  expect(await changes([selling, review], since)).toMatchObject([{ productId: selling.id, product: { id: selling.id } }]);
  expect(await updatedAt(review.id)).toEqual(reviewAt);
});

test("가게의 승인을 바꾸는 일과 주문이 겹쳐도 서로 기다리다 멈추지 않는다", async () => {
  const [seller, operator] = [await join(app), await join(app)];
  await app.db.user.update({ where: { id: operator.id }, data: { role: "operator" } });
  const [first, second] = await app.shop("변경 다섯째 가게", [{}, {}]);
  await app.db.brand.update({ where: { id: first.brandId }, data: { ownerId: seller.id } });
  // 고친 줄은 표의 뒤로 간다. 번호 순서로 잡지 않으면 둘째 옷부터 잡게 된다.
  await app.db.product.update({ where: { id: first.id }, data: { note: "뒤로" } });
  let decided!: ReturnType<TestApp["ask"]>;
  await app.db.$transaction(async (tx) => {
    // 주문처럼 번호 순서로 두 벌을 잡는다. 그 사이에 승인을 바꾸는 쪽이 첫 옷을 기다리게 한다.
    await tx.product.update({ where: { id: first.id }, data: { note: "주문" } });
    decided = app.ask("PATCH", `/ops/shops/${first.brandId}`, { cookie: operator.cookie, body: { status: "needsInfo", name: "변경 다섯째 가게", requestNote: "확인해 주세요." } });
    await vi.waitFor(async () => {
      const [{ waiting }] = await app.db.$queryRaw<[{ waiting: number }]>`SELECT count(*)::int AS waiting FROM pg_stat_activity WHERE wait_event_type = 'Lock' AND query ILIKE '%products%' AND datname = current_database()`;
      expect(waiting).toBeGreaterThan(0);
    }, 4000);
    await tx.product.update({ where: { id: second.id }, data: { note: "주문" } });
  });
  expect((await decided).status).toBe(200);
});

test("틀린 since, cursor, limit은 400이다", async () => {
  const id = crypto.randomUUID();
  const wrong = [
    "since=abc", "since=2026-12-28", "since=2026-13-01T00:00:00Z", "since=0000-01-01T00:00:00Z",
    "cursor=abc", `cursor=${writeCursor(["0000-01-01T00:00:00.000Z", id])}`, `cursor=${writeCursor(["2026-12-28T00:00:00.000Z", "abc"])}`,
    "limit=0", "limit=51",
  ];
  for (const query of wrong) {
    const { status, body } = await app.ask("GET", `/products/changes?${query}`);
    expect({ query, status, body }).toMatchObject({ query, status: 400, body: { code: "BAD_REQUEST", message: expect.any(String), details: expect.any(Array) } });
  }
  // PostgreSQL이 담을 수 있는 가장 이른 해는 그대로 받는다.
  expect((await app.ask("GET", "/products/changes?since=0001-01-01T00:00:00Z&limit=1")).status).toBe(200);
});
