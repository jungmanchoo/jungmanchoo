import { expect, test } from "vitest";
import { Clerk } from "./agent.js";
import { samples, saying } from "./app.spec-util.js";
import type { ClerkEvent } from "./contract.js";
import type { Shopper } from "./shopper.js";
import { exampleShoppers } from "./shopper-examples.js";

const slacks = samples.find(({ id }) => id === "slacks")!;

/** 슬랙스를 보고 있는 손님에게 AI가 도구를 부르지 않고 words라고 답했을 때(null이면 AI가 멈췄을 때) 화면에 가는 것. 가게에 다른 옷은 없다. */
async function heard(text: string, words: string | null, personalized: boolean) {
  const clerk = new Clerk({ chat: async () => { if (words === null) throw new Error("멈춤"); return saying(words); }, see: async () => "" }, { find: async () => [], byIds: async () => [slacks], storedMeaning: async () => null }, []);
  const shopper: Shopper = { kind: "member", id: "body", personalized, taste: null, sex: "male", bodyProfile: exampleShoppers.body.body.bodyProfile as Extract<Shopper, { kind: "member" }>["bodyProfile"] };
  const page = { path: "/products/slacks", productId: "slacks", visibleProductIds: [] };
  const events: ClerkEvent[] = [];
  await clerk.answer({ conversationId: crypto.randomUUID(), text, imageUrls: [], page }, shopper, { turns: [], shownIds: [], known: [] }, new AbortController().signal, (event) => { events.push(event); });
  return events;
}
const madeUp = "M이 딱 맞으실 거예요.";
const measured = { type: "say", text: expect.stringContaining("M이 맞아요. 허리가 딱 맞고") };

test("맞춤 추천을 끈 손님: 묻지 않았으면 지어낸 사이즈만 빼고 치수로 재지 않는다", async () => {
  expect(await heard("이 바지 어때요?", `${madeUp} 앞주름이 있어서 단정해 보여요.`, false)).toEqual([{ type: "say", text: "앞주름이 있어서 단정해 보여요." }]);
  expect(await heard("이 바지 어때요?", madeUp, false)).toEqual([
    { type: "say", text: "사이즈가 궁금하시면 바로 재 드릴게요." },
    { type: "offer", offers: [{ kind: "say", label: "저한테 맞아요?" }] },
  ]);
});

test("단추로 찾은 옷이 없으면 AI가 이어받고, AI도 멈췄으면 못 찾았다고 말한다", async () => {
  const working = { type: "working", text: "옷을 찾아보고 있어요" };
  const notFound = { type: "notFound", conditions: ["검은색", "아우터"] };
  expect(await heard("검정 아우터 추천해 줘", "검정 아우터는 없어요. 남색도 괜찮으세요?", true)).toEqual([working, { type: "say", text: "검정 아우터는 없어요. 남색도 괜찮으세요?" }, notFound]);
  expect(await heard("검정 아우터 추천해 줘", null, true)).toEqual([working, { type: "say", text: "검은색, 아우터 조건에 맞는 옷을 못 찾았어요. 조건을 하나만 바꿔 주시겠어요?" }, notFound]);
  expect(await heard("비슷한 옷 보여 줘", null, true)).toEqual([working, { type: "say", text: "비슷한 옷을 못 찾았어요." }]);
});

test("맞춤 추천을 끈 손님도 직접 물으면 재고, 켠 손님은 묻지 않아도 잰다", async () => {
  for (const text of ["저한테 맞아요?", "이거 저한테 잘 맞을까요?", "나한테 맞나?", "이거 제 몸에 클까요?", "무슨 사이즈 사야 돼요?"]) expect(await heard(text, madeUp, false), text).toContainEqual(expect.objectContaining(measured));
  expect(await heard("이 바지 어때요?", madeUp, true)).toContainEqual(expect.objectContaining(measured));
});
