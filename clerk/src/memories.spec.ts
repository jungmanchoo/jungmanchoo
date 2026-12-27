import type { RequestListener } from "node:http";
import { Logger } from "@nestjs/common";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { calling, heardText, saying, serve, startClerk } from "./app.spec-util.js";
import type { ClerkEvent, NewMemory } from "./contract.js";
import { garment, row, shopper as profileOf } from "./fit/fixtures.spec-util.js";
import type { Garment } from "./garment.js";
import { arrangeBy, findMemories, readTastes } from "./memories.js";
import type { Shopper } from "./shopper.js";
import { runTool, type Turn } from "./tools.js";

/* 손님이 늘 좋아하거나 피하는 옷을 알아듣고, 이번 대화와 다음 방문의 옷 순서에 쓴다. */

const noSkirt: NewMemory = { text: "스커트는 안 입어요", likes: false, conditions: { kinds: ["skirt"] } };
const likesSkirt: NewMemory = { text: "스커트를 좋아해요", likes: true, conditions: { kinds: ["skirt"] } };
const noRed: NewMemory = { text: "빨간색은 피해요", likes: false, conditions: { colors: ["red"] } };
const likesBlack: NewMemory = { text: "검은색을 좋아해요", likes: true, conditions: { colors: ["black"] } };
const noKnit: NewMemory = { text: "니트는 안 입어요", likes: false, conditions: { types: ["니트"] } };
const under = (maxPrice: number, over: NewMemory["conditions"] = {}): NewMemory => ({ text: "값", likes: true, conditions: { ...over, maxPrice } });

const wear = (id: string, over: Partial<Garment> = {}): Garment => ({ ...garment("pants", [row("M")]), id, name: id, ...over });

// ---------- 알아듣기 ----------

test("취향마다 저장할 문장과 조건이 정해져 있고, 손님의 사정은 옮겨 적지 않는다", () => {
  const rows: [text: string, raw: Record<string, unknown>, memory: NewMemory][] = [
    ["다리가 굵어서 치마는 안 입어요", { likes: false, kinds: ["skirt"] }, noSkirt],
    ["빨간색은 싫어해요", { likes: false, colors: ["red"] }, noRed],
    ["니트 좋아해요", { likes: true, types: ["니트"] }, { text: "니트를 좋아해요", likes: true, conditions: { types: ["니트"] } }],
    ["5만 원 아래만 사요", { likes: true, maxPrice: 50_000 }, { text: "50,000원 아래로 봐요", likes: true, conditions: { maxPrice: 50_000 } }],
    ["바지는 5만 원 아래로만 봐요", { likes: true, kinds: ["pants"], maxPrice: 50_000 }, { text: "바지는 50,000원 아래로 봐요", likes: true, conditions: { kinds: ["pants"], maxPrice: 50_000 } }],
    ["검은색 바지는 안 입어요", { likes: false, kinds: ["pants"], colors: ["black"] }, { text: "검은색 바지는 안 입어요", likes: false, conditions: { kinds: ["pants"], colors: ["black"] } }],
    // 넘는 것이 싫다는 말도 그 값 아래로 적는다. 모델이 피한다고 적어도 같다.
    ["10만 원 넘는 옷은 안 사요", { likes: false, maxPrice: 100_000 }, { text: "100,000원 아래로 봐요", likes: true, conditions: { maxPrice: 100_000 } }],
    ["50,000원 아래만 사요", { likes: true, maxPrice: 50_000 }, { text: "50,000원 아래로 봐요", likes: true, conditions: { maxPrice: 50_000 } }],
    ["저 치마 안 입어요", { likes: false, kinds: ["skirt"] }, noSkirt],
    // 말이 분명하면 모델이 거꾸로 적어도 손님의 말을 따른다.
    ["치마는 안 입어요", { likes: true, kinds: ["skirt"] }, noSkirt],
  ];
  for (const [text, raw, memory] of rows) expect(readTastes(raw, text), text).toEqual([memory]);
});

