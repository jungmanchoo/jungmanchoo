import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { calling, garment, saidIn, saying, shownIn, startClerk, typesOf } from "./app.spec-util.js";
import type { Conversation } from "./conversations.js";
import { smallTalk } from "./fixed.js";
import { judgedByPeople, notStatedQuestions, notTastes, outfitQuestions, searchQuestions, sizeQuestions, tasteQuestions, twoWishes } from "./score/questions.js";
import { reviewCall } from "./search/known.js";

/* 후기에 어떤 말이 있는지 묻는 말과 인사는 AI를 부르지 않는다. 가짜 AI는 할 답(script)이 없으면 오류를 낸다. */

let clerk: Awaited<ReturnType<typeof startClerk>>;
beforeAll(async () => { clerk = await startClerk(); }, 30_000);
afterAll(() => clerk.stop());
beforeEach(() => { clerk.state.script = []; clerk.state.heard = []; });

const slacks = { path: "/products/slacks", productId: "slacks" };
const first: Conversation = { turns: [], shownIds: [], known: [] };
const reviewed = (text: string) => reviewCall(text, garment("slacks"), first);

test("후기에 물은 말이 있으면 그 줄을 두 줄까지 그대로 보여 준다", async () => {
  const lines = garment("slacks").facts.reviews!.split("\n");
  for (const text of ["후기에 길다는 말 있어요?", "길다는 후기 있나요?", "이 바지 리뷰에 기장 얘기 있어요?"]) {
    const events = await clerk.talk(text, { page: slacks });
    expect(typesOf(events), text).toEqual(["working", "say", "done"]);
    // 가운데 줄에는 길이 이야기가 없다.
    expect(events[1], text).toEqual({ type: "say", text: "후기는 이렇게 적혀 있어요.", basis: { label: "후기", value: `${lines[0]} / ${lines[2]}` } });
  }
  expect(await clerk.talk("얇다는 말 후기에 있어요?", { page: slacks })).toContainEqual({ type: "say", text: "후기는 이렇게 적혀 있어요.", basis: { label: "후기", value: lines[2] } });
  await clerk.memory.query("update search_products set facts = facts || $1 where id = 'corduroy'", [{ reviews: "S, 160cm: 길어요.\nM, 170cm: 길었어요.\nL, 180cm: 짧아요." }]);
  expect(await clerk.talk("후기에 길다는 말 있어요?", { page: { path: "/products/corduroy", productId: "corduroy" } })).toContainEqual(expect.objectContaining({ basis: { label: "후기", value: "S, 160cm: 길어요. / M, 170cm: 길었어요." } }));
  expect(clerk.state.heard).toEqual([]);
});

test("후기는 있는데 물은 이야기가 없으면 없다고 하고, 후기가 없으면 적혀 있지 않다고 한다", async () => {
  const events = await clerk.talk("후기에 보풀 생긴다는 말 있어요?", { page: slacks });
  expect(events.slice(1)).toEqual([{ type: "say", text: "후기에 그 이야기는 없어요." }, { type: "done" }]);
  await clerk.memory.query("update search_products set facts = facts - 'reviews' where id = 'oxford'", []);
  expect(saidIn(await clerk.talk("후기에 길다는 말 있어요?", { page: { path: "/products/oxford", productId: "oxford" } }))[0]).toContain("후기는 상품 정보에 적혀 있지 않아요");
  expect(clerk.state.heard).toEqual([]);
});

