import { Logger } from "@nestjs/common";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { calling, samples, saying, startClerk } from "./app.spec-util.js";
import type { ClerkEvent } from "./contract.js";

/* 대화의 첫 말이 규칙만으로도 분명하면 AI를 부르지 않는다. 가짜 AI는 할 답(script)이 없으면 오류를 낸다. */

let clerk: Awaited<ReturnType<typeof startClerk>>;
beforeAll(async () => { clerk = await startClerk(); }, 30_000);
afterAll(() => clerk.stop());
beforeEach(() => { clerk.state.script = []; clerk.state.heard = []; });
afterEach(() => { vi.restoreAllMocks(); });

const garment = (id: string) => samples.find((one) => one.id === id)!;
const saidIn = (events: ClerkEvent[]) => events.flatMap((event) => (event.type === "say" ? [event.text] : []));
const shownIn = (events: ClerkEvent[]) => events.flatMap((event) => (event.type === "products" ? event.productIds : []));

test("분명한 첫 말은 AI 없이 답하고, AI가 멈췄다고 하지 않는다", async () => {
  const found = await clerk.talk("검은색 바지", { who: "guest" });
  expect(found.map(({ type }) => type)).toEqual(["working", "say", "products", "done"]);
  expect(saidIn(found)).toEqual(["검은색, 바지 조건으로 6벌 골라 왔어요."]);
  for (const id of shownIn(found)) expect(garment(id)).toMatchObject({ kind: "pants", colors: expect.arrayContaining(["black"]) });

  const measured = await clerk.talk("이거 저한테 맞아요?", { page: { path: "/products/slacks", productId: "slacks" } });
  expect(saidIn(measured)).toEqual([expect.stringMatching(/^M이 맞아요\./)]);
  expect(clerk.state.heard).toEqual([]);
});

test("이어지는 말은 분명해 보여도 AI가 앞의 대화를 보고 답한다", async () => {
  const conversationId = crypto.randomUUID();
  const first = await clerk.talk("검은색 바지", { who: "guest", conversationId });
  clerk.state.script = [calling(["find_clothes", { among: "previous", cheapestFirst: true }])];
  const cheaper = await clerk.talk("그중에 더 싼 거", { who: "guest", conversationId });
  expect([...shownIn(cheaper)].sort()).toEqual([...shownIn(first)].sort());

  clerk.state.script = [calling(["find_clothes", { kinds: ["skirt"], colors: ["black"] }])];
  expect(saidIn(await clerk.talk("치마", { who: "guest", conversationId }))[0]).toContain("검은색, 스커트 조건으로");
  expect(clerk.state.heard).toHaveLength(2);
});

test("맞는 옷이 없으면 AI가 이어받는다", async () => {
  clerk.state.script = [calling(["find_clothes", { types: ["코트"] }])];
  const events = await clerk.talk("보라색 코트", { who: "guest" });
  expect(saidIn(events)).toEqual([expect.stringMatching(/^말씀하신 조건에 맞는 옷이 없어서 조건을 바꿔 찾았어요\. 코트 조건으로 \d벌 골라 왔어요\.$/)]);
  expect(clerk.state.heard).toHaveLength(1);
  expect(JSON.stringify(clerk.state.heard[0])).toContain("보라색 코트");

  // AI도 멈췄으면 못 찾았다고 하고, 그때는 간단한 말만 알아듣는다고 알린다.
  vi.spyOn(Logger.prototype, "error").mockImplementation(() => {});
  clerk.state.script = [new Error("AI가 멈춤")];
  expect(saidIn(await clerk.talk("보라색 코트", { who: "guest" }))).toEqual(["지금은 간단한 말만 알아들을 수 있어요. 보라색, 코트 조건에 맞는 옷을 못 찾았어요. 조건을 하나만 바꿔 주시겠어요?"]);
});

test("분명하지 않은 첫 말은 AI가 답한다", async () => {
  for (const text of ["셔츠 환불하고 싶어요", "바지 말고 치마 보여 줘", "소개팅 때 입을 바지, 5만 원 안쪽"]) {
    clerk.state.heard = [];
    clerk.state.script = [saying("네, 도와드릴게요.")];
    await clerk.talk(text, { who: "guest" });
    expect(clerk.state.heard, text).toHaveLength(1);
  }
});