test("좋아하는 것과 피하는 것, 종류와 자세한 종류를 함께 말하면 나눠서 기억한다", () => {
  const text = "치마는 안 입고 검은색 좋아해요";
  expect(readTastes({ likes: false, kinds: ["skirt"] }, text)).toEqual([noSkirt]);
  expect(readTastes({ likes: true, colors: ["black"] }, text)).toEqual([likesBlack]);
  // 한 조건에 함께 넣으면 "치마이면서 니트인 옷"이 되어 아무 옷에도 맞지 않는다.
  expect(readTastes({ likes: false, kinds: ["skirt"], types: ["니트"] }, "치마랑 니트는 안 입어요")).toEqual([noSkirt, noKnit]);
});

test("손님의 말에 없는 것, 넓혀 적은 것, 취향이 아닌 말은 기억하지 않는다", () => {
  const rows: [text: string, raw: Record<string, unknown>][] = [
    ["치마는 안 입어요", { likes: false, colors: ["red"] }],
    ["5만 원 아래만 사요", { likes: true, kinds: ["pants"] }],
    ["미니스커트는 안 입어요", { likes: false, kinds: ["skirt"] }],
    ["청바지는 안 입어요", { likes: false, kinds: ["pants"] }],
    ["재킷은 안 입어요", { likes: false, kinds: ["outer"] }],
    ["이 바지 별로예요", { likes: false, kinds: ["pants"] }],
    ["이거 빨간색이라 싫어요", { likes: false, colors: ["red"] }],
    ["치마 말고 바지 보여 줘", { likes: false, kinds: ["skirt"] }],
    ["화려한 거 싫어요", { likes: false }],
    ["치마는 안 입어 봤어요", { likes: false, kinds: ["skirt"] }],
    ["바지가 별로 안 비싸네요", { likes: false, kinds: ["pants"] }],
    ["10만 원 이상만 사요", { likes: true, maxPrice: 100_000 }],
    ["안 비싼 것만 사요", { likes: true, maxPrice: 30_000 }],
    ["치마는 안 입고 바지는 좋아해요", { kinds: ["skirt"] }],
    ["치마는 안 입어요", { likes: false, kinds: "skirt", maxPrice: "많이" }],
  ];
  for (const [text, raw] of rows) expect(readTastes(raw, text), text).toEqual([]);
});

test("보고 있는 옷 이야기와 취향을 함께 말하면 취향만 기억한다", () => {
  expect(readTastes({ likes: false, kinds: ["skirt"] }, "이 바지 예쁘네요. 치마는 안 입어요. 3.5만 원 정도면 좋겠어요")).toEqual([noSkirt]);
});

// ---------- 순서 ----------

const arranged = (garments: Garment[], memories: NewMemory[], fits?: (garment: Garment) => boolean, count = 6) => {
  const { arrange, why } = arrangeBy(memories, count, fits);
  return { ids: arrange(garments).map(({ id }) => id).join(" "), why: why() };
};

test("피하는 옷은 뒤로, 좋아하는 옷은 앞으로 가고 까닭을 말한다. 빼지 않는다", () => {
  const rack = [wear("치마", { kind: "skirt" }), wear("바지"), wear("니트", { kind: "top", type: "니트", colors: ["black"], price: 90_000 })];
  expect(arranged(rack, [noSkirt])).toEqual({ ids: "바지 니트 치마", why: " 스커트는 안 입으신다고 해서 뒤에 뒀어요." });
  expect(arranged(rack, [likesBlack])).toEqual({ ids: "니트 치마 바지", why: " 검은색을 좋아하신다고 해서 앞에 뒀어요." });
  expect(arranged(rack.toReversed(), [under(50_000)])).toEqual({ ids: "바지 치마 니트", why: " 50,000원 아래로 보신다고 해서 더 비싼 옷은 뒤에 뒀어요." });
  expect(arranged(rack.toReversed(), [under(50_000, { kinds: ["pants"] })])).toEqual({ ids: "니트 바지 치마", why: "" });
  expect(arranged(rack, [noSkirt, likesBlack])).toEqual({ ids: "니트 바지 치마", why: " 말씀하신 취향에 맞춰 순서를 바꿨어요." });
});

