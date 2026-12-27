import type { RequestListener } from "node:http";
import { Logger } from "@nestjs/common";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { calling, startClerk } from "./app.spec-util.js";
import type { ClerkEvent } from "./contract.js";

/* 색 이름이 없는 옷(크롤링한 옷)은 담을 색과 재고를 쇼핑몰 서버의 GET /products/:id에 묻는다. */

let clerk: Awaited<ReturnType<typeof startClerk>>;
beforeAll(async () => {
  clerk = await startClerk();
  // 슬랙스를 색 이름 없이 베낀다. 2는 M과 L이 다 맞고, 3은 품절, 4는 잴 치수가 없다.
  await clerk.memory.exec(`
    create temp table copy as select s.*, n from search_products s, unnest(array['1', '2', '3', '4']) n where s.id = 'slacks';
    update copy set id = 'mall:' || n, color_names = '{}';
    update copy set sizes = jsonb_set(jsonb_set(jsonb_set(sizes, '{2,hipFlatCm}', '51'), '{3,waistFlatCm}', '41.5'), '{3,hipFlatCm}', '52') where n = '2';
    update copy set sold_out = true where n = '3';
    update copy set sizes = (select jsonb_agg(one || '{"waistFlatCm":null,"hipFlatCm":null}') from jsonb_array_elements(sizes) one) where n = '4';
    alter table copy drop column n;
    insert into search_products select * from copy;
  `);
}, 30_000);
afterAll(() => clerk.stop());
beforeEach(() => { clerk.state.script = []; clerk.products.asked = []; });
afterEach(() => { vi.restoreAllMocks(); });

const json = (body: unknown, status = 200): RequestListener => (_, response) => { response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body)); };
type Row = [size: string, colorName: string, left: number | null];
const shopSells = (names: string[], rows: Row[]) => {
  clerk.products.answer = json({ product: { colors: names.map((name) => ({ name, hex: "#000000" })) }, stock: rows.map(([size, colorName, left]) => ({ size, colorName, left })) });
};

async function ask(id: string, text = "이거 저한테 맞아요?", { who, page = {} }: { who?: string; page?: object } = {}) {
  clerk.state.script = [calling(["measure_size", {}])];
  return clerk.talk(text, { who, page: { path: `/products/${encodeURIComponent(id)}`, productId: id, ...page } });
}
const offersIn = (events: ClerkEvent[]) => events.flatMap((event) => (event.type === "offer" ? event.offers : []));
const labelsIn = (events: ClerkEvent[]) => offersIn(events).map(({ label }) => label);
const saidIn = (events: ClerkEvent[]) => events.flatMap((event) => (event.type === "say" ? [event.text] : []));
const sentence = "M이 맞아요. 허리가 딱 맞고, L은 6cm 남아요. 길이는 4cm 줄이면 돼요. 다리 길이는 짐작한 치수라 조금 다를 수 있어요.";
const similar = ["비슷한 옷 보여 줘"];

test("색 이름이 없는 옷은 쇼핑몰 서버에 색을 물어 담기와 입어 보기를 준다. 재고를 모르면 품절이 아니고, 쿠키는 보내지 않는다", async () => {
  shopSells(["블랙"], [["M", "블랙", null]]);
  const events = await ask("mall:1");
  const item = { productId: "mall:1", size: "M", colorName: "블랙" };
  expect(offersIn(events)).toEqual([
    { kind: "addToCart", label: "블랙 M 담기", item: { ...item, hemCutCm: 0 } },
    { kind: "wear", label: "블랙 M 입어 보기", item: { ...item, hemCutCm: 4 } },
  ]);
  expect(saidIn(events)).toEqual([sentence]);
  expect(events.at(-1)).toEqual({ type: "done" });
  expect(clerk.products.asked.map(({ url }) => url)).toEqual(["/products/mall%3A1"]);
  expect(clerk.products.asked[0]!.headers.cookie).toBeUndefined();
});

test("품절(0)이거나 쇼핑몰이 팔지 않는 사이즈와 색은 주지 않는다. 품절인 색은 단추 자리를 차지하지 않는다", async () => {
  shopSells(["블랙", "화이트", "네이비", "그레이", "베이지"], [["M", "블랙", 0], ["L", "화이트", 5], ["M", "네이비", 1], ["M", "그레이", null], ["M", "베이지", 2]]);
  expect(labelsIn(await ask("mall:1"))).toEqual(["네이비 M 담기", "그레이 M 담기", "베이지 M 담기", "네이비 M 입어 보기"]);
});

test("모든 색이 품절이면 지금처럼 다른 옷을 권한다", async () => {
  shopSells(["블랙", "화이트"], [["M", "블랙", 0], ["L", "화이트", 3]]);
  const events = await ask("mall:1");
  expect(labelsIn(events)).toEqual(similar);
  expect(saidIn(events)).toEqual([sentence]);
});

