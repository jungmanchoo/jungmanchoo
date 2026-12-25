import { afterEach, expect, test, vi } from "vitest";
import { Conversations, Replaced } from "./conversations.js";
import { Limits } from "./limits.js";
import type { Message } from "./llm.js";

afterEach(() => { vi.useRealTimers(); });
const turn = (content: string): Message[] => [{ role: "user", content }];

test("먼저 온 말이 늦게 도착해도 나중에 온 말을 끊지 않는다", () => {
  const conversations = new Conversations();
  const [first, second] = [conversations.arrive(), conversations.arrive()];
  const newer = conversations.begin("a", "1", second);
  const older = conversations.begin("a", "1", first);
  expect(older.signal.reason).toBeInstanceOf(Replaced);
  expect(newer.signal.aborted).toBe(false);
  older.end(turn("늦게 온 말"));
  newer.end(turn("새 말"));
  expect(conversations.begin("a", "1", conversations.arrive()).conversation.turns).toEqual([turn("새 말")]);
});

test("대화가 너무 많으면 오래된 것부터 잊지만, 답하는 중인 대화는 두고 답도 끊지 않는다", () => {
  const conversations = new Conversations();
  const answering = conversations.begin("member:a", "answering", conversations.arrive());
  const idle = conversations.begin("member:a", "idle", conversations.arrive());
  idle.end(turn("쉬는 대화"));
  for (let at = 0; at < 1_000; at++) conversations.begin("guest", `${at}`, conversations.arrive()).end(turn("말"));
  expect(answering.signal.aborted).toBe(false);
  answering.end(turn("답하던 대화"));
  expect(conversations.begin("member:a", "answering", conversations.arrive()).conversation.turns).toEqual([turn("답하던 대화")]);
  expect(conversations.begin("member:a", "idle", conversations.arrive()).conversation.turns).toEqual([]);
});

test("두 시간 쉰 대화는 잊고, 긴 대화는 최근 것만 남긴다", () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  const conversations = new Conversations();
  for (let at = 0; at < 25; at++) {
    const { conversation, end } = conversations.begin("a", "1", conversations.arrive());
    conversation.known.push(...Array.from({ length: 10 }, (_, index) => `${at}-${index}`));
    end(turn(`${at}`));
  }
  const { conversation, end } = conversations.begin("a", "1", conversations.arrive());
  expect([conversation.turns.length, conversation.turns[0]]).toEqual([20, turn("5")]);
  expect([conversation.known.length, conversation.known.at(-1)]).toEqual([200, "24-9"]);
  end(null);
  vi.setSystemTime(Date.now() + 2 * 60 * 60 * 1_000 + 1);
  conversations.begin("b", "2", conversations.arrive());
  expect(conversations.begin("a", "1", conversations.arrive()).conversation.turns).toEqual([]);
});

test("한 곳에서 한꺼번에 10번, 1분에 60번까지만 받는다", () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  const limits = new Limits();
  const running = Array.from({ length: 10 }, () => limits.enter("a"));
  expect(running).not.toContain(null);
  expect(limits.enter("a")).toBeNull();
  expect(limits.enter("b")).not.toBeNull();
  running.forEach((leave) => leave!());
  for (let at = 10; at < 60; at++) limits.enter("a")!();
  expect(limits.enter("a")).toBeNull();
  vi.setSystemTime(Date.now() + 60_000);
  expect(limits.enter("a")).not.toBeNull();
  // IPv6는 앞의 네 묶음이 같으면 한 곳이다.
  for (let at = 0; at < 60; at++) limits.enter(`2001:db8::${at.toString(16)}`)!();
  expect(limits.enter("2001:db8:0:0:9:9:9:9")).toBeNull();
  expect(limits.enter("2001:db8:0:1::1")).not.toBeNull();
  expect(limits.enter("::1")).not.toBeNull();
});