test("후기에 적힌 여러 꼴을 알아보고, 물은 쪽의 말을 먼저 보여 준다", async () => {
  const quoted = async (text: string, ...reviews: string[]) => {
    await clerk.memory.query("update search_products set facts = facts || $1 where id = 'corduroy'", [{ reviews: reviews.join("\n") }]);
    const said = (await clerk.talk(text, { page: { path: "/products/corduroy", productId: "corduroy" } })).find((event) => event.type === "say");
    return said?.type === "say" ? said.basis?.value ?? said.text : null;
  };
  const [long, big, small] = ["후기에 길다는 말 있어요?", "후기에 크다는 말 있어요?", "후기에 작다는 말 있어요?"];
  for (const review of ["길게 나왔어요", "길더라고요", "좀 긴데 예뻐요", "소매가 긴 편", "바지가길어요"]) expect(await quoted(long, review), review).toBe(review);
  for (const review of ["크더라고요", "큰편이에요", "저한테 커서 바꿨어요"]) expect(await quoted(big, review), review).toBe(review);
  for (const review of ["작더라고요", "좀 작네요"]) expect(await quoted(small, review), review).toBe(review);
  // 다른 낱말 속에 든 글자는 그 이야기가 아니다.
  expect(await quoted(long, "보풀이 생긴 적 없어요", "안긴 느낌이에요")).toBe("후기에 그 이야기는 없어요.");
  expect(await quoted(big, "체크 무늬가 예뻐요", "크림색이 예뻐요", "작년에도 샀어요", "입기 시작했어요")).toBe("후기에 그 이야기는 없어요.");
  const both = ["짧아요", "기장이 짧네요", "저한테는 길어요"];
  expect(await quoted(long, ...both)).toBe("저한테는 길어요 / 짧아요");
  expect(await quoted("후기에 짧다는 말 있어요?", ...both)).toBe("짧아요 / 기장이 짧네요");
  expect(await quoted("후기에 기장 얘기 있어요?", ...both)).toBe("짧아요 / 기장이 짧네요");
  expect(clerk.state.heard).toEqual([]);
});

test("후기 질문은 주제 하나를 분명히 물을 때만 고른다", () => {
  const clear: [text: string, about: string][] = [
    ["후기에 길다는 말 있어요?", "길이"], ["짧다는 후기 있어요?", "길이"], ["후기 중에 길이가 길다는 말 있나요?", "길이"], ["후기에 작다는 사람 있어요?", "크기"], ["크다는 리뷰 많아요?", "크기"],
    ["후기에 사이즈 얘기 있어요?", "크기"], ["두껍다는 말 있는 후기 있어요?", "두께"], ["후기에 따뜻하다는 말 있어요?", "보온"], ["비친다는 후기 있어요?", "비침"], ["후기에 늘어난다는 말 있어요?", "신축성"],
    ["후기에 세탁 이야기 있어요?", "세탁"], ["까끌거린다는 후기 있어요?", "촉감"], ["후기에 무겁다는 말 있어요?", "무게"], ["보풀 생긴다는 후기 있어요?", "보풀"], ["구김 간다는 후기 있어요?", "구김"],
    ["후기에 냄새 난다는 말 있어요?", "냄새"], ["허리 얘기 있는 후기 보여 줘", "허리"], ["이 옷 후기에 길다는 말 있어요", "길이"],
  ];
  for (const [text, about] of clear) expect(reviewed(text), text).toEqual({ name: "read_product", args: { field: "reviews", about }, byRules: true });
  const unclear = [
    // 통틀어 묻는 말은 AI가 간추린다.
    "후기 어때요?", "후기 보여 줘", "리뷰 있어요?", "후기 좋아요?", "후기", "리뷰 요약해 줘",
    "후기에 길고 얇다는 말 있어요?", "허리 크다는 후기 있어요?", "후기에 안 길다는 말 있어요?", "길지 않다는 후기 있어요?", "후기에 저처럼 작은 사람 있어요?", "작은 사람 후기 있어요?", "키 작은 분 후기 있어요?",
    "이 셔츠 후기에 길다는 말 있어요?", "그거 후기에 길다는 말 있어요?", "다른 바지 후기에 길다는 말 있어요?", "후기에 길다는 말 있으면 짧은 바지 보여 줘", "후기 좋은 바지 보여 줘", "후기에 길다는 말 있는데 저한테 맞아요?",
    "길다는 말 있어요?", "길이가 길어요?", "후기 쓰면 적립금 줘요?", "후기는 어디서 써요?", "후기에 단추 떨어진다는 말 있어요?", "후기에 길다고 쓸게요", "후기 많은 옷", "후기에 비싸다는 말 있어요?", "",
  ];
  expect(unclear.filter(reviewed)).toEqual([]);
  const others = [...searchQuestions, ...sizeQuestions, ...outfitQuestions, ...tasteQuestions, ...notTastes, ...twoWishes, ...judgedByPeople, ...notStatedQuestions].map((one) => (typeof one === "string" ? one : one.text));
  expect(others.filter((text) => reviewed(text) || smallTalk(text))).toEqual([]);
});

