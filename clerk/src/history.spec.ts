import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { garment, saying, shownIn, startClerk } from "./app.spec-util.js";

/* AI에게 보내는 글. 지난 대화는 말할 때마다 다시 보내므로 줄여서 남긴다. */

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
    const { id, name, brand, material, price, description } = garment(first!);
    for (const kept of [id, name, brand, material.split(" / ")[0]!, `${price.toLocaleString("ko-KR")}원`]) expect(found).toContain(kept);
    expect(found).not.toContain(description.slice(0, 20));
  });

  test("보고 있는 상품과 보이는 옷은 있을 때만 알린다", async () => {
    clerk.state.script = [saying("네, 말씀하세요."), saying("네, 말씀하세요.")];
    await clerk.talk("음 고민되네요", { who: "guest", page });
    await clerk.talk("음 고민되네요", { who: "guest" });
    const [looking, home] = clerk.state.heard.map(([system]) => String(system!.content));
    expect(looking).toContain(`지금 보고 있는 상품: {"id":"slacks"`);
    expect(home).not.toContain("지금 보고 있는 상품:");
    expect(home).not.toContain("화면에 보이는 옷:");
  });
});
