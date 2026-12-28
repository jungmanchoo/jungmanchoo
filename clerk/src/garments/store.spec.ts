import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import { Logger } from "@nestjs/common";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Garment } from "../garment.js";
import type { Embed } from "../llm.js";
import { byMeaning } from "../search/search.js";
import { load } from "./load.js";
import { GarmentStore } from "./store.js";

/** 첫 칸은 "면접"과 "단정", 둘째 칸은 "운동", 나머지는 셋째 칸을 켠다. */
const embed: Embed = async (texts) => texts.map((text) => {
  const meaning = new Array<number>(1024).fill(0);
  meaning[/면접|단정/.test(text) ? 0 : /운동/.test(text) ? 1 : 2] = 1;
  return meaning;
});

const garment = (id: string, over: Partial<Garment>): Garment => ({
  id, name: id, brand: "가게", target: "유니섹스", price: 30000, kind: "pants", type: "슬랙스", colors: ["black"], colorNames: ["블랙"],
  material: "면", description: "", soldOut: false, facts: { material: "면" }, sizes: [], ...over,
});
const garments = [
  garment("a", { name: "일자 슬랙스", price: 39000, description: "면접에 좋은 바지" }),
  garment("b", { name: "운동 바지", type: "조거팬츠", price: 20000, description: "운동할 때" }),
  garment("c", { name: "겨울 패딩", kind: "outer", type: "패딩", price: 99000 }),
  garment("d", { name: "여름 반팔", kind: "top", type: "반팔티", price: 15000 }),
  garment("e", { name: "품절 슬랙스", soldOut: true, price: 1000 }),
  garment("k", { name: "아이 바지", target: "키즈", price: 5000 }),
  garment("z", { name: "마지막 치마", kind: "skirt", type: "스커트", price: 50000, colors: ["red"] }),
];

let db: PGlite;
let store: GarmentStore;
beforeAll(async () => {
  db = await PGlite.create({ extensions: { vector } });
  await load(db, embed, garments);
  store = new GarmentStore(db, embed);
});
afterAll(() => db.close());

const idsOf = (found: Garment[]) => found.map(({ id }) => id);
const all = { conditions: {}, rest: "" };