test("두 사이즈를 권할 때 한 사이즈에서 품절인 색은 다른 사이즈에만 준다", async () => {
  shopSells(["블랙", "화이트", "네이비"], [["M", "블랙", 1], ["M", "화이트", 0], ["M", "네이비", 1], ["L", "블랙", 0], ["L", "화이트", 1], ["L", "네이비", 1]]);
  expect(labelsIn(await ask("mall:2"))).toEqual(["블랙 M 담기", "네이비 M 담기", "화이트 L 담기", "네이비 L 담기", "블랙 M 입어 보기", "화이트 L 입어 보기"]);
  // 고른 색이 없는 사이즈는 입어 보기도 없다.
  expect(labelsIn(await ask("mall:2", "블랙으로 담아 줘"))).toEqual(["블랙 M 담기", "블랙 M 입어 보기"]);
});

test("싫다고 한 색, 말한 색, 화면에서 고른 색을 쇼핑몰의 색 이름에도 따른다", async () => {
  shopSells(["블랙", "화이트"], [["M", "블랙", 3], ["M", "화이트", 3]]);
  const white = ["화이트 M 담기", "화이트 M 입어 보기"];
  expect(labelsIn(await ask("mall:1", "블랙 말고 담아 줘"))).toEqual(white);
  expect(labelsIn(await ask("mall:1", "화이트로 담아 줘"))).toEqual(white);
  expect(labelsIn(await ask("mall:1", "저한테 맞아요?", { page: { colorName: "화이트" } }))).toEqual(white);
});

test("쇼핑몰 서버가 답하지 않거나 이상하게 답하면 사이즈는 그대로 말하고 지금의 단추를 주며, 손님의 말 없이 한 줄만 남긴다", async () => {
  const logged = vi.spyOn(Logger.prototype, "error").mockImplementation(() => {});
  const product = { colors: [{ name: "블랙" }] };
  const row = { size: "M", colorName: "블랙", left: 1 };
  const good = { product, stock: [row] };
  const broken: RequestListener[] = [
    () => {},
    json(good, 404), json(good, 500),
    (request, response) => { if (request.url === "/products/moved") json(good)(request, response); else response.writeHead(302, { location: "/products/moved" }).end(); },
    (_, response) => { response.end("{not json"); },
    ...[
      [], { product }, { product: null, stock: [row] }, { product: { colors: "블랙" }, stock: [row] },
      { product: { colors: [{ name: "" }] }, stock: [row] }, { product: { colors: [{ name: 3 }] }, stock: [row] },
      { product, stock: {} }, { product, stock: [null] },
      ...[{ left: -1 }, { left: 1.5 }, { left: "1" }, { left: undefined }, { size: "" }, { colorName: 1 }].map((wrong) => ({ product, stock: [{ ...row, ...wrong }] })),
    ].map((body) => json(body)),
  ];
  for (const [at, answer] of broken.entries()) {
    logged.mockClear();
    clerk.products.answer = answer;
    const events = await ask("mall:1", "비밀번호 담아 줘");
    expect(saidIn(events), `${at}`).toEqual([sentence]);
    expect(labelsIn(events), `${at}`).toEqual(similar);
    expect(events.at(-1), `${at}`).toEqual({ type: "done" });
    expect(logged, `${at}`).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(logged.mock.calls), `${at}`).not.toContain("비밀번호");
  }
  // 넘겨주는 곳은 따라가지 않는다.
  expect(clerk.products.asked.map(({ url }) => url)).not.toContain("/products/moved");
});

test("기다리는 사이에 손님의 연결이 끊기면 거기서 멈추고 쇼핑몰 오류로 남기지 않는다", async () => {
  const logged = vi.spyOn(Logger.prototype, "error").mockImplementation(() => {});
  const gone = new AbortController();
  const closed = new Promise<void>((done) => {
    clerk.products.answer = (_, response) => { response.on("close", done); gone.abort(); };
  });
  clerk.state.script = [calling(["measure_size", {}])];
  const body = { conversationId: crypto.randomUUID(), text: "이거 저한테 맞아요?", imageUrls: [], page: { path: "/", productId: "mall:1", visibleProductIds: [] } };
  await clerk.send(body, { signal: gone.signal }).then((response) => response.text()).catch(() => {});
  await closed;
  expect(logged).not.toHaveBeenCalled();
});

test("색 이름이 있는 옷, 품절인 옷, 잴 치수가 없는 옷, 로그인하지 않았거나 치수가 없는 손님은 상품을 묻지 않는다", async () => {
  shopSells(["블랙"], [["M", "블랙", 1]]);
  expect(labelsIn(await ask("slacks"))).toContain("차콜 M 담기");
  expect(labelsIn(await ask("mall:3"))).toEqual(similar);
  await ask("mall:4");
  expect(labelsIn(await ask("mall:1", "맞아요?", { who: "guest" }))).toEqual(["로그인"]);
  expect(labelsIn(await ask("mall:1", "맞아요?", { who: "noBody" }))).toEqual(["체형 입력"]);
  expect(clerk.products.asked).toEqual([]);
});
