import { Logger } from "@nestjs/common";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { calling, samples, saying, serve, startClerk } from "./app.spec-util.js";
import type { ClerkEvent } from "./contract.js";
import type { Answer } from "./llm.js";

/* AI가 오류를 내거나 늦을 때: 규칙으로 분명한 말만 답하고, 나머지는 바로 답할 수 있는 단추를 준다. */

let clerk: Awaited<ReturnType<typeof startClerk>>;
let log: ReturnType<typeof vi.spyOn>;
beforeAll(async () => { clerk = await startClerk(); }, 30_000);
afterAll(() => clerk.stop());
beforeEach(() => { clerk.state.script = []; clerk.state.heard = []; clerk.state.dbIsDown = false; log = vi.spyOn(Logger.prototype, "error").mockImplementation(() => {}); });
afterEach(() => { vi.restoreAllMocks(); });

const down = () => new Error("401 sk-secret 검은색 바지");
const slacks = { path: "/products/slacks", productId: "slacks" };
const garment = (id: string) => samples.find((one) => one.id === id)!;
const saidIn = (events: ClerkEvent[]) => events.flatMap((event) => (event.type === "say" ? [event.text] : []));
const shownIn = (events: ClerkEvent[]) => events.flatMap((event) => (event.type === "products" ? event.productIds : []));
const labelsIn = (events: ClerkEvent[]) => events.flatMap((event) => (event.type === "offer" ? event.offers.map(({ label }) => label) : []));
const sorry = "지금은 자세히 답하기 어려워요. 아래 단추는 바로 답해 드릴 수 있어요.";
/** 분명한 첫 말은 AI를 부르지 않으므로(plain-first.spec.ts), 인사를 먼저 하고 이어서 말한다. */
const talkLater = async (text: string, options: Parameters<typeof clerk.talk>[1] = {}) => {
  const conversationId = crypto.randomUUID();
  const { script } = clerk.state;
  clerk.state.script = [saying("안녕하세요.")];
  await clerk.talk("안녕", { ...options, conversationId });
  clerk.state.heard.pop();
  clerk.state.script = script;
  return clerk.talk(text, { ...options, conversationId });
};

test("분명한 말은 규칙으로 찾거나 재고, 그렇다고 알린다", async () => {
  clerk.state.script = [down()];
  const found = await talkLater("검은색 바지", { who: "guest" });
  expect(found.map(({ type }) => type)).toEqual(["working", "say", "products", "done"]);
  expect(saidIn(found)).toEqual(["지금은 간단한 말만 알아들을 수 있어요. 검은색, 바지 조건으로 6벌 골라 왔어요."]);
  for (const id of shownIn(found)) expect(garment(id)).toMatchObject({ kind: "pants", colors: expect.arrayContaining(["black"]) });

  clerk.state.script = [down()];
  const measured = await talkLater("이거 저한테 맞아요?", { page: slacks });
  expect(saidIn(measured)).toEqual([expect.stringMatching(/^지금은 간단한 말만 알아들을 수 있어요\. M이 맞아요\./)]);
  expect(labelsIn(measured)).toContain("차콜 M 담기");

  clerk.state.script = [down()];
  const missed = await talkLater("1천원 이하 바지", { who: "guest" });
  expect(saidIn(missed)).toEqual(["지금은 간단한 말만 알아들을 수 있어요. 1,000원 이하, 바지 조건에 맞는 옷을 못 찾았어요. 조건을 하나만 바꿔 주시겠어요?"]);
  expect(missed.slice(-2)).toEqual([{ type: "notFound", conditions: ["1,000원 이하", "바지"] }, { type: "done" }]);
  expect(clerk.state.heard).toHaveLength(3);
});