test("취향 때문에 보여 줄 옷이 달라지지 않았으면 까닭을 말하지 않는다", () => {
  expect(arranged([wear("바지"), wear("치마", { kind: "skirt" })], [noSkirt]).why).toBe("");
  // 치마가 처음부터 보여 줄 두 벌 밖에 있었다.
  expect(arranged([wear("a"), wear("b"), wear("치마", { kind: "skirt" }), wear("c")], [noSkirt], undefined, 2)).toEqual({ ids: "a b c 치마", why: "" });
  expect(arranged([wear("치마", { kind: "skirt" }), wear("a"), wear("b")], [noSkirt], undefined, 2).why).toBe(" 스커트는 안 입으신다고 해서 뒤에 뒀어요.");
});

test("같은 것을 두고 말이 바뀌면 나중 말을 따르고, 다른 것에 대한 말은 함께 지킨다", () => {
  const rack = [wear("바지"), wear("검은 치마", { kind: "skirt", colors: ["black"], price: 70_000 })];
  expect(arranged(rack, [likesSkirt, noSkirt]).ids).toBe("검은 치마 바지");
  expect(arranged(rack.toReversed(), [noSkirt, likesSkirt]).ids).toBe("바지 검은 치마");
  // 검은색을 나중에 좋아한다고 했어도 치마를 입겠다는 말은 아니다.
  expect(arranged(rack.toReversed(), [likesBlack, noSkirt]).ids).toBe("바지 검은 치마");
  expect(arranged(rack.toReversed(), [likesBlack, under(50_000)]).ids).toBe("바지 검은 치마");
  // 10만 원으로 올렸으면 앞에 말한 5만 원은 보지 않는다.
  expect(arranged(rack.toReversed(), [under(100_000), under(50_000)]).ids).toBe("검은 치마 바지");
});

test("피하는 색이 아닌 색도 있는 옷은 뒤로 보내지 않고, 색을 모르는 옷은 그대로 둔다", () => {
  const rack = [wear("빨강", { colors: ["red"] }), wear("빨강과 검정", { colors: ["red", "black"] }), wear("모름")];
  expect(arranged(rack, [noRed]).ids).toBe("빨강과 검정 모름 빨강");
});

test("맞는 옷이 좋아하는 옷보다 앞이고, 맞아도 피하는 옷은 맨 뒤다", () => {
  const rack = [wear("맞는 치마", { kind: "skirt" }), wear("맞는 바지"), wear("안 맞는 검정", { colors: ["black"] }), wear("안 맞는 바지"), wear("맞는 검정", { colors: ["black"] })];
  expect(arranged(rack, [noSkirt, likesBlack], ({ id }) => id.startsWith("맞는")).ids).toBe("맞는 검정 맞는 바지 안 맞는 검정 안 맞는 바지 맞는 치마");
});

// ---------- 옷 찾기 ----------

const me = (over: Partial<Extract<Shopper, { kind: "member" }>> = {}): Shopper => ({ kind: "member", id: "me", personalized: true, taste: null, sex: null, bodyProfile: null, ...over });
const shop = [wear("a-skirt", { kind: "skirt", price: 30_000 }), wear("b-coat", { kind: "outer", type: "코트", price: 90_000 }), wear("c-coat", { kind: "outer", type: "코트", price: 40_000 }), wear("d-pants", { price: 20_000 })];

