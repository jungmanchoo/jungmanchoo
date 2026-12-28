import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import { afterAll, beforeAll, expect, test } from "vitest";
import { noReviews } from "./app.spec-util.js";
import type { ClerkEvent } from "./contract.js";
import type { Db } from "./db.js";
import { garment, row, shopper as profileOf } from "./fit/fixtures.spec-util.js";
import type { Garment } from "./garment.js";
import { load } from "./garments/load.js";
import { GarmentStore } from "./garments/store.js";
import type { Shopper } from "./shopper.js";
import { runTool, type Turn } from "./tools.js";

/* 가게에는 바지와 윗옷만 있다. 손님은 허리 80, 가슴 96이고, 맞는 옷은 허리 단면 40(여유 0)과 가슴 단면 52(여유 8)다. */

let db: PGlite;
let store: GarmentStore;
beforeAll(async () => {
  db = await PGlite.create({ extensions: { vector } });
  store = new GarmentStore(db as Db, null);
});
afterAll(() => db.close());

const pants = (id: string, fits: boolean, over: Partial<Garment> = {}): Garment =>
  ({ ...garment("pants", [row("M", fits ? { waistFlatCm: 40, hipFlatCm: 51 } : { waistFlatCm: 35, hipFlatCm: 51 })]), id, name: `등산 바지 ${id}`, ...over });
const top = (id: string): Garment => ({ ...garment("top", [row("M", { chestFlatCm: 52 })]), id, name: `윗옷 ${id}` });
const ids = (count: number) => Array.from({ length: count }, (_, at) => `p${String(at + 1).padStart(2, "0")}`);
/** p01부터 count벌. fitting에 적은 옷만 맞는다. */
const rack = (count: number, fitting: string[]) => ids(count).map((id) => pants(id, fitting.includes(id)));

const me = (over: Partial<Extract<Shopper, { kind: "member" }>> = {}): Shopper =>
  ({ kind: "member", id: "me", personalized: true, taste: null, sex: "male", bodyProfile: profileOf(), ...over });

async function find(garments: Garment[], args: Record<string, unknown> = { kinds: ["pants"] }, over: Partial<Turn> = {}) {
  await load(db as Db, null, garments);
  const events: ClerkEvent[] = [];
  const turn: Turn = {
    store, shopper: me(), page: { path: "/", visibleProductIds: [] }, conversation: { turns: [], shownIds: [], known: [] },
    text: "바지 보여 줘", signal: new AbortController().signal, send: (event) => { events.push(event); }, ...over,
  };
  const { content } = await runTool("find_clothes", args, turn);
  return {
    said: events.flatMap((event) => (event.type === "say" ? [event.text] : [])).join(" "),
    shown: events.flatMap((event) => (event.type === "products" ? event.productIds : [])),
    heard: JSON.stringify([content, turn.conversation.known, events]),
  };
}

test("맞는 옷을 앞에 놓고 몇 벌이 맞는지 말한다. 옷은 빼지 않는다", async () => {
  const { said, shown } = await find(rack(5, ["p03", "p05"]));
  expect(shown).toEqual(["p03", "p05", "p01", "p02", "p04"]);
  expect(said).toBe("바지 조건으로 5벌 골라 왔어요. 앞의 2벌이 치수에 맞아요.");
});

test("맞는 벌 수에 따라 말이 다르다", async () => {
  expect((await find(rack(2, ["p01", "p02"]))).said).toBe("바지 조건으로 2벌 골라 왔어요. 모두 치수에 맞는 옷이에요.");
  expect((await find(rack(1, ["p01"]))).said).toBe("바지 조건으로 1벌 골라 왔어요. 치수에 맞는 옷이에요.");
  expect((await find(rack(2, []))).said).toBe("바지 조건으로 2벌 골라 왔어요. 이 가운데 치수에 맞는 옷은 없어요.");
  // 맞는 옷이 여섯 벌보다 많아도 보여 준 옷만 센다.
  expect((await find(rack(8, ids(8)))).said).toBe("바지 조건으로 6벌 골라 왔어요. 모두 치수에 맞는 옷이에요.");
});

