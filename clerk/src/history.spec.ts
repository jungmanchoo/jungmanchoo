import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { calling, garment, saying, shownIn, startClerk } from "./app.spec-util.js";

/* AI에게 보내는 글. 지난 대화는 줄이고, 앞 호출과 똑같이 시작하게 해서 AI 회사가 다시 쓸 수 있게 한다. */

describe("AI에게 보내는 글", () => {
  let clerk: Awaited<ReturnType<typeof startClerk>>;
  beforeAll(async () => { clerk = await startClerk(); }, 60_000);
  afterAll(() => clerk.stop());
  beforeEach(() => { clerk.state.script = []; clerk.state.heard = []; });
  const page = { path: "/products/slacks", productId: "slacks" };

  test("지난번에 찾은 옷은 이어지는 말에 쓰는 것만 한 줄씩 보낸다", async () => {
    const options = { conversationId: crypto.randomUUID(), who: "guest" } as const;
    const [first] = shownIn(await clerk.talk("검은색 바지", options));
    clerk.state.script = [saying("네, 말씀하세요.")];
    await clerk.talk("음 고민되네요", options);
    const found = clerk.state.heard[0]!.find(({ role }) => role === "tool")!.content;
    const { id, name, brand, material, price, sizes, description } = garment(first!);
    for (const kept of [id, name, brand, material, `${price.toLocaleString("ko-KR")}원`, ...sizes.map(({ size }) => size)]) expect(found).toContain(kept);
    expect(found).not.toContain(description.slice(0, 20));
  });

  test("화면을 옮겨도 지난 대화까지는 앞 호출과 똑같이 시작한다", async () => {
    const options = { conversationId: crypto.randomUUID(), who: "guest" } as const;
    clerk.state.script = [calling(["find_clothes", { kinds: ["top"], rest: "포근한" }]), saying("네, 말씀하세요."), saying("네, 말씀하세요.")];
    await clerk.talk("포근한 윗옷 좀 골라 줄래요?", options);
    await clerk.talk("음 고민되네요", options);
    await clerk.talk("아직도 고민되네요", { ...options, page });
    const [, second, third] = clerk.state.heard;
    const past = second!.slice(0, -1);
    expect(past.length).toBeGreaterThan(3);
    expect(third!.slice(0, past.length)).toEqual(past);
  });

  test("화면 정보는 이번 말에만 붙이고 대화에는 남기지 않는다", async () => {
    const options = { conversationId: crypto.randomUUID(), who: "guest" } as const;
    clerk.state.script = [saying("네, 말씀하세요."), saying("네, 말씀하세요.")];
    await clerk.talk("음 고민되네요", { ...options, page });
    await clerk.talk("아직도 고민되네요", options);
    const [first, second] = clerk.state.heard;
    expect(first!.at(-1)!.content).toContain(garment("slacks").name);
    expect(second!.map(({ content }) => content).join("\n")).not.toContain(garment("slacks").name);
    expect(second![1]).toEqual({ role: "user", content: "음 고민되네요" });
  });
});