test("분명하지 않은 말에는 답하기 어렵다고 하고, 준 단추는 AI 없이 모두 답한다", async () => {
  const conversationId = crypto.randomUUID();
  clerk.state.script = [down()];
  const home = await clerk.talk("셔츠 환불하고 싶어요", { conversationId });
  expect(home.map(({ type }) => type)).toEqual(["say", "offer", "done"]);
  expect(saidIn(home)).toEqual([sorry]);
  clerk.state.script = [down()];
  const product = await clerk.talk("이거 어때요?", { page: slacks, conversationId });
  expect(saidIn(product)).toEqual([sorry]);
  // 상품 화면에서는 "바지"가 보고 있는 바지일 수 있다.
  clerk.state.script = [down()];
  expect(saidIn(await clerk.talk("검은색 바지", { page: slacks }))).toEqual([sorry]);
  // DB에 없는 상품이면 상품에 대한 단추를 주지 않는다. 누르면 답할 수 없다.
  clerk.state.script = [down()];
  expect(labelsIn(await clerk.talk("이거 어때요?", { page: { path: "/products/gone", productId: "gone" } }))).toEqual(labelsIn(home));

  clerk.state.heard = [];
  expect([labelsIn(home).length, labelsIn(product).length]).toEqual([3, 3]);
  for (const label of labelsIn(home)) expect(saidIn(await clerk.talk(label))[0], label).toMatch(/골라 왔어요\. (짐작한 치수로 보면 )?(모두 )?(치수에 )?맞는 옷이에요\.$/);
  for (const label of labelsIn(product)) expect(saidIn(await clerk.talk(label, { page: slacks }))[0], label).not.toBe(sorry);
  expect(clerk.state.heard).toEqual([]);

  // 답하지 못한 말은 다음 대화에 남기지 않는다.
  clerk.state.script = [saying("네, 말씀하세요.")];
  await clerk.talk("이제 돼요?", { conversationId });
  expect(JSON.stringify(clerk.state.heard)).not.toMatch(/자세히 답하기 어려워요|환불하고/);
});

test("AI가 도구를 부른 뒤에 멈추면 거기까지 알아낸 것을 말한다", async () => {
  clerk.state.script = [calling(["read_product", { field: "reviews", about: "후기" }]), down()];
  const [, read] = await clerk.talk("후기 어때요?", { page: slacks });
  expect(read).toMatchObject({ type: "say", text: "후기는 이렇게 적혀 있어요.", basis: { label: "후기", value: expect.stringContaining("허리는 딱 맞는데") } });
  clerk.state.script = [calling(["find_clothes", { kinds: ["pants"], maxPrice: 10, rest: "편한" }]), down()];
  expect(saidIn(await clerk.talk("10원짜리 편한 바지"))).toEqual(["10원 이하, 바지 조건에 맞는 옷을 못 찾았어요. 조건을 하나만 바꿔 주시겠어요?"]);
});

test("10초가 지나면 분명한 말만 규칙으로 답하고, 나머지는 더 기다린다", async () => {
  const { timeout } = AbortSignal;
  const limit = new AbortController();
  const waits = vi.spyOn(AbortSignal, "timeout").mockImplementation((ms) => (ms === 10_000 ? limit.signal : timeout.call(AbortSignal, ms)));
  const slow = (_: unknown, signal: AbortSignal) => new Promise<Answer>((_, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    limit.abort(new DOMException("시간이 다 됨", "TimeoutError"));
  });
  clerk.state.script = [slow];
  const events = await talkLater("검은색 바지", { who: "guest" });
  expect(saidIn(events)).toEqual(["지금은 간단한 말만 알아들을 수 있어요. 검은색, 바지 조건으로 6벌 골라 왔어요."]);

  waits.mockClear();
  clerk.state.script = [saying("환불은 주문 내역에서 하실 수 있어요.")];
  await clerk.talk("셔츠 환불하고 싶어요");
  expect(waits).not.toHaveBeenCalledWith(10_000);
});

test("로그에는 손님의 말도, 오류의 글도 남기지 않는다", async () => {
  clerk.state.script = [Object.assign(down(), { status: 401 })];
  await talkLater("검은색 바지");
  expect(log.mock.calls.map((call: unknown[]) => call[0])).toEqual(["AI 없이 답함: Error 401"]);
});

test("DB가 멈추면 규칙으로도 답하지 못하므로 오류로 끝낸다", async () => {
  clerk.state.script = [async () => { clerk.state.dbIsDown = true; throw down(); }];
  expect((await talkLater("검은색 바지")).at(-1)).toMatchObject({ type: "error", code: "CLERK_FAILED" });
});

test("사진을 읽는 AI가 멈추면 글로 말해 달라고 한다", async () => {
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(20)]);
  const { origin, server } = await serve((_, response) => response.end(png));
  clerk.imageOrigins.push(origin);
  clerk.state.seeing = down();
  for (const text of ["", "청바지"]) expect(saidIn(await clerk.talk(text, { imageUrls: [`${origin}/a.png`] })), text).toEqual(["사진을 읽지 못했어요. 찾는 옷을 글로 말해 주세요."]);
  expect(clerk.state.heard).toEqual([]);
  // 사진과 함께 온 말은 분명해 보여도 규칙으로 답하지 않는다. 사진을 못 본 답이 된다.
  clerk.state.seeing = "검정 슬랙스";
  for (const text of ["청바지", "검정 아우터 추천해 줘"]) {
    clerk.state.script = [down()];
    expect(saidIn(await clerk.talk(text, { imageUrls: [`${origin}/a.png`] })), text).toEqual([sorry]);
  }
  server.close();
});