test("싼 것부터는 값 순서를 그대로 두고 몇 벌이 맞는지만 말한다", async () => {
  const garments = rack(3, ["p02", "p03"]).map((one, at) => ({ ...one, price: 10_000 * (at + 1) }));
  const { said, shown } = await find(garments, { kinds: ["pants"], cheapestFirst: true });
  expect(shown).toEqual(["p01", "p02", "p03"]);
  expect(said).toBe("바지 조건으로 3벌 골라 왔어요. 이 가운데 2벌이 치수에 맞아요. 싼 것부터 보여 드릴게요.");
});

test("직접 재지 않은 부위로 견줬으면 짐작한 치수라고 말한다", async () => {
  const shopper = me({ bodyProfile: profileOf({}, []) });
  const saidFor = async (garments: Garment[], args?: Record<string, unknown>) => (await find(garments, args, { shopper })).said.replace(/^.*?골라 왔어요\. /, "");
  expect(await saidFor(rack(3, ["p02"]))).toBe("짐작한 치수로 보면 앞의 1벌이 맞아요.");
  expect(await saidFor(rack(2, ["p01", "p02"]))).toBe("짐작한 치수로 보면 모두 맞는 옷이에요.");
  expect(await saidFor(rack(1, ["p01"]))).toBe("짐작한 치수로 보면 맞는 옷이에요.");
  expect(await saidFor(rack(2, []))).toBe("짐작한 치수로 보면 이 가운데 맞는 옷은 없어요.");
  expect(await saidFor(rack(2, ["p01"]), { kinds: ["pants"], cheapestFirst: true })).toBe("짐작한 치수로 보면 이 가운데 1벌이 맞아요. 싼 것부터 보여 드릴게요.");
  // 윗옷은 가슴이 기준이다. 허리만 잰 손님의 가슴은 짐작이고, 가슴까지 쟀으면 아니다.
  expect((await find([top("t1")], { kinds: ["top"] })).said).toBe("상의 조건으로 1벌 골라 왔어요. 짐작한 치수로 보면 맞는 옷이에요.");
  expect((await find([top("t1")], { kinds: ["top"] }, { shopper: me({ bodyProfile: profileOf({}, ["chestGirthCm"]) }) })).said).toBe("상의 조건으로 1벌 골라 왔어요. 치수에 맞는 옷이에요.");
});

test("조건만 있는 말이나 규칙으로 읽은 말은 조건에 맞는 옷을 모두 본다", async () => {
  expect((await find(rack(14, ["p14"]))).shown).toEqual(["p14", "p01", "p02", "p03", "p04", "p05"]);
  const guessed = await find(rack(14, ["p14"]), { kinds: ["pants"], rest: "바지" }, { prepared: { name: "find_clothes", args: {}, byRules: true } });
  expect(guessed.shown).toEqual(["p14", "p01", "p02", "p03", "p04", "p05"]);
});

test("느낌이나 쓸 곳을 말했으면 가까운 열두 벌 안에서만 앞으로 옮긴다", async () => {
  // "등산"은 열네 벌 모두의 이름에 있고, "편한"은 어디에도 없어 조건만 맞는 옷으로 채운다.
  for (const rest of ["등산", "편한"]) {
    expect((await find(rack(14, ["p12", "p14"]), { kinds: ["pants"], rest })).shown, rest).toEqual(["p12", "p01", "p02", "p03", "p04", "p05"]);
  }
});

test("비슷한 옷은 저장한 뜻으로 찾으므로 가까운 열두 벌 안에서만 앞으로 옮긴다", async () => {
  const similarTo = pants("base", false);
  const meaningful = { find: store.find.bind(store), byIds: store.byIds.bind(store), storedMeaning: async () => new Array<number>(1024).fill(0.1), ...noReviews };
  const { shown } = await find(rack(14, ["p12", "p14"]), { kinds: ["pants"] }, { store: meaningful, prepared: { name: "find_clothes", args: {}, similarTo } });
  expect(shown).toEqual(["p12", "p01", "p02", "p03", "p04", "p05"]);
});