test("이어지는 말이면 어느 옷의 후기인지 분명할 때만 답한다", () => {
  const talked = (...calls: Parameters<typeof calling>): Conversation => ({ ...first, turns: [[{ role: "user", content: "음" }, calling(...calls), saying("네.")]] });
  const text = "후기에 길다는 말 있어요?";
  expect(reviewCall(text, garment("slacks"), talked(["find_clothes", {}]))).toBeNull();
  expect(reviewCall(text, garment("slacks"), talked(["read_product", { field: "material", about: "소재" }]))).not.toBeNull();
  expect(reviewCall(`이거 ${text}`, garment("slacks"), talked(["find_clothes", {}]))).not.toBeNull();
});

test("인사, 고맙다는 말, 누구냐는 물음에는 AI 없이 답한다", async () => {
  const cases: [texts: string[], reply: string][] = [
    [["안녕", "안녕하세요", "안녕하세요!!", "안녕하세요~ ㅎㅎ", "껄룩아 안녕", "하이", "반가워요", "Hello"], "안녕하세요. 찾는 옷이나 궁금한 점을 말씀해 주세요."],
    [["고마워요", "고마워 껄룩아", "감사합니다.", "정말 고마워요 ㅎㅎ", "땡큐"], "별말씀을요. 더 찾는 옷이 있으면 말씀해 주세요."],
    [["누구세요?", "넌 누구야?", "이름이 뭐예요?", "껄룩이가 누구예요?"], "저는 떼껄룩의 AI 점원 껄룩이예요. 옷을 찾고, 맞는 사이즈를 재 드려요."],
  ];
  for (const [texts, reply] of cases) for (const text of texts) expect(await clerk.talk(text), text).toEqual([{ type: "say", text: reply }, { type: "done" }]);
  expect(await clerk.talk("고마워요", { page: slacks, who: "guest" })).toHaveLength(2);
  expect(clerk.state.heard).toEqual([]);
});

test("인사에 다른 말이 섞였거나 옷과 관계없는 부탁이면 AI가 답한다", async () => {
  const others = [
    "안녕하세요 검은색 바지 있어요?", "안녕 못해요", "안녕히 계세요", "고마운데 다른 거 보여 줘", "고맙지만 됐어요", "고마워요 근데 환불돼요?", "감사 선물", "누구 옷이에요?", "누구한테 어울려요?", "이거 만든 사람 누구예요?",
    "이 브랜드 이름이 뭐예요?", "이 옷 이름이 뭐예요?", "모델 누구예요?", "하이웨스트", "하이넥", "네", "아니요", "ㅎㅎ", "?", "", "껄룩아", "오늘 날씨 어때요?", "농담 해 줘",
  ];
  expect(others.filter(smallTalk)).toEqual([]);
  clerk.state.script = [saying("저는 옷 이야기만 할 수 있어요.")];
  expect(saidIn(await clerk.talk("오늘 날씨 어때요?"))).toEqual(["저는 옷 이야기만 할 수 있어요."]);
  expect(clerk.state.heard).toHaveLength(1);
});

test("인사 다음에 한 말도 첫 말처럼 알아듣고, 대화 중의 인사는 앞의 이야기를 끊지 않는다", async () => {
  const conversationId = crypto.randomUUID();
  await clerk.talk("안녕하세요", { conversationId });
  const found = await clerk.talk("검은색 바지", { conversationId });
  expect(shownIn(found).length).toBeGreaterThan(0);
  expect(clerk.state.heard).toEqual([]);

  const next = crypto.randomUUID();
  await clerk.talk("이거 소재 뭐예요?", { page: slacks, conversationId: next });
  await clerk.talk("고마워요", { page: slacks, conversationId: next });
  expect(saidIn(await clerk.talk("후기에 길다는 말 있어요?", { page: slacks, conversationId: next }))).toEqual(["후기는 이렇게 적혀 있어요."]);
  expect(clerk.state.heard).toEqual([]);
});

test("사진과 함께 온 인사는 사진을 먼저 본다", async () => {
  expect(typesOf(await clerk.talk("안녕하세요", { imageUrls: ["https://photo.example/a.jpg"] }))[0]).toBe("working");
});