describe("find", () => {
  it("조건으로 거르고 품절은 뺀다", async () => {
    expect(idsOf(await store.find({ conditions: { types: ["슬랙스"] }, rest: "" }, { count: 8 }))).toEqual(["a"]);
  });

  it("말에 맞는 옷이 앞이고 조건만 맞는 옷으로 채운다", async () => {
    expect(idsOf(await store.find({ conditions: { kinds: ["pants"] }, rest: "운동" }, { count: 8 }))).toEqual(["b", "a"]);
  });

  it("뜻을 물을 때 손님의 말이라고 알린다", async () => {
    const asked: unknown[] = [];
    const listening: Embed = async (texts, _signal, isQuery) => { asked.push([texts, isQuery]); return embed(texts); };
    await new GarmentStore(db, listening).find({ conditions: {}, rest: "면접" }, { count: 1 });
    expect(asked).toEqual([[["면접"], true]]);
  });

  it("같은 말의 뜻은 한 번만 묻고, 못 읽은 뜻은 다음 답에서 다시 묻는다", async () => {
    const log = vi.spyOn(Logger.prototype, "error").mockImplementation(() => {});
    const asked: string[] = [];
    let broken = true;
    const counting: Embed = async (texts) => {
      asked.push(...texts);
      if (broken) throw new Error("멈춤");
      return embed(texts);
    };
    const counted = new GarmentStore(db, counting);
    const find = (signal: AbortSignal) => counted.find({ conditions: {}, rest: "면접" }, { count: 1, signal });
    const first = new AbortController().signal;
    await find(first);
    await find(first);
    expect(asked).toEqual(["면접"]);
    broken = false;
    await find(new AbortController().signal);
    await find(new AbortController().signal);
    expect(asked).toEqual(["면접", "면접"]);
    log.mockRestore();
  });

  it("순서를 다시 정할 때는 조건에 맞는 옷을 모두 보고, reach가 있으면 가까운 옷만 본다. 값 순서는 바꾸지 않는다", async () => {
    const lastFirst = (found: Garment[]) => found.toReversed();
    expect(idsOf(await store.find(all, { count: 2, arrange: lastFirst }))).toEqual(["z", "d"]);
    expect(idsOf(await store.find(all, { count: 2, arrange: lastFirst, reach: 3 }))).toEqual(["c", "b"]);
    expect(idsOf(await store.find(all, { count: 2, arrange: lastFirst, cheapestFirst: true }))).toEqual(["d", "b"]);
  });

  it("저장한 뜻으로 견주면 AI를 부르지 않고 가까운 옷부터 준다", async () => {
    const silent = new GarmentStore(db, async () => { throw new Error("부르면 안 됨"); });
    const log = vi.spyOn(Logger.prototype, "error").mockImplementation(() => {});
    const meaning = await silent.storedMeaning("b");
    expect(meaning).toHaveLength(1024);
    // 조건만 맞는 순서라면 a가 먼저다.
    expect(idsOf(await silent.find(all, { count: 2, meaning }))).toEqual(["b", "a"]);
    expect(idsOf(await silent.find(all, { count: 8, meaning, except: ["b"] }))).not.toContain("b");
    expect(idsOf(await silent.find({ conditions: {}, rest: "패딩" }, { count: 1, meaning: null }))).toEqual(["c"]);
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
    expect(await silent.storedMeaning("없음")).toBeNull();
  });

  it("저장한 값을 그대로 돌려준다", async () => {
    expect((await store.find(all, { count: 1 }))[0]).toEqual(garments[0]);
  });

  it("아이 옷은 아이 옷을 찾거나 정해 준 옷 가운데서 고를 때만 나온다", async () => {
    expect(idsOf(await store.find(all, { count: 8 }))).not.toContain("k");
    expect(idsOf(await store.find({ conditions: { target: "키즈" }, rest: "" }, { count: 8 }))).toEqual(["k"]);
    expect(idsOf(await store.find(all, { count: 8, among: ["a", "k"], cheapestFirst: true }))).toEqual(["k", "a"]);
  });

  it("DB가 못 담는 금액도 받는다", async () => {
    expect(idsOf(await store.find({ conditions: { maxPrice: 10_000_000_000, kinds: ["skirt"] }, rest: "" }, { count: 8 }))).toEqual(["z"]);
  });

  it("among과 except", async () => {
    expect(idsOf(await store.find(all, { count: 8, among: ["d", "c", "e", "없음"] }))).toEqual(["c", "d"]);
    expect(await store.find(all, { count: 8, among: [] })).toEqual([]);
    expect(idsOf(await store.find(all, { count: 8, except: ["a", "b", "c"] }))).toEqual(["d", "z"]);
  });

  it("keep은 자르기 전에 걸러서 맨 뒤의 한 벌도 찾는다", async () => {
    expect(idsOf(await store.find({ conditions: {}, rest: "운동" }, { count: 1, keep: ({ id }) => id === "z" }))).toEqual(["z"]);
  });

  it("cheapestFirst", async () => {
    expect(idsOf(await store.find(all, { count: 3, cheapestFirst: true }))).toEqual(["d", "b", "a"]);
    expect(idsOf(await store.find(all, { count: 2, cheapestFirst: true, among: ["c", "a", "z"] }))).toEqual(["a", "z"]);
    // 말에 맞는 옷(뜻 순위의 후보)이 모두이므로 값 순서
    expect(idsOf(await store.find({ conditions: {}, rest: "면접" }, { count: 2, cheapestFirst: true }))).toEqual(["d", "b"]);
  });

  it("cheapestFirst는 말에 맞는 옷을 먼저 놓는다", async () => {
    const words = new GarmentStore(db, null);
    expect(idsOf(await words.find({ conditions: {}, rest: "패딩" }, { count: 2, cheapestFirst: true }))).toEqual(["c", "d"]);
  });

  it("계절에 못 입는 종류를 뺀다", async () => {
    expect(idsOf(await store.find({ conditions: { season: "summer" }, rest: "" }, { count: 8 }))).toEqual(["a", "b", "d", "z"]);
    expect(idsOf(await store.find({ conditions: { season: "winter" }, rest: "" }, { count: 8 }))).toEqual(["a", "b", "c", "z"]);
  });

  it("SQL처럼 생긴 말은 낱말로만 읽는다", async () => {
    const found = await store.find({ conditions: {}, rest: "'); drop table search_products; -- | !" }, { count: 8 });
    expect(found).toHaveLength(5);
    expect(await store.byIds(["a"])).toHaveLength(1);
  });

  it("뜻이 없으면 낱말로만 찾는다", async () => {
    const log = vi.spyOn(Logger.prototype, "error").mockImplementation(() => {});
    const failing = new GarmentStore(db, async () => { throw new Error("멈춤"); });
    expect(idsOf(await failing.find({ conditions: {}, rest: "패딩" }, { count: 1 }))).toEqual(["c"]);
    expect(log).toHaveBeenCalledTimes(1);
    expect(idsOf(await new GarmentStore(db, null).find({ conditions: {}, rest: "패딩" }, { count: 1 }))).toEqual(["c"]);
    expect(log).toHaveBeenCalledTimes(1);
    log.mockRestore();
  });

  it("끊긴 요청은 대신 답하지 않고 거절한다", async () => {
    await expect(store.find(all, { count: 1, signal: AbortSignal.abort() })).rejects.toThrow(/abort/i);
    const controller = new AbortController();
    const stopping = new GarmentStore(db, async () => { controller.abort(); throw new Error("끊김"); });
    await expect(stopping.find({ conditions: {}, rest: "패딩" }, { count: 1, signal: controller.signal })).rejects.toThrow(/abort/i);
  });

  it("뜻 숫자가 없는 옷은 뜻 순위에서 빠진다", async () => {
    const plain = await PGlite.create({ extensions: { vector } });
    await load(plain, null, garments);
    expect(await byMeaning(plain, new Array(1024).fill(0.1), {}, 5)).toEqual([]);
    expect(idsOf(await new GarmentStore(plain, embed).find({ conditions: {}, rest: "없는말" }, { count: 2 }))).toEqual(["a", "b"]);
    await plain.close();
  });
});

describe("byIds", () => {
  it("준 순서대로, 없는 번호는 빼고", async () => {
    expect(idsOf(await store.byIds(["z", "없음", "a", "e"]))).toEqual(["z", "a", "e"]);
    expect(await store.byIds([])).toEqual([]);
  });
});
