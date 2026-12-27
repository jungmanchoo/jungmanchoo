import { Logger } from "@nestjs/common";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { calling, saying, startClerk } from "./app.spec-util.js";

/* 답 하나마다 걸린 시간을 한 줄 남긴다. 손님의 말, 치수, 번호, 쿠키는 남기지 않는다. */

let clerk: Awaited<ReturnType<typeof startClerk>>;
let log: ReturnType<typeof vi.spyOn>;
beforeAll(async () => { clerk = await startClerk(); }, 30_000);
afterAll(() => clerk.stop());
beforeEach(() => {
  clerk.state.script = []; clerk.state.dbIsDown = false;
  log = vi.spyOn(Logger.prototype, "log").mockImplementation(() => {});
  vi.spyOn(Logger.prototype, "error").mockImplementation(() => {});
});
afterEach(() => { vi.restoreAllMocks(); });

const lines = () => log.mock.calls.map((call: unknown[]) => String(call[0]));
const down = () => new Error("AI가 멈춤");
const time = "\\d+\\.\\d초";

test("어떻게 답했는지, 첫 말과 끝까지 걸린 시간, AI를 부른 횟수, 어떻게 끝났는지를 한 줄로 남긴다", async () => {
  const conversationId = crypto.randomUUID();
  await clerk.talk("소개팅 때 입을 바지");
  await clerk.talk("검은색 바지");
  clerk.state.script = [calling(["find_clothes", { kinds: ["pants"], colors: ["black"], maxPrice: 1 }]), calling(["find_clothes", { kinds: ["pants"] }])];
  await clerk.talk("편한 바지 있을까요", { conversationId });
  clerk.state.script = [down()];
  await clerk.talk("검은색 바지", { conversationId });
  clerk.state.script = [down()];
  await clerk.talk("셔츠 환불하고 싶어요");
  expect(lines()).toEqual([
    expect.stringMatching(new RegExp(`^답함: 단추, 첫 말 ${time}, 끝 ${time}, AI 0번, done$`)),
    expect.stringMatching(new RegExp(`^답함: 규칙, 첫 말 ${time}, 끝 ${time}, AI 0번, done$`)),
    expect.stringMatching(new RegExp(`^답함: AI, 첫 말 ${time}, 끝 ${time}, AI 2번, done$`)),
    expect.stringMatching(new RegExp(`^답함: AI 대신 규칙, 첫 말 ${time}, 끝 ${time}, AI 1번, done$`)),
    expect.stringMatching(new RegExp(`^답함: AI 대신 규칙, 첫 말 ${time}, 끝 ${time}, AI 1번, done$`)),
  ]);
});

test("오류로 끝나거나 손님이 끊은 답도 남긴다", async () => {
  clerk.state.script = [async () => { clerk.state.dbIsDown = true; return calling(["find_clothes", {}]); }];
  await clerk.talk("편한 바지 있을까요");
  expect(lines()).toEqual([expect.stringMatching(new RegExp(`^답함: AI, 첫 말 없음, 끝 ${time}, AI 1번, CLERK_FAILED$`))]);

  clerk.state.dbIsDown = false;
  const leaving = new AbortController();
  clerk.state.script = [() => { leaving.abort(); return new Promise(() => {}); }];
  const body = { conversationId: crypto.randomUUID(), text: "편한 바지 있을까요", imageUrls: [], page: { path: "/", visibleProductIds: [] } };
  await clerk.send(body, { signal: leaving.signal }).then((response) => response.text()).catch(() => {});
  await vi.waitFor(() => expect(lines()).toHaveLength(2));
  expect(lines()[1]).toMatch(new RegExp(`^답함: AI, 첫 말 없음, 끝 ${time}, AI 1번, 끊김$`));
});

test("손님의 말, 치수, 번호, 쿠키는 남지 않는다", async () => {
  clerk.state.script = [saying("네, 말씀하세요."), calling(["measure_size", {}])];
  await clerk.talk("비밀표시 7788");
  await clerk.talk("비밀표시 이거 커요?", { page: { path: "/products/slacks", productId: "slacks" } });
  expect(lines()).toHaveLength(2);
  for (const secret of ["비밀표시", "7788", "176", "7b1f6c0e", "who=body", "slacks"]) expect(lines().join("\n")).not.toContain(secret);
});