async function find(text: string, args: Record<string, unknown>, { heard = [], saved = [], ...over }: Partial<Turn> & { heard?: NewMemory[]; saved?: NewMemory[] } = {}, garments = shop) {
  const events: ClerkEvent[] = [];
  const memories = vi.fn(async () => ({ ready: true, saved }));
  const store: Turn["store"] = {
    // 종류만 거르고 값 순서가 아니면 준 차례대로 놓는 가게
    find: async ({ conditions: { kinds, types } }, { count, first, arrange, cheapestFirst }) => {
      let found = garments.filter(({ kind, type }) => (!kinds || kinds.includes(kind)) && (!types || types.includes(type)));
      if (cheapestFirst) return found.toSorted((a, b) => a.price - b.price).slice(0, count);
      if (first) found = [...found.filter(first), ...found.filter((one) => !first(one))];
      return (arrange?.(found) ?? found).slice(0, count);
    },
    byIds: async () => [], storedMeaning: async () => null,
  };
  await runTool("find_clothes", args, { store, shopper: me(), page: { path: "/", visibleProductIds: [] }, conversation: { turns: [], shownIds: [], known: [], heard }, text, memories, signal: new AbortController().signal, send: (event) => { events.push(event); }, ...over });
  return {
    ids: events.flatMap((event) => (event.type === "products" ? event.productIds : [])).join(" "),
    said: events.flatMap((event) => (event.type === "say" ? [event.text] : [])).join(" "),
    asked: memories.mock.calls.length,
  };
}
const usual = "a-skirt b-coat c-coat d-pants";

test("들은 취향과 저장한 취향을 옷 순서에 쓴다", async () => {
  const guest: Partial<Turn> = { shopper: { kind: "guest" } };
  expect(await find("옷 추천해 줘", {}, { ...guest, heard: [noSkirt] })).toEqual({ ids: "b-coat c-coat d-pants a-skirt", said: "말씀하신 것에 가까운 옷으로 4벌 골라 왔어요. 스커트는 안 입으신다고 해서 뒤에 뒀어요.", asked: 0 });
  expect((await find("옷 추천해 줘", {}, { saved: [noSkirt] })).ids).toBe("b-coat c-coat d-pants a-skirt");
  // 저장한 뒤에 마음이 바뀌었다.
  expect((await find("옷 추천해 줘", {}, { heard: [likesSkirt], saved: [noSkirt] })).ids).toBe(usual);
  for (const text of ["치마는 안 입으니까 다른 거 추천해 줘", "치마 말고 다른 거 추천해 줘"]) expect((await find(text, {}, { heard: [noSkirt] })).ids, text).toBe("b-coat c-coat d-pants a-skirt");
});

test("콕 집어 말한 종류, 색, 값이 취향보다 먼저다", async () => {
  expect((await find("치마나 코트 보여 줘", { kinds: ["skirt", "outer"] }, { saved: [noSkirt] })).ids).toBe("a-skirt b-coat c-coat");
  expect((await find("빨간 옷 보여 줘", { colors: ["red"] }, { saved: [noRed] }, [wear("a", { colors: ["red"] }), wear("b")])).ids).toBe("a b");
  const noOuter: NewMemory = { text: "아우터는 안 입어요", likes: false, conditions: { kinds: ["outer"] } };
  expect((await find("코트나 바지 보여 줘", {}, { saved: [noOuter] })).ids).toBe(usual);
  // 넓은 종류를 찾을 때는 그 가운데 피하는 것을 뒤로 보낸다.
  const tops = [wear("knit", { kind: "top", type: "니트" }), wear("shirt", { kind: "top", type: "셔츠" })];
  expect((await find("상의 보여 줘", { kinds: ["top"] }, { saved: [noKnit] }, tops)).ids).toBe("shirt knit");
});

test("기억한 값은 값을 말하지 않고 찾을 때만 쓴다", async () => {
  const cheap = await find("코트 보여 줘", { types: ["코트"] }, { saved: [under(50_000)] });
  expect(cheap).toMatchObject({ ids: "c-coat b-coat", said: "코트 조건으로 2벌 골라 왔어요. 50,000원 아래로 보신다고 해서 더 비싼 옷은 뒤에 뒀어요." });
  expect((await find("10만 원 아래 코트", { types: ["코트"], maxPrice: 100_000 }, { saved: [under(50_000)] })).ids).toBe("b-coat c-coat");
});

