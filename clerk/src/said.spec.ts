import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { calling, garment, saidIn, saying, shownIn, startClerk } from "./app.spec-util.js";

/* 손님이 또렷이 말한 것을 AI가 빠뜨리거나 다르게 넣은 때와, 앞에서 본 옷을 다시 묻는 말 */

let clerk: Awaited<ReturnType<typeof startClerk>>;
beforeAll(async () => { clerk = await startClerk(); }, 60_000);
afterAll(() => clerk.stop());
beforeEach(() => { clerk.state.script = []; clerk.state.heard = []; });

const slacks = { path: "/products/slacks", productId: "slacks" };

test("바로 앞이 아니라 더 앞에서 보여 준 옷도 다시 묻는다", async () => {
  const conversationId = crypto.randomUUID();
  clerk.state.script = [calling(["find_clothes", { types: ["니트"], rest: "포근한" }])];
  const [knit] = shownIn(await clerk.talk("포근한 니트 좀", { conversationId }));
  clerk.state.script = [calling(["find_clothes", { kinds: ["pants"], rest: "단정한" }])];
  const pants = shownIn(await clerk.talk("이번에는 단정한 바지 좀", { conversationId }));
  expect(pants).not.toContain(knit);
  clerk.state.script = [calling(["read_product", { productId: knit, field: "material", about: "소재" }])];
  expect(saidIn(await clerk.talk("맨 처음 보여 준 니트 소재가 뭐라고 했죠", { conversationId })).join()).toContain(`${garment(knit!).name}의 소재`);
  clerk.state.script = [calling(["find_clothes", { among: "earlier", types: ["니트"], cheapestFirst: true }])];
  const events = await clerk.talk("처음에 본 니트를 싼 순서로 얼마인지 볼래요", { conversationId });
  const [cheapest] = shownIn(events);
  expect(garment(cheapest!).type).toBe("니트");
  expect(saidIn(events).join()).toContain(`가장 싼 옷은 ${garment(cheapest!).price.toLocaleString("en-US")}원이에요.`);
});

test("보여 준 적 없는 옷은 여전히 묻지 못한다", async () => {
  clerk.state.script = [calling(["read_product", { productId: "slacks", field: "material", about: "소재" }]), saying("어떤 옷인지 알려 주세요.")];
  expect(saidIn(await clerk.talk("아까 그 슬랙스 소재가 뭐라고 했죠")).join()).not.toContain("적혀 있어요");
});

test("브랜드와 가격은 적혀 있지 않다고 하지 않는다", async () => {
  clerk.state.script = [calling(["read_product", { productId: "slacks", field: "other", about: "브랜드" }])];
  expect(saidIn(await clerk.talk("이거 어디 브랜드 거라고 했죠", { page: slacks }))).toEqual([expect.stringContaining(`브랜드는 '${garment("slacks").brand}'`)]);
  clerk.state.script = [calling(["read_product", { productId: "slacks", field: "other", about: "가격" }])];
  expect(saidIn(await clerk.talk("이거 얼마라고 했더라", { page: slacks }))).toEqual([expect.stringContaining(`가격은 ${garment("slacks").price.toLocaleString("en-US")}원`)]);
});

test("어울리는 바지를 찾는데 AI가 윗옷까지 넣으면 바지만 보여 준다", async () => {
  clerk.state.script = [calling(["find_clothes", { types: ["니트"], rest: "포근한" }])];
  const [knit] = shownIn(await clerk.talk("포근한 니트 좀"));
  clerk.state.script = [calling(["find_clothes", { kinds: ["pants", "outer"], goesWith: knit }])];
  const ids = shownIn(await clerk.talk("이 니트에 맞는 바지 몇 개만 보여 줘", { page: { path: `/products/${knit}`, productId: knit! } }));
  expect(ids.length).toBeGreaterThan(0);
  expect(ids.every((id) => garment(id).kind === "pants")).toBe(true);
});

test("손님이 말한 색에 AI가 비슷한 색을 더하면 말한 색만 남긴다", async () => {
  clerk.state.script = [calling(["find_clothes", { colors: ["black", "gray"], rest: "단정한" }])];
  const ids = shownIn(await clerk.talk("검은색 계열로 단정한 거 볼 수 있을까요"));
  expect(ids.length).toBeGreaterThan(0);
  expect(ids.every((id) => garment(id).colors.includes("black"))).toBe(true);
});

test("다른 사람이 입을 옷인데 AI가 대상을 빠뜨리면 채우고, 함께 가는 사람이면 두지 않는다", async () => {
  const saidFor = async (text: string) => {
    clerk.state.script = [calling(["find_clothes", { rest: "편한" }])];
    return saidIn(await clerk.talk(text)).join();
  };
  for (const text of ["엄마가 입으실 편한 옷 볼 수 있을까요", "엄마 선물로 편한 옷 볼 수 있을까요"]) expect(await saidFor(text), text).toContain("여성 조건에서");
  for (const text of ["엄마랑 놀러 갈 때 입을 편한 옷 볼 수 있을까요", "엄마 생신에 제가 입을 편한 옷 볼 수 있을까요"]) expect(await saidFor(text), text).not.toContain("여성");
});

test("새로 찾는 말이면 AI가 보여 준 옷에서만 고르라고 해도 모든 옷에서 찾는다", async () => {
  const saidFor = async (text: string, among: string) => {
    const conversationId = crypto.randomUUID();
    clerk.state.script = [calling(["find_clothes", { types: ["니트"], rest: "포근한" }])];
    await clerk.talk("포근한 니트 좀", { conversationId });
    clerk.state.script = [calling(["find_clothes", { among, rest: "따뜻한" }])];
    return saidIn(await clerk.talk(text, { conversationId })).join();
  };
  for (const among of ["previous", "earlier"]) {
    for (const text of ["겨울에 입을 거 골라 줘", "출근할 때 입을 거 추천해 줘"]) expect(await saidFor(text, among), `${text} ${among}`).not.toContain("보여 드린 옷 가운데");
    for (const text of ["아까 본 것들 중에 따뜻한 거 골라 줘", "방금 보여 준 것 중에 편한 거"]) expect(await saidFor(text, among), `${text} ${among}`).toContain("보여 드린 옷 가운데");
  }
});

test("종류도 느낌도 말하지 않으면 여러 종류를 번갈아 보여 주고 좁히는 단추를 준다", async () => {
  clerk.state.script = [calling(["find_clothes", { season: "winter" }])];
  const events = await clerk.talk("겨울에 입을 거 골라 줘");
  expect(new Set(shownIn(events).map((id) => garment(id).kind)).size).toBeGreaterThan(1);
  expect(JSON.stringify(events.filter(({ type }) => type === "offer"))).toMatch(/로 보여 줘/);
});
