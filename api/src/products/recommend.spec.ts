import { afterAll, beforeAll, expect, test } from "vitest";
import { join, startApp, type TestApp } from "../testing.js";
import { type Action, type Clothes, pickAlike } from "./recommend.js";

const now = Date.UTC(2026, 11, 26);
const garment = (id: string, tags: string[], rest: Partial<Clothes> = {}): Clothes => ({ id, tags, kind: "top", brandId: id, gender: null, canBuy: true, ...rest });
const did = (productId: string, action: Action["action"], daysAgo = 0, undone = false): Action => ({ productId, action, createdAt: new Date(now - daysAgo * 24 * 60 * 60 * 1000), undone });
const pick = (clothes: Clothes[], actions: Action[], rest: Partial<Parameters<typeof pickAlike>[0]> = {}) => pickAlike({ clothes, actions, sex: null, skip: actions.map(({ productId }) => productId), count: 10, now, ...rest }).join();

const pair = [garment("니트", ["니트"]), garment("청바지", ["청"]), garment("새 니트", ["니트"]), garment("새 청바지", ["청"])];

test("입어 본 옷이 그냥 본 옷보다, 요즘 본 옷이 오래전에 본 옷보다 크게 센다", () => {
  expect(pick(pair, [did("니트", "view"), did("청바지", "try")])).toBe("새 청바지,새 니트");
  expect(pick(pair, [did("니트", "view", 90), did("청바지", "view")])).toBe("새 청바지,새 니트");
  // 여러 번 새로고침해도 한 번 입어 본 것을 넘지 못한다.
  expect(pick(pair, [...Array.from({ length: 9 }, () => did("니트", "view")), did("청바지", "try")])).toBe("새 청바지,새 니트");
});

test("취소하거나 반품한 옷은 취향으로 세지 않고, 닮은 데가 없는 옷은 권하지 않는다", () => {
  expect(pick(pair, [did("니트", "buy", 0, true), did("청바지", "view")])).toBe("새 청바지");
  expect(pick(pair, [did("니트", "buy", 0, true)])).toBe("");
  expect(pick(pair, [])).toBe("");
});

test("뺄 옷, 살 수 없는 옷, 다른 성별의 옷은 권하지 않는다", () => {
  const knits = [garment("본 옷", ["니트"]), garment("담은 옷", ["니트"]), garment("품절", ["니트"], { canBuy: false }), garment("남성", ["니트"], { gender: "male" }), garment("여성", ["니트"], { gender: "female" })];
  const actions = [did("본 옷", "view"), did("담은 옷", "cart")];
  expect(pick(knits, actions, { sex: "female" })).toBe("여성");
  // 체형을 적지 않았고 남녀 공용만 봤으면 성별을 짐작하지 않는다.
  expect(pick(knits, actions)).toBe("여성,남성");
  // 직접 찾아본 성별의 옷은 권한다.
  expect(pick([...knits, garment("남성 2", ["니트"], { gender: "male" })], [...actions, did("남성", "view")], { sex: "female" })).toBe("여성,남성 2");
});

test("같은 종류만 이어지지 않는다", () => {
  const clothes = [garment("본 옷", ["니트", "검정"]), ...["가", "나", "다", "라", "마", "바", "사"].map((id) => garment(id, ["니트", "검정"])), garment("바지", ["검정"], { kind: "pants" })];
  expect(pick(clothes, [did("본 옷", "view")], { count: 7 })).toContain("바지");
});

let app: TestApp;
beforeAll(async () => { app = await startApp(); });
afterAll(() => app?.close());

test("본 옷과 입어 본 옷에 맞춰 추천이 바뀌고, 추천을 끄면 비운다", async () => {
  const [knit, denim, knit2, denim2] = await app.shop("추천가게", [{ name: "케이블 니트" }, { name: "와이드 데님", kind: "pants" }, { name: "브이넥 니트" }, { name: "일자 데님", kind: "pants" }]);
  await app.stock(denim.id, null);
  const { id: userId, cookie } = await join(app);
  const names = async () => {
    const { status, body } = await app.ask("GET", "/products/recent", { cookie });
    expect(status).toBe(200);
    const mine = (list: { name: string; brand: string }[]) => list.filter(({ brand }) => brand === "추천가게").map(({ name }) => name).join();
    return { seen: mine(body.seen), alike: mine(body.alike) };
  };
  expect(await names()).toEqual({ seen: "", alike: "" });

  expect(await app.ask("POST", `/products/${knit.id}/views`, { cookie })).toMatchObject({ status: 204 });
  expect((await names()).alike.split(",")[0]).toBe(knit2.name);

  const tried = { size: "M", colorName: "검정", hemCutCm: 2 };
  expect(await app.ask("POST", `/products/${denim.id}/tries`, { cookie, body: tried })).toMatchObject({ status: 204 });
  await app.ask("POST", `/products/${denim.id}/views`, { cookie });
  await app.ask("POST", `/products/${knit.id}/views`, { cookie });
  const after = await names();
  expect(after.seen).toBe("케이블 니트,와이드 데님");
  expect(after.alike.split(",")[0]).toBe(denim2.name);
  expect(await app.db.productAction.findMany({ where: { userId, action: "try" } })).toMatchObject([{ productId: denim.id, sizeLabel: "M", colorName: "검정", hemCutCm: 2 }]);
  expect(await app.db.productAction.count({ where: { userId, action: "view" } })).toBe(3);

  await app.ask("PATCH", "/me", { cookie, body: { personalized: false } });
  expect(await names()).toEqual({ seen: "케이블 니트,와이드 데님", alike: "" });
});

test("담은 뒤에 다른 옷을 많이 봐도 담은 옷은 권하지 않는다", async () => {
  const [seen, carted, other] = await app.shop("많이본가게", [{ name: "울 니트" }, { name: "브이넥 니트" }, { name: "라운드 니트" }]);
  const { id: userId, cookie } = await join(app);
  await app.db.productAction.create({ data: { userId, productId: carted.id, action: "cart", createdAt: new Date(Date.now() - 60_000) } });
  await app.db.productAction.createMany({ data: Array.from({ length: 1000 }, () => ({ userId, productId: seen.id, action: "view" as const })) });
  const { body } = await app.ask("GET", "/products/recent", { cookie });
  const ids = body.alike.map(({ id }: { id: string }) => id);
  expect(ids).toContain(other.id);
  expect(ids).not.toContain(carted.id);
});

test("로그인하지 않은 손님의 기록은 남기지 않고, 없는 옷과 없는 사이즈는 거절한다", async () => {
  const [shirt] = await app.shop("기록가게", [{}]);
  expect((await app.ask("POST", `/products/${shirt.id}/views`)).status).toBe(204);
  expect(await app.db.productAction.count({ where: { productId: shirt.id } })).toBe(0);
  expect((await app.ask("GET", "/products/recent")).body).toEqual({ seen: [], alike: [] });
  for (const id of ["knit", "00000000-0000-7000-8000-00000000ffff"]) expect((await app.ask("POST", `/products/${id}/views`)).status).toBe(404);
  expect((await app.ask("POST", `/products/${shirt.id}/tries`, { body: { size: "M", colorName: "검정", hemCutCm: 0 } })).status).toBe(400);
  await app.stock(shirt.id, 1);
  // 밑단은 장바구니와 같이 바지만 줄일 수 있다.
  expect((await app.ask("POST", `/products/${shirt.id}/tries`, { body: { size: "M", colorName: "검정", hemCutCm: 3 } })).status).toBe(400);
});