test("맞춤 추천을 끈 손님의 저장한 취향은 읽지도 않고, 방금 한 말은 지킨다", async () => {
  const off = { shopper: me({ personalized: false }), saved: [noSkirt] };
  expect(await find("옷 추천해 줘", {}, off)).toMatchObject({ ids: usual, asked: 0 });
  expect(await find("옷 추천해 줘", {}, { ...off, heard: [noSkirt] })).toMatchObject({ ids: "b-coat c-coat d-pants a-skirt", asked: 0 });
});

test("선물, 아이 옷, 싼 것부터는 전과 같다", async () => {
  const both = { heard: [noSkirt], saved: [noSkirt] };
  expect((await find("엄마 선물 추천해 줘", {}, both)).ids).toBe(usual);
  expect((await find("아이 옷 추천해 줘", { target: "키즈" }, both)).ids).toBe(usual);
  expect(await find("싼 것부터 보여 줘", { cheapestFirst: true }, both)).toMatchObject({ ids: "d-pants a-skirt c-coat b-coat", said: "말씀하신 것에 가까운 옷으로 4벌 골라 왔어요. 싼 것부터 보여 드릴게요." });
});

test("맞는 옷이 뒤로 갔으면 앞의 몇 벌이 맞는다고 말하지 않는다", async () => {
  const fitting = [row("M", { waistFlatCm: 40, hipFlatCm: 51 })];
  const tight = [row("M", { waistFlatCm: 35, hipFlatCm: 51 })];
  const rack = [wear("맞는 치마", { kind: "skirt", sizes: fitting }), wear("맞는 바지", { sizes: fitting }), wear("작은 바지", { sizes: tight })];
  const { ids, said } = await find("옷 추천해 줘", {}, { shopper: me({ bodyProfile: profileOf() }), saved: [noSkirt] }, rack);
  expect(ids).toBe("맞는 바지 작은 바지 맞는 치마");
  expect(said).toBe("말씀하신 것에 가까운 옷으로 3벌 골라 왔어요. 이 가운데 2벌이 치수에 맞아요. 스커트는 안 입으신다고 해서 뒤에 뒀어요.");
});

// ---------- 쇼핑몰 서버와 화면까지 ----------

let clerk: Awaited<ReturnType<typeof startClerk>>;
beforeAll(async () => { clerk = await startClerk(); }, 30_000);
afterAll(() => clerk.stop());
beforeEach(() => { clerk.state.script = []; clerk.state.heard = []; clerk.memories.asked = []; clerk.memories.answer = status(404); });
afterEach(() => { vi.restoreAllMocks(); });

const status = (code: number, body: unknown = {}): RequestListener => (_, response) => { response.writeHead(code, { "content-type": "application/json" }).end(typeof body === "string" ? body : JSON.stringify(body)); };
const listing = (items: unknown[]) => status(200, { items, nextCursor: null, total: items.length });
const saidIn = (events: ClerkEvent[]) => events.flatMap((event) => (event.type === "say" ? [event.text] : [])).join(" ");
const shownIn = (events: ClerkEvent[]) => events.flatMap((event) => (event.type === "products" ? event.productIds : []));
const offersIn = (events: ClerkEvent[]) => events.flatMap((event) => (event.type === "offer" ? event.offers : []));
const page = { visibleProductIds: ["long-coat", "pleats-skirt", "slacks"] };
const picking = () => calling(["find_clothes", { among: "visible" }]);
const telling = () => calling(["remember_taste", { likes: false, kinds: ["skirt"] }]);

