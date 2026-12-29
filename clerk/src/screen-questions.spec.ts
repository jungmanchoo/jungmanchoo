import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import { afterAll, beforeAll, expect, test } from "vitest";
import { Clerk } from "./agent.js";
import { garment, saidIn, samples, shownIn } from "./app.spec-util.js";
import type { ClerkEvent } from "./contract.js";
import type { Db } from "./db.js";
import type { Garment, SizeRow } from "./garment.js";
import { load } from "./garments/load.js";
import { GarmentStore } from "./garments/store.js";
import { productKinds, screenLabels } from "./screen-labels.spec-util.js";
import { readShopper } from "./shopper.js";
import { exampleShoppers } from "./shopper-examples.js";
import type { Turn } from "./tools.js";

/* 화면이 보여 주는 질문은 AI를 부르지 않고 답한다. 찾은 옷이 없을 때도 그렇다. */

let db: PGlite;
beforeAll(async () => {
  db = await PGlite.create({ extensions: { vector } });
  await load(db as Db, null, samples);
}, 30_000);
afterAll(() => db.close());

const guest = readShopper(exampleShoppers.guest);
const member = readShopper(exampleShoppers.body);
const unpersonalized = readShopper({ status: 200, body: { ...exampleShoppers.body.body, personalized: false } });
const slacks = garment("slacks");

async function ask(text: string, { store, shopper = member, looking }: { store: Turn["store"]; shopper?: typeof member; looking?: Garment }) {
  let calls = 0;
  const clerk = new Clerk({ chat: async () => { calls++; throw new Error("AI를 부르면 안 됨"); }, see: async () => "" }, store, []);
  const page = looking ? { path: `/products/${looking.id}`, productId: looking.id, visibleProductIds: [] } : { path: "/list", visibleProductIds: [] };
  const events: ClerkEvent[] = [];
  await clerk.answer({ conversationId: crypto.randomUUID(), text, imageUrls: [], page }, shopper, { turns: [], shownIds: [], known: [] }, new AbortController().signal, (event) => { events.push(event); });
  return { events, calls };
}
/** 보고 있는 옷만 있고 찾으면 아무것도 없는 가게 */
const emptyStore = (looking?: Garment): Turn["store"] => ({ find: async () => [], byIds: async (ids) => (looking && ids.includes(looking.id) ? [looking] : []), storedMeaning: async () => null, reviewsOf: async () => null, reviewed: async () => new Map() });

test("모든 질문은 옷이 있든 없든, 누가 물어도 AI를 부르지 않는다", async () => {
  const { onLists, productQuestions } = await screenLabels();
  // 원피스는 견본 옷에 없어서 슬랙스의 종류만 바꿔 쓴다.
  const products = productKinds.map((kind) => samples.find((one) => one.kind === kind) ?? { ...slacks, kind });
  const asked = [
    ...[...onLists].filter((label) => !["저한테 맞아요?", "집에서 빨아도 돼요?", "비슷한 옷 찾아 줘"].includes(label)).map((label) => ({ label, looking: undefined as Garment | undefined })),
    ...products.flatMap((looking) => [...productQuestions(looking.kind), "비슷한 옷 찾아 줘"].map((label) => ({ label, looking }))),
  ];
  const full = new GarmentStore(db as Db, null);
  for (const { label, looking } of asked) {
    // 견본에 없는 옷은 가게에서 읽을 수 있게 끼워 넣는다.
    const store: Turn["store"] = { find: (...args) => full.find(...args), byIds: async (ids) => (looking && ids.includes(looking.id) ? [looking] : full.byIds(ids)), storedMeaning: (id) => full.storedMeaning(id), reviewsOf: (id) => full.reviewsOf(id), reviewed: () => full.reviewed() };
    for (const shopper of [guest, member, unpersonalized]) {
      for (const [kind, one] of [["옷 있음", store], ["옷 없음", emptyStore(looking)]] as const) {
        const { events, calls } = await ask(label, { store: one, shopper, looking });
        const name = `${label} ${looking?.kind ?? "목록"} ${shopper.kind} ${kind}`;
        expect(calls, name).toBe(0);
        expect(saidIn(events).length, name).toBeGreaterThan(0);
        expect(saidIn(events).join(), name).not.toContain("지금은 자세히 답하기 어려워요");
      }
    }
  }
}, 60_000);

const offer = (label: string) => ({ type: "offer", offers: [{ kind: "say", label }] });
const answered = (events: ClerkEvent[]) => events.filter(({ type }) => type !== "working");