test("치수를 쓸 수 없거나 남이 입을 옷이면 순서도 말도 바꾸지 않는다", async () => {
  const unchanged = async (label: string, over: Partial<Turn>, args: Record<string, unknown> = { kinds: ["pants"] }, change: Partial<Garment> = {}) => {
    const { said, shown } = await find(rack(3, ["p03"]).map((one) => ({ ...one, ...change })), args, over);
    expect(shown, label).toEqual(["p01", "p02", "p03"]);
    expect(said, label).toMatch(/조건으로 3벌 골라 왔어요\.$/);
  };
  await unchanged("맞춤 추천 끔", { shopper: me({ personalized: false }) });
  await unchanged("치수 없음", { shopper: me({ bodyProfile: null }) });
  await unchanged("로그인 안 함", { shopper: { kind: "guest" } });
  await unchanged("누구인지 모름", { shopper: { kind: "unknown" } });
  await unchanged("아이 옷", {}, { kinds: ["pants"], target: "키즈" }, { target: "키즈" });
  await unchanged("남자가 여성 옷", { text: "여성 바지 보여 줘" }, { kinds: ["pants"], target: "여성" });
  for (const who of ["남친", "남자친구", "여친", "여자 친구", "남편", "아내", "아빠", "아버지", "엄마", "어머니", "할아버지", "할머니", "오빠", "누나", "언니", "남동생", "여동생", "동생", "아들", "딸", "조카", "아이", "남자아이", "친구", "선물", "형", "형님", "우리 형", "큰형", "부모님", "시부모님", "와이프", "신랑"]) {
    await unchanged(who, { text: `${who} 줄 바지` });
  }
});

test("남의 말처럼 보이기만 하는 낱말, 유니섹스, 제 성별은 손님 옷이다", async () => {
  for (const [text, args] of [
    ["아이보리 바지", {}], ["제 체형에 맞는 바지", {}], ["인형 같은 바지", {}], ["형광 바지", {}], ["학부모 모임에 입을 바지", {}], ["사이즈 알아내서 바지 골라 줘", {}], ["딸기색 바지", {}], ["바지 좀 알아들어 줘", {}],
    ["바지 보여 줘", { target: "유니섹스" }], ["남자 바지", { target: "남성" }],
  ] as const) {
    expect((await find(rack(3, ["p03"]), { kinds: ["pants"], ...args }, { text })).shown, text).toEqual(["p03", "p01", "p02"]);
  }
  // 성별을 모르면 말한 대상과 견줄 수 없다.
  expect((await find(rack(3, ["p03"]), { kinds: ["pants"], target: "여성" }, { text: "여성 바지", shopper: me({ sex: null }) })).shown).toEqual(["p03", "p01", "p02"]);
});

test("맞는 것만 보여 달라는 말은 전과 같다", async () => {
  const { said, shown } = await find(rack(3, ["p03"]), { kinds: ["pants"], fitsMe: true });
  expect(shown).toEqual(["p03"]);
  expect(said).toBe("바지 조건으로 1벌 골라 왔어요. 치수를 보고 몸에 맞는 옷만 골랐어요.");
  // 허리를 직접 재지 않았으면 짐작한 치수라고 말한다.
  const guessed = await find(rack(3, ["p03"]), { kinds: ["pants"], fitsMe: true }, { shopper: me({ bodyProfile: { ...profileOf(), measuredParts: [] } }) });
  expect(guessed.shown).toEqual(["p03"]);
  expect(guessed.said).toBe("바지 조건으로 1벌 골라 왔어요. 짐작한 치수로 보고 맞는 옷만 골랐어요.");
});

test("몇 벌이 맞는지만 말하고 치수는 AI가 읽는 곳에 남기지 않는다", async () => {
  const { heard } = await find(rack(3, ["p03"]));
  expect(heard).toContain("앞의 1벌이 치수에 맞아요.");
  expect(heard).not.toMatch(/80|97|176|Girth|bodyProfile|measuredParts/);
});