test("말하고, 저장하고, 새 대화에서 지키고, 지우면 돌아온다", async () => {
  const saved: NewMemory[] = [];
  clerk.memories.answer = (request, response) => listing(saved.map((memory, at) => ({ ...memory, id: String(at), createdAt: "2026-12-27T00:00:00Z" })))(request, response);
  clerk.state.script = [telling(), picking(), picking(), picking()];

  const told = await clerk.talk("다리가 굵어서 치마는 안 입어요", { who: "noBody" });
  expect(told).toEqual([
    { type: "say", text: "네, 이제 말씀하신 대로 골라 드릴게요. 다음에 오셔도 기억할까요?" },
    { type: "offer", offers: [{ kind: "remember", label: "“스커트는 안 입어요” 기억해 줘", memory: noSkirt }] },
    { type: "done" },
  ]);
  expect(JSON.stringify(told)).not.toContain("다리");

  // 누르지 않고 새로고침하면 잊는다.
  expect(shownIn(await clerk.talk("여기 있는 거 중에 골라 줘", { who: "noBody", page }))).toEqual(["long-coat", "pleats-skirt", "slacks"]);
  // 손님이 누르면 화면이 받은 그대로 저장한다.
  for (const offer of offersIn(told)) if (offer.kind === "remember") saved.push(offer.memory);
  const later = await clerk.talk("여기 있는 거 중에 골라 줘", { who: "noBody", page });
  expect(shownIn(later)).toEqual(["long-coat", "slacks", "pleats-skirt"]);
  expect(saidIn(later)).toContain("스커트는 안 입으신다고 해서 뒤에 뒀어요.");
  expect(clerk.memories.asked).toContain("who=noBody");
  // 저장한 취향은 AI에게 알려 주지 않는다.
  expect(heardText(clerk.state.heard.at(-1))).not.toContain("안 입으신다고");

  saved.pop();
  const forgotten = await clerk.talk("여기 있는 거 중에 골라 줘", { who: "noBody", page });
  expect(shownIn(forgotten)).toEqual(["long-coat", "pleats-skirt", "slacks"]);
  expect(saidIn(forgotten)).not.toContain("스커트");
});

test("누르지 않아도 같은 대화에서는 로그인하지 않은 손님의 말도 지킨다", async () => {
  const conversationId = crypto.randomUUID();
  clerk.state.script = [telling(), picking()];
  await clerk.talk("치마는 안 입어요", { who: "guest", conversationId });
  const later = await clerk.talk("여기 있는 거 중에 골라 줘", { who: "guest", conversationId, page });
  expect(shownIn(later)).toEqual(["long-coat", "slacks", "pleats-skirt"]);
});

test("저장할 곳이 있고 저장하면 쓸 손님에게만 단추를 준다", async () => {
  const quiet = vi.spyOn(Logger.prototype, "error").mockReturnValue();
  const never: RequestListener = () => {};
  const rows: [label: string, who: string, answer: RequestListener, hasButton: boolean][] = [
    ["회원", "body", listing([]), true],
    ["로그인 안 함", "guest", status(401), true],
    ["회원, 주소가 없음", "body", status(404), false],
    ["로그인 안 함, 주소가 없음", "guest", status(404), false],
    ["서버 오류", "body", status(500), false],
    ["답이 없음", "body", never, false],
    ["맞춤 추천을 끔", "private", listing([]), false],
    ["누구인지 모름", "down", listing([]), false],
  ];
  for (const [label, who, answer, hasButton] of rows) {
    clerk.memories.answer = answer;
    clerk.state.script = [telling()];
    const events = await clerk.talk("치마는 안 입어요", { who });
    expect(offersIn(events).map(({ kind }) => kind), label).toEqual(hasButton ? ["remember"] : []);
    expect(saidIn(events), label).toBe(hasButton ? "네, 이제 말씀하신 대로 골라 드릴게요. 다음에 오셔도 기억할까요?" : "네, 이번 대화에서는 말씀하신 대로 골라 드릴게요.");
  }
  quiet.mockRestore();
});

