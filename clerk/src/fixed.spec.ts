import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { calling, samples, startClerk } from "./app.spec-util.js";
import type { ClerkEvent } from "./contract.js";
import { fixedCall } from "./fixed.js";
import { readShopper } from "./shopper.js";
import { exampleShoppers } from "./shopper-examples.js";

/* 글이 정해진 단추는 AI를 부르지 않고 답한다. 가짜 AI는 할 답(script)이 없으면 오류를 낸다. */

let clerk: Awaited<ReturnType<typeof startClerk>>;
beforeAll(async () => { clerk = await startClerk(); }, 30_000);
afterAll(() => clerk.stop());
beforeEach(() => { clerk.state.script = []; clerk.state.heard = []; });

const slacks = { path: "/products/slacks", productId: "slacks" };
const garment = (id: string) => samples.find((one) => one.id === id)!;
const saidIn = (events: ClerkEvent[]) => events.flatMap((event) => (event.type === "say" ? [event.text] : []));
const shownIn = (events: ClerkEvent[]) => events.flatMap((event) => (event.type === "products" ? event.productIds : []));
const member = readShopper(exampleShoppers.body);

const read = (file: string) => readFileSync(new URL(file, import.meta.url), "utf8");
const inQuotes = (code = "") => [...code.matchAll(/"([^"]+)"/g)].map(([, words]) => words!);
const sayLabels = (code: string) => [...code.matchAll(/kind: "say", label: "([^"]+)"/g)].map(([, label]) => label!);
const practice = read("../../web/src/features/clerk/practice-agent.ts");
const starters = inQuotes(practice.match(/export function starters[\s\S]*?const words = ([^;]+);/)?.[1]).filter((words) => words !== "/products/");
const examples = inQuotes(read("../../web/src/features/clerk/product-clerk.tsx").match(/const examples = \[([^\]]+)\]/)?.[1]);
/** "다른 옷도 보여 줘"는 화면의 연습용 껄룩이만 주는 단추라 이 서버에는 오지 않는다. */
const offered = [...sayLabels(practice).filter((label) => label !== "다른 옷도 보여 줘"), ...sayLabels(read("./agent.ts")), ...sayLabels(read("./tools.ts"))];

test("화면과 서버가 주는 단추의 글을 모두 안다", () => {
  // 화면의 코드가 바뀌어 글을 못 읽으면, 빈 목록으로 통과하지 않고 여기서 실패한다.
  expect([starters.length, examples.length, offered.length]).toEqual([6, 6, 3]);
  for (const label of [...starters, ...examples, ...offered]) expect(fixedCall(label, garment("slacks"), member), label).not.toBeNull();
});

test("글 전체가 같을 때만, 상품에 대한 말은 상품을 보고 있을 때만 고른다", () => {
  expect(fixedCall("  저한테   맞아요?! ", garment("slacks"), member)).toMatchObject({ name: "measure_size" });
  for (const text of ["저한테 맞아요? 소재는요?", "이거 말고 비슷한 옷 보여 줘", "소개팅 때 입을 바지 말고 치마", "constructor", ""]) expect(fixedCall(text, garment("slacks"), member), text).toBeNull();
  expect(fixedCall("저한테 맞아요?", undefined, member)).toBeNull();
});

