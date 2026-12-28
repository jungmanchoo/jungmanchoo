import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { calling, garment, saidIn, saying, shownIn, startClerk, typesOf } from "./app.spec-util.js";
import { notStatedQuestions } from "./score/questions.js";

/* 아는 말만으로 된 상품 질문, 사이즈 질문, 다른 이름으로 찾는 첫 말은 AI를 부르지 않는다. 가짜 AI는 할 답(script)이 없으면 오류를 낸다. */

let clerk: Awaited<ReturnType<typeof startClerk>>;
beforeAll(async () => { clerk = await startClerk(); }, 30_000);
afterAll(() => clerk.stop());
beforeEach(() => { clerk.state.script = []; clerk.state.heard = []; });

const slacks = { path: "/products/slacks", productId: "slacks" };
/** AI에게 물었는지. 물었으면 AI의 답이 그대로 나온다. */
const asksAi = async (text: string, options: Parameters<typeof clerk.talk>[1] = { page: slacks }) => {
  clerk.state.script = [saying("네, 말씀하세요.")];
  const before = clerk.state.heard.length;
  await clerk.talk(text, options);
  return clerk.state.heard.length > before;
};

test("다른 이름으로 찾는 첫 말은 AI 없이 찾는다", async () => {
  for (const text of ["후리스", "뽀글이 자켓", "떡볶이 코트", "면 바지 남자"]) {
    const events = await clerk.talk(text, { who: "guest" });
    expect(typesOf(events), text).toEqual(["working", "say", "products", "done"]);
    expect(saidIn(events)[0], text).toContain("말씀하신 것에 가까운 옷으로 6벌");
  }
  for (const id of shownIn(await clerk.talk("떡볶이 코트", { who: "guest" }))) expect(garment(id).type).toBe("코트");
  expect(clerk.state.heard).toEqual([]);
  // 맞춤 추천을 끈 손님에게는 치수를 견주지 않는다.
  expect(saidIn(await clerk.talk("골덴 바지", { who: "private" }))[0]).not.toContain("맞");
  // 상품 화면이나 이어지는 말에서는 AI가 먼저다.
  expect(await asksAi("후리스")).toBe(true);
  const conversationId = crypto.randomUUID();
  await clerk.talk("후리스", { who: "guest", conversationId });
  expect(await asksAi("골덴 바지", { who: "guest", conversationId })).toBe(true);
});

test("쓸 곳을 말한 첫 말도 AI 없이 찾는다", async () => {
  for (const text of ["등산 바지", "면접 때 입을 바지", "비 오는 날 입을 겉옷"]) expect(typesOf(await clerk.talk(text, { who: "guest" })), text).toEqual(["working", "say", "products", "done"]);
  expect(clerk.state.heard).toEqual([]);
});

test("상품 정보에 없는 것을 물으면 AI 없이 없다고 하고 판매자에게 묻게 한다", async () => {
  for (const text of notStatedQuestions) {
    const events = await clerk.talk(text, { page: slacks });
    expect(typesOf(events), text).toEqual(["working", "say", "offer", "done"]);
    expect(saidIn(events)[0], text).toContain("적혀 있지 않아요");
    expect(events[2], text).toMatchObject({ offers: [{ kind: "askSeller", question: text }] });
  }
  expect(clerk.state.heard).toEqual([]);
});

test("적힌 정보는 AI 없이 그대로 말하고, 긴 정보는 AI가 간추린다", async () => {
  const facts = { material: "면 100%", thickness: "보통", stretch: "있음", lining: "없음", waistBanding: "있음", washing: "손세탁", other: "원산지는 한국이에요." };
  await clerk.memory.query("update search_products set facts = $1 where id = 'oxford'", [facts]);
  const page = { path: "/products/oxford", productId: "oxford" };
  const cases = [["소재 뭐예요?", facts.material], ["두께 어때요?", ""], ["이거 두꺼워요?", facts.thickness], ["스판 있어요?", facts.stretch], ["안감 있어요?", facts.lining], ["밴딩 있어요?", facts.waistBanding], ["세탁 어떻게 해요?", facts.washing]];
  for (const [text, value] of cases) {
    if (!value) { expect(await asksAi(text!, { page }), text).toBe(true); continue; }
    expect(saidIn(await clerk.talk(text!, { page }))[0], text).toContain(`'${value}'`);
  }
  // "그 밖의 정보"는 간추려야 해서, 코드가 읽고 AI가 말한다.
  clerk.state.heard = [];
  clerk.state.script = [saying("한국에서 만들었어요.")];
  expect(saidIn(await clerk.talk("원산지가 어디예요?", { page }))).toEqual(["한국에서 만들었어요."]);
  expect(JSON.stringify(clerk.state.heard[0])).toContain(facts.other);
});

test("이어지는 질문은 어느 옷인지 분명할 때만 AI 없이 답한다", async () => {
  const conversationId = crypto.randomUUID();
  const options = { page: slacks, conversationId };
  await clerk.talk("검은색 바지", { conversationId });
  expect(await asksAi("소재 뭐예요?", options)).toBe(true);
  expect(saidIn(await clerk.talk("이거 소재 뭐예요?", options))[0]).toContain("폴리에스터");
  expect(saidIn(await clerk.talk("두께는요?", options))[0]).toContain("적혀 있지 않아요");
  expect(saidIn(await clerk.talk("M 사면 돼요?", options))[0]).toMatch(/^M이 맞아요\./);
  expect(saidIn(await clerk.talk("세탁은요?", options))[0]).toContain("적혀 있지 않아요");
  // AI가 쓴 인자가 JSON이 아니었어도 그대로 남는다.
  clerk.state.script = [calling(["read_product", "{oops"]), saying("다시 말씀해 주세요.")];
  await clerk.talk("음", options);
  expect(await asksAi("소재 뭐예요?", options)).toBe(true);
});

test("없는 사이즈, 남의 옷, 주문한 것, 다른 옷을 묻는 말은 AI가 답한다", async () => {
  for (const text of ["XXL 사면 돼요?", "이 셔츠 소재 뭐예요?", "환불 어떻게 해요?", "두꺼운 거 있어요?"]) expect(await asksAi(text), text).toBe(true);
  const conversationId = crypto.randomUUID();
  await asksAi("아빠 생신 선물 찾아요", { page: slacks, conversationId });
  expect(await asksAi("이거 저한테 맞아요?", { page: slacks, conversationId })).toBe(true);
});