test("취향과 옷 찾기를 함께 부탁하면 한 답에서 바로 지키고 단추는 맨 끝에 온다", async () => {
  clerk.memories.answer = listing([]);
  // AI가 부른 차례와 상관없이 취향을 먼저 듣는다.
  clerk.state.script = [calling(["find_clothes", { among: "visible" }], ["remember_taste", { likes: false, kinds: ["skirt"] }], ["remember_taste", { likes: true, colors: ["black"] }])];
  const events = await clerk.talk("치마는 안 입고 검은색 좋아해요. 여기 있는 거 중에 골라 줘", { who: "noBody", page });
  expect(shownIn(events)).toEqual(["slacks", "long-coat", "pleats-skirt"]);
  expect(saidIn(events).match(/기억할까요/g)).toHaveLength(1);
  expect(events.at(-2)).toEqual({ type: "offer", offers: [
    { kind: "remember", label: "“스커트는 안 입어요” 기억해 줘", memory: noSkirt },
    { kind: "remember", label: "“검은색을 좋아해요” 기억해 줘", memory: likesBlack },
  ] });
  // 한 답에서 여러 번 필요해도 한 번만 묻는다.
  expect(clerk.memories.asked).toHaveLength(1);
});

test("기억하지 못하는 말이면 단추 없이 AI가 이어서 답한다", async () => {
  clerk.memories.answer = listing([]);
  clerk.state.script = [calling(["remember_taste", { likes: false }]), saying("차분한 옷으로 찾아 드릴까요?")];
  const events = await clerk.talk("화려한 거 싫어요", { who: "body" });
  expect(events).toEqual([{ type: "say", text: "차분한 옷으로 찾아 드릴까요?" }, { type: "done" }]);
  expect(clerk.memories.asked).toHaveLength(0);
});

test("쇼핑몰 서버가 늦거나 잘못 답하면 저장한 취향 없이 찾고, 취향을 로그에 남기지 않는다", async () => {
  const logged: string[] = [];
  for (const level of ["error", "warn", "log"] as const) vi.spyOn(Logger.prototype, level).mockImplementation((message: unknown) => { logged.push(String(message)); });
  const answers: RequestListener[] = [() => {}, status(500, { items: [noSkirt] }), status(200, [noSkirt]), status(200, `스커트는 안 입어요 {`), status(200, { items: null })];
  for (const answer of answers) {
    clerk.memories.answer = answer;
    clerk.state.script = [picking()];
    expect(shownIn(await clerk.talk("여기 있는 거 중에 골라 줘", { who: "noBody", page }))).toEqual(["long-coat", "pleats-skirt", "slacks"]);
  }
  expect(logged.filter((line) => line.startsWith("기억한 취향을 읽지 못함"))).toHaveLength(answers.length);
  expect(logged.join("\n")).not.toMatch(/스커트|안 입어요/);
});

test("모르는 낱말이나 틀린 값이 든 취향만 빼고 읽는다", async () => {
  const broken = [
    { ...noSkirt, conditions: {} }, { ...noSkirt, conditions: { kinds: [] } }, { ...noSkirt, conditions: { types: ["없는 종류"], colors: ["red"] } }, { ...noSkirt, conditions: { kinds: "skirt" } },
    { ...noSkirt, likes: "아니요" }, { ...noSkirt, text: null }, { ...noSkirt, conditions: null }, null, "치마",
    ...[0, -1, 1.5, "50000", null].map((maxPrice) => ({ ...noSkirt, conditions: { maxPrice } })),
  ];
  const { origin, server } = await serve(listing([noRed, ...broken, under(50_000)]));
  try {
    expect(await findMemories({ shopApiUrl: origin }, "who=body", new AbortController().signal)).toEqual({ ready: true, saved: [noRed, under(50_000)] });
    expect(await findMemories({ example: "body" }, undefined, new AbortController().signal)).toEqual({ ready: false, saved: [] });
  } finally {
    server.close();
  }
});
