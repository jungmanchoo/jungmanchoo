import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import { Logger } from "@nestjs/common";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { noReviews } from "./app.spec-util.js";
import type { ClerkEvent } from "./contract.js";
import type { Garment, ReadQuery } from "./garment.js";
import { load } from "./garments/load.js";
import { GarmentStore } from "./garments/store.js";
import type { Embed } from "./llm.js";
import type { Shopper } from "./shopper.js";
import { runTool, type Turn } from "./tools.js";

/* 맞는 옷이 하나도 없을 때 코드가 조건 하나를 풀어 다시 찾는다. */

const garment = (id: string, target: Garment["target"], kind: Garment["kind"], type: string, color: Garment["colors"][number], price: number): Garment =>
  ({ id, name: id, brand: "가게", target, price, kind, type, colors: [color], colorNames: [], material: "면", description: "", soldOut: false, facts: {}, sizes: [] });
/** 보라색 옷은 없다. 원피스는 여성 것뿐이다. */
const shop = [
  garment("w-coat", "여성", "outer", "코트", "black", 50_000),
  garment("m-coat", "남성", "outer", "코트", "gray", 60_000),
  garment("m-jacket", "남성", "outer", "블레이저", "red", 70_000),
  garment("w-dress", "여성", "dress", "원피스", "black", 45_000),
  garment("w-shorts", "여성", "pants", "반바지", "white", 20_000),
  garment("m-slacks", "남성", "pants", "슬랙스", "black", 40_000),
  garment("k-pants", "키즈", "pants", "조거팬츠", "blue", 10_000),
];

let db: PGlite;
let store: GarmentStore;
beforeAll(async () => {
  db = await PGlite.create({ extensions: { vector } });
  await load(db, null, shop);
  store = new GarmentStore(db, null);
}, 120_000);
afterAll(() => db.close());

const member: Shopper = { kind: "member", id: "m", personalized: true, taste: null, sex: "male", bodyProfile: null };

function turnOf(text = "골라 주세요", over: Partial<Turn> = {}) {
  const asked: ReadQuery["conditions"][] = [];
  const events: ClerkEvent[] = [];
  const turn: Turn = {
    store: { find: (query, options) => { asked.push(query.conditions); return store.find(query, options); }, byIds: (ids) => store.byIds(ids), storedMeaning: (id) => store.storedMeaning(id), ...noReviews },
    shopper: { kind: "guest" }, page: { path: "/", visibleProductIds: [] }, conversation: { turns: [], shownIds: [], known: [] },
    text, signal: new AbortController().signal, send: (event) => { events.push(event); }, ...over,
  };
  const find = (raw: Record<string, unknown>) => runTool("find_clothes", raw, turn);
  const said = () => events.flatMap((event) => (event.type === "say" ? [event.text] : [])).join(" ");
  const shown = () => events.flatMap((event) => (event.type === "products" ? event.productIds : [])).sort();
  return { turn, asked, find, said, shown };
}

test("함께 찾는 옷 앞에 말한 성별도 풀지 않는다", async () => {
  const searches = [{ kinds: ["outer" as const], types: ["코트"] }, { kinds: ["pants" as const], types: ["슬랙스"] }];
  const { find, shown } = turnOf("여자 코트랑 슬랙스 보여 줘", { searches });
  await find({ types: ["슬랙스"], target: "여성" });
  expect(shown()).not.toContain("m-slacks");
});

test.each<[string, string, Record<string, unknown>, keyof ReadQuery["conditions"]]>([
  ["값", "골라 주세요", { types: ["코트"], colors: ["purple"], maxPrice: 1_000 }, "maxPrice"],
  ["싫다고 한 색", "골라 주세요", { kinds: ["dress"], colors: ["red"], notColors: ["black"], season: "summer" }, "notColors"],
  ["아이 옷", "골라 주세요", { kinds: ["dress"], colors: ["purple"], target: "키즈" }, "target"],
  ["손님이 말한 성별", "남자 원피스", { kinds: ["dress"], colors: ["purple"], target: "남성" }, "target"],
])("%s: 풀지 않는다", async (_, text, raw, kept) => {
  const { asked, find, shown } = turnOf(text);
  await find(raw);
  for (const conditions of asked) expect(conditions[kept]).toEqual(raw[kept]);
  expect(shown()).toEqual([]);
});

test("계절을 색보다 먼저 푼다", async () => {
  const { find, said, shown } = turnOf();
  await find({ kinds: ["pants"], season: "winter", colors: ["white"] });
  expect(said()).toBe("겨울 조건에 맞는 옷이 없어서 그 조건은 뺐어요. 흰색, 바지 조건으로 1벌 골라 왔어요.");
  expect(shown()).toEqual(["w-shorts"]);
});

test("색을 자세한 종류보다 먼저 푼다", async () => {
  const { find, said, shown } = turnOf();
  await find({ types: ["코트"], colors: ["red"] });
  expect(said()).toBe("빨간색 조건에 맞는 옷이 없어서 그 조건은 뺐어요. 코트 조건으로 2벌 골라 왔어요.");
  expect(shown()).toEqual(["m-coat", "w-coat"]);
});

test("마지막으로 자세한 종류를 넓은 종류로 바꾼다", async () => {
  const { find, said, shown } = turnOf();
  await find({ types: ["패딩"] });
  expect(said()).toBe("패딩 조건에 맞는 옷이 없어서 그 조건은 뺐어요. 아우터 조건으로 3벌 골라 왔어요.");
  expect(shown()).toEqual(["m-coat", "m-jacket", "w-coat"]);
});