test("상품 화면의 단추", async () => {
  const ask = async (text: string, over: { who?: string; page?: object } = {}) => clerk.talk(text, { page: slacks, ...over });
  expect((await ask("저한테 맞아요?")).map(({ type }) => type)).toEqual(["working", "point", "say", "offer", "done"]);
  expect(saidIn(await ask("저한테 길까요?"))[0]).toContain("길이는 4cm 줄이면 돼요.");
  expect(saidIn(await ask("밑단 줄일 수 있어요?"))[0]).toContain("길이는 4cm 줄이면 돼요.");
  expect(saidIn(await ask("스판 들어 있어요?"))).toEqual(["소재는 '폴리에스터 68%, 레이온 28%, 스판 4%'라고 적혀 있어요."]);
  for (const [text, name] of [["두꺼워요?", "두께는"], ["집에서 빨아도 돼요?", "세탁 방법은"], ["속이 비치나요?", "비침은"]]) {
    expect(saidIn(await ask(text!))).toEqual([`${name} 상품 정보에 적혀 있지 않아요. 판매자에게 물어볼까요?`]);
  }
  // 몸에 맞는지 물은 것이 아니라서, 맞춤 추천을 끈 손님의 치수는 쓰지 않는다. 직접 물으면 잰다.
  expect(saidIn(await ask("밑단 줄일 수 있어요?", { who: "private" }))).toEqual(["밑단 수선은 상품 정보에 적혀 있지 않아요. 판매자에게 물어볼까요?"]);
  expect(saidIn(await ask("저한테 맞아요?", { who: "private" }))[0]).toContain("M이 맞아요");
  expect(clerk.state.heard).toEqual([]);

  // DB에 없는 상품이면 단추로 여기지 않고 AI에게 맡긴다.
  clerk.state.script = [calling(["find_clothes", { kinds: ["pants"] }])];
  await ask("저한테 맞아요?", { page: { path: "/products/gone", productId: "gone" } });
  expect(clerk.state.heard).toHaveLength(1);
});

test("비슷한 옷: 같은 종류에서 그 옷을 빼고 찾는다", async () => {
  for (const text of ["비슷한 옷 보여 줘", "비슷한 옷 찾아 줘"]) {
    const events = await clerk.talk(text, { page: slacks });
    expect(saidIn(events)).toEqual(["이 옷과 비슷한 옷으로 6벌 골라 왔어요. 모두 치수에 맞는 옷이에요."]);
    expect(shownIn(events)).not.toContain("slacks");
    for (const id of shownIn(events)) expect(garment(id)).toMatchObject({ kind: "pants" });
    // 뜻을 저장하지 않은 DB에서는 종류의 낱말로 찾으므로 슬랙스가 먼저 나온다.
    expect(garment(shownIn(events)[0]!).type).toBe("슬랙스");
  }
  expect(clerk.state.heard).toEqual([]);
});

test("첫 화면의 단추로 찾은 옷도 이어서 물을 수 있다", async () => {
  const conversationId = crypto.randomUUID();
  const first = await clerk.talk("5만 원 아래 니트", { conversationId });
  expect(saidIn(first)[0]).toMatch(/50,000원 이하, 니트 조건으로 \d벌 골라 왔어요\. 짐작한 치수로 보면 모두 맞는 옷이에요\.$/);
  for (const id of shownIn(first)) expect(garment(id)).toMatchObject({ type: "니트" });
  for (const id of shownIn(first)) expect(garment(id).price).toBeLessThanOrEqual(50_000);
  expect(clerk.state.heard).toEqual([]);

  clerk.state.script = [calling(["find_clothes", { among: "previous", cheapestFirst: true }])];
  const next = await clerk.talk("그중에 더 싼 거", { conversationId });
  expect([...shownIn(next)].sort()).toEqual([...shownIn(first)].sort());
  // AI는 자기가 찾은 것처럼 앞의 옷과 번호를 안다.
  const heard = JSON.stringify(clerk.state.heard[0]);
  for (const id of shownIn(first)) expect(heard).toContain(`\\"id\\":\\"${id}\\"`);

  expect(saidIn(await clerk.talk("검정 코트 추천해 줘"))[0]).toContain("검은색, 코트 조건으로");
  expect(saidIn(await clerk.talk("소개팅 때 입을 바지", { who: "guest" }))).toEqual(["바지 조건에서 말씀하신 것에 가까운 옷으로 6벌 골라 왔어요."]);
});

test("누가 입을지는 맞춤 추천을 켠 손님의 성별로만 정한다", () => {
  const targetFor = (who: Parameters<typeof readShopper>[0]) => fixedCall("5만 원 아래 니트", undefined, readShopper(who))?.args.target;
  expect(targetFor(exampleShoppers.body)).toBe("남성");
  expect(targetFor({ status: 200, body: { ...exampleShoppers.body.body, personalized: false } })).toBeUndefined();
  expect(targetFor(exampleShoppers.guest)).toBeUndefined();
  // 비슷한 옷은 보고 있는 옷의 대상을 따른다.
  expect(fixedCall("비슷한 옷 보여 줘", { ...garment("slacks"), target: "여성" }, member)?.args.target).toBe("여성");
});