test("조건이 하나인 단추로 찾은 것이 없으면 까닭과 다른 단추를 주고, 조건 빼기 단추는 주지 않는다", async () => {
  const empty = { store: emptyStore() };
  const none = (name: string) => ({ type: "say", text: `지금은 보여 드릴 ${name} 없어요.` });
  expect(answered((await ask("소개팅 때 입을 바지", empty)).events)).toEqual([none("바지가"), offer("싼 옷부터 보여 줘")]);
  expect(answered((await ask("싼 상의부터 보여 줘", empty)).events)).toEqual([none("상의가"), offer("싼 옷부터 보여 줘")]);
  // 방금 누른 단추는 다시 권하지 않는다.
  expect(answered((await ask("싼 옷부터 보여 줘", empty)).events)).toEqual([none("옷이")]);
  // 그런 옷이 아예 없으면 치수 탓을 하지 않는다.
  expect(answered((await ask("저한테 맞는 바지 보여 줘", empty)).events)).toEqual([none("바지가"), offer("싼 옷부터 보여 줘")]);
  expect(saidIn((await ask("저한테 맞는 바지 보여 줘", { ...empty, shopper: guest })).events)).toEqual(["로그인하지 않으셔서 몸에 맞는지는 거르지 못했어요. 지금은 보여 드릴 바지가 없어요."]);

  // 바지는 있지만 맞는 것이 없다.
  const unfit: Turn["store"] = { ...emptyStore(), find: async (_, { keep }) => (keep ? [] : [slacks]) };
  expect(answered((await ask("저한테 맞는 바지 보여 줘", { store: unfit })).events)).toEqual([{ type: "say", text: "치수에 맞는 바지를 못 찾았어요." }, offer("싼 바지부터 보여 줘")]);

  expect(answered((await ask("비슷한 옷 찾아 줘", { store: emptyStore(slacks), looking: slacks })).events)).toEqual([{ type: "say", text: "비슷한 옷을 못 찾았어요." }, offer("싼 바지부터 보여 줘")]);
  // 조건이 둘이면 하던 대로 조건 빼기 단추를 준다.
  expect(answered((await ask("5만 원 아래 상의", empty)).events)).toEqual([
    { type: "say", text: "50,000원 이하, 상의 조건에 맞는 옷을 못 찾았어요. 조건을 하나만 바꿔 주시겠어요?" },
    { type: "notFound", conditions: ["50,000원 이하", "상의"] },
  ]);
  expect(shownIn((await ask("싼 바지부터 보여 줘", empty)).events)).toEqual([]);
});

const rows = (...sizes: Partial<SizeRow>[]): SizeRow[] => sizes.map((size) => ({ ...slacks.sizes[0]!, ...size }));

test("총장은 사이즈마다 말하고, 어림한 값과 없는 값을 가린다", async () => {
  const says = async (sizes: SizeRow[], text = "총장이 몇 cm예요?", shopper = member) => {
    const looking: Garment = { ...slacks, sizes };
    return saidIn((await ask(text, { store: emptyStore(looking), looking, shopper })).events);
  };
  expect(await says(rows({ size: "S", lengthCm: 70 }, { size: "M", lengthCm: 72 }))).toEqual(["총장은 S 70cm, M 72cm예요."]);
  expect(await says(rows({ size: "S", lengthCm: null }, { size: "M", lengthCm: 72, estimated: ["lengthCm"] }, { size: "L", lengthCm: 74, guessed: ["lengthCm"] }))).toEqual(["총장은 M 약 72cm, L 약 74cm예요."]);
  expect(await says(rows({ size: "S", lengthCm: null }))).toEqual(["총장은 상품 정보에 적혀 있지 않아요. 판매자에게 물어볼까요?"]);

  // 맞춤 추천을 끈 손님의 치수는 쓰지 않고, 둘레가 아닌 편 폭으로 말한다.
  expect(await says(rows({ size: "M", chestFlatCm: 54 }), "품이 넉넉해요?", unpersonalized)).toEqual(["가슴 단면은 M 54cm예요. 옷을 펴 놓고 잰 폭이에요."]);
  expect(await says(rows({ size: "M", chestFlatCm: null }), "품이 넉넉해요?", unpersonalized)).toEqual(["가슴 단면은 상품 정보에 적혀 있지 않아요. 판매자에게 물어볼까요?"]);
});

test("긴 상품 정보도 AI에게 넘기지 않고 그대로 보여 주며 끝낸다", async () => {
  const lining = "안".repeat(130);
  const looking: Garment = { ...slacks, facts: { ...slacks.facts, lining } };
  const { events, calls } = await ask("안감 있어요?", { store: emptyStore(looking), looking });
  expect(calls).toBe(0);
  expect(answered(events)).toEqual([{ type: "say", text: "안감은 이렇게 적혀 있어요.", basis: { label: "안감", value: `${"안".repeat(120)}…` } }]);
});
