import { beforeEach, expect, test, vi } from "vitest";
import { checkPassword, hashPassword } from "./password.js";

// 진짜 계산은 느려서 500명을 시험하기 어렵다. 끝나는 때를 테스트가 정하는 가짜로 바꾼다.
const fake = vi.hoisted(() => ({ finish: [] as ((error?: Error) => void)[] }));
vi.mock("node:crypto", async (original) => ({
  ...(await original<typeof import("node:crypto")>()),
  scrypt: (_password: string, _salt: Buffer, _length: number, _options: object, done: (error: Error | null, key: Buffer) => void) => {
    fake.finish.push((error) => done(error ?? null, Buffer.alloc(32)));
  },
}));

const settle = () => new Promise((resolve) => setImmediate(resolve));
async function finishAll() {
  while (fake.finish.length) {
    fake.finish.shift()!();
    await settle();
  }
}
beforeEach(() => {
  fake.finish = [];
});

test("두 개까지만 함께 계산하고, 하나가 끝나면 다음 사람을 계산한다", async () => {
  const people = Array.from({ length: 5 }, () => hashPassword("correct horse"));
  await settle();
  expect(fake.finish).toHaveLength(2);
  fake.finish.shift()!();
  await settle();
  expect(fake.finish).toHaveLength(2);
  await finishAll();
  await expect(Promise.all(people)).resolves.toHaveLength(5);
});

test("500명까지 기다리게 하고, 넘으면 429를 답하고, 끝나면 다시 받는다", async () => {
  const people = Array.from({ length: 500 }, () => hashPassword("correct horse"));
  await expect(hashPassword("correct horse")).rejects.toMatchObject({ status: 429 });
  await expect(checkPassword("correct horse", null)).rejects.toMatchObject({ status: 429 });
  await finishAll();
  await expect(Promise.all(people)).resolves.toHaveLength(500);
  const again = hashPassword("correct horse");
  await finishAll();
  await expect(again).resolves.toMatch(/^scrypt:/);
});

test("계산이 실패해도 다음 사람은 계산한다", async () => {
  const people = Array.from({ length: 4 }, () => hashPassword("correct horse"));
  const results = Promise.allSettled(people);
  fake.finish.shift()!(new Error("계산 실패"));
  fake.finish.shift()!(new Error("계산 실패"));
  await settle();
  await finishAll();
  expect((await results).map(({ status }) => status)).toEqual(["rejected", "rejected", "fulfilled", "fulfilled"]);
});