test("짐작한 성별과 색을 함께 풀어야 나오면 둘 다 풀고 말한다", async () => {
  const { find, said, shown } = turnOf("보라색 원피스", { shopper: member });
  await find({ kinds: ["dress"], colors: ["purple"], target: "남성" });
  expect(said()).toBe("남성 옷 가운데는 없어서 모든 옷에서 찾았어요. 보라색 조건에 맞는 옷이 없어서 그 조건은 뺐어요. 원피스 조건으로 1벌 골라 왔어요.");
  expect(shown()).toEqual(["w-dress"]);
});

test("성별만 풀어서는 없으면 성별을 되돌린다. 남성 손님의 보라색 코트에 여성 코트를 보여 주지 않는다", async () => {
  const { find, said, shown } = turnOf("보라색 코트", { shopper: member });
  await find({ types: ["코트"], colors: ["purple"], target: "남성" });
  expect(said()).toBe("보라색 조건에 맞는 옷이 없어서 그 조건은 뺐어요. 남성, 코트 조건으로 1벌 골라 왔어요.");
  expect(shown()).toEqual(["m-coat"]);
});

test("색만 있고 남은 말이 없으면 풀지 않는다. 짐작한 성별은 조건으로 세지 않는다", async () => {
  for (const target of [undefined, "남성"]) {
    const { find, asked, shown } = turnOf("보라색 옷");
    expect(await find({ colors: ["purple"], target })).toEqual({ content: { found: [] } });
    expect(asked.every(({ colors }) => colors?.[0] === "purple")).toBe(true);
    expect(shown()).toEqual([]);
  }
});

test("남은 말이 있으면 마지막 조건도 푼다", async () => {
  const { find, shown } = turnOf("보라색 코트");
  await find({ colors: ["purple"], rest: "코트" });
  expect(shown().length).toBeGreaterThan(0);
});

test("풀어도 없을 때 조건이 하나면 AI가 이어받고, 둘이면 단추를 주고 끝낸다", async () => {
  const one = turnOf();
  expect((await one.find({ maxPrice: 1_000 })).ends).toBeUndefined();
  expect(one.turn.missed).toEqual(["1,000원 이하"]);
  const two = turnOf();
  expect((await two.find({ kinds: ["pants"], maxPrice: 1_000 })).ends).toBe(true);
  expect(two.turn.missed).toEqual(["1,000원 이하", "바지"]);
  // 끝낼 때 할 말은 부른 쪽이 보낸다.
  expect(two.turn.unsaid).toEqual([{ type: "say", text: "1,000원 이하, 바지 조건에 맞는 옷을 못 찾았어요. 조건을 하나만 바꿔 주시겠어요?" }]);
});

test("처음에 조건 없이 못 찾았으면, AI가 조건을 붙여 다시 찾아도 없을 때 끝내지 않는다", async () => {
  const { turn, find } = turnOf("여기 있는 거", { page: { path: "/", visibleProductIds: ["없는 옷"] } });
  expect((await find({ among: "visible" })).ends).toBeUndefined();
  expect((await find({ types: ["코트"], colors: ["purple"], maxPrice: 1_000 })).ends).toBeUndefined();
  expect(turn.missed).toEqual([]);
});

test("화면의 옷 가운데서 찾거나 맞는 것만 찾을 때는 풀지 않고, 없으면 AI가 이어받는다", async () => {
  for (const raw of [{ among: "visible" }, { fitsMe: true }]) {
    const { find, asked } = turnOf("골라 주세요", { page: { path: "/", visibleProductIds: ["w-coat"] } });
    expect((await find({ types: ["패딩"], colors: ["purple"], ...raw })).ends, JSON.stringify(raw)).toBeUndefined();
    expect(asked, JSON.stringify(raw)).toHaveLength(1);
  }
});

test("어울리는 옷의 색은 뺐다고 말하지 않는다", async () => {
  const { find, said, shown } = turnOf("이거에 어울리는 바지", { page: { path: "/products/w-coat", productId: "w-coat", visibleProductIds: [] } });
  await find({ goesWith: "w-coat", colors: ["purple"] });
  expect(said()).toBe("w-coat에 어울리는 옷으로 2벌 골라 왔어요.");
  expect(shown()).toEqual(["m-slacks", "w-shorts"]);
});

test("어울리는 옷이라도 손님이 말한 색이면 뺐다고 말한다", async () => {
  const { find, said, shown } = turnOf("이거에 어울리는 보라색 바지", { page: { path: "/products/w-coat", productId: "w-coat", visibleProductIds: [] } });
  await find({ goesWith: "w-coat", colors: ["purple"] });
  expect(said()).toBe("보라색 조건에 맞는 옷이 없어서 그 조건은 뺐어요. w-coat에 어울리는 옷으로 2벌 골라 왔어요.");
  expect(shown()).toEqual(["m-slacks", "w-shorts"]);
});

test("조건을 풀어 몇 번을 다시 찾아도 뜻은 한 번만 묻는다. 뜻을 읽는 AI가 멈춰도 같다", async () => {
  vi.spyOn(Logger.prototype, "error").mockImplementation(() => {});
  for (const fails of [false, true]) {
    let calls = 0;
    const embed: Embed = async (texts) => {
      calls++;
      if (fails) throw new Error("멈춤");
      return texts.map(() => new Array<number>(1024).fill(1));
    };
    const real = new GarmentStore(db, embed);
    const { turn, asked, find } = turnOf("단정한 코트", { shopper: member });
    turn.store = { ...turn.store, find: (query, options) => { asked.push(query.conditions); return real.find(query, options); } };
    await find({ types: ["코트"], colors: ["purple"], season: "summer", maxPrice: 1_000, target: "남성", rest: "단정한" });
    expect(asked.length).toBeGreaterThan(3);
    expect(calls, `fails=${fails}`).toBe(1);
  }
});
