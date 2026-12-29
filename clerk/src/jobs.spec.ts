import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { calling, garment, saidIn, saying, shownIn, startClerk, typesOf } from "./app.spec-util.js";
import type { ClerkEvent } from "./contract.js";
import { freshQuestions } from "./score/fresh-questions.js";
import { judgedByPeople, outfitQuestions, searchQuestions, sizeQuestions } from "./score/questions.js";
import { asksMany, asksSize, missedIn, wantedOf } from "./search/own-words.js";
import { readQuery } from "./search/read-query.js";

/* 한 번에 여러 일을 부탁한 말. 명세는 docs/specs/clerk-agent.md */

let clerk: Awaited<ReturnType<typeof startClerk>>;
beforeAll(async () => { clerk = await startClerk(); }, 60_000);
afterAll(() => clerk.stop());
beforeEach(() => { clerk.state.script = []; clerk.state.heard = []; });

const slacks = { path: "/products/slacks", productId: "slacks" };
const searchesIn = (events: ClerkEvent[]) => events.flatMap((event) => (event.type === "products" ? [event.productIds] : []));
const labelsIn = (events: ClerkEvent[]) => events.flatMap((event) => (event.type === "offer" ? event.offers.map(({ label }) => label) : []));
const pricesOf = (ids: string[]) => ids.map((id) => garment(id).price);
const resultsOf = (heard: number) => clerk.state.heard[heard]!.flatMap(({ role, content }) => (role === "tool" ? [String(content)] : []));

describe("앞에서 찾은 옷 가리키기", () => {
  test("찾은 옷의 사이즈는 AI를 더 부르지 않고 잰다", async () => {
    clerk.state.script = [calling(["find_clothes", { types: ["니트"] }], ["measure_size", { productId: "found" }])];
    const events = await clerk.talk("니트 찾고 사이즈도 봐 줘");
    expect(clerk.state.heard).toHaveLength(1);
    const [first] = shownIn(events);
    expect(saidIn(events)[1]).toContain(`${garment(first!).name} 치수로 재 봤어요.`);
  });

  test("도구를 돌리는 차례와 상관없이, AI가 적은 순서에서 바로 앞의 검색을 가리킨다", async () => {
    clerk.state.script = [calling(["find_clothes", { types: ["니트"] }], ["read_product", { productId: "found", field: "material", about: "소재" }], ["find_clothes", { kinds: ["pants"] }], ["measure_size", { productId: "found" }])];
    const events = await clerk.talk("니트 찾아서 소재 알려 주고 바지 찾아서 사이즈도 봐 줘");
    const [knits, pants] = searchesIn(events);
    const said = saidIn(events).join("\n");
    expect(said).toContain(`${garment(knits![0]!).name}의 소재`);
    expect(said).toContain(`${garment(pants![0]!).name} 치수로 재 봤어요.`);
  });

  test("어울리는 옷은 찾은 옷을 AI에게 알려 주고 한 번 더 부른다", async () => {
    clerk.state.script = [
      calling(["find_clothes", { types: ["니트"] }], ["find_clothes", { kinds: ["pants"], goesWith: "found" }]),
      async (messages) => {
        const { goesWith } = JSON.parse(String(messages.findLast(({ role }) => role === "tool")!.content)) as { goesWith: string };
        return calling(["find_clothes", { kinds: ["pants"], colors: ["black"], goesWith }]);
      },
    ];
    const events = await clerk.talk("니트랑 그거에 어울리는 바지 찾아 줘");
    expect(clerk.state.heard).toHaveLength(2);
    const [knits, pants] = searchesIn(events);
    expect(pants!.every((id) => garment(id).kind === "pants")).toBe(true);
    expect(saidIn(events)).toEqual([expect.stringContaining("니트 조건으로"), expect.stringContaining(`${garment(knits![0]!).name}에 어울리는 옷으로`)]);
    // 첫 결과가 먼저 나가고, 화면이 그것을 바로 보여 주도록 working이 뒤따른다.
    expect(typesOf(events)).toEqual(["working", "say", "products", "working", "working", "say", "products", "offer", "done"]);
  });

  test.each([undefined, "없는 번호"])("AI가 두 번째에 옷 번호를 빠뜨리거나 틀려도 기다리던 옷에 어울리게 찾는다: %s", async (goesWith) => {
    clerk.state.script = [calling(["find_clothes", { types: ["니트"] }], ["find_clothes", { kinds: ["pants"], goesWith: "found" }]), calling(["find_clothes", { kinds: ["pants"], goesWith }])];
    const events = await clerk.talk("니트랑 그거에 어울리는 바지 찾아 줘");
    expect(saidIn(events)[1]).toContain(`${garment(shownIn(events)[0]!).name}에 어울리는 옷으로`);
    expect(clerk.state.heard).toHaveLength(2);
  });

  test("함께 찾는 옷이 없으면 보고 있는 상품을 가리키고, AI를 더 부르지 않는다", async () => {
    clerk.state.script = [calling(["find_clothes", { kinds: ["top"], goesWith: "found" }])];
    expect(saidIn(await clerk.talk("이거에 받쳐 입을 상의 추천해 줘", { page: slacks }))).toEqual([expect.stringContaining(`${garment("slacks").name}에 어울리는 옷으로`)]);
    clerk.state.script = [calling(["measure_size", { productId: "found" }])];
    expect(saidIn(await clerk.talk("이거 제가 입으면 어떨지 봐 주실래요?", { page: slacks }))).toEqual([expect.stringContaining("M이 맞아요")]);
    expect(clerk.state.heard).toHaveLength(2);
  });

  test("AI가 두 번째에 종류를 빠뜨리면 손님이 말한 종류만 찾는다", async () => {
    clerk.state.script = [calling(["find_clothes", { types: ["니트"] }], ["find_clothes", { goesWith: "found" }]), calling(["find_clothes", { rest: "단정한" }])];
    const [, matched] = searchesIn(await clerk.talk("니트 찾고 거기에 어울리는 겉옷도 찾아 줘"));
    expect(matched!.every((id) => garment(id).kind === "outer")).toBe(true);
  });

  test("찾은 옷이 없으면 어울리는 옷도 고르지 못했다고 말한다", async () => {
    clerk.state.script = [calling(["find_clothes", { types: ["니트"], maxPrice: 10 }], ["find_clothes", { kinds: ["pants"], goesWith: "found" }])];
    const events = await clerk.talk("10원 이하 니트랑 어울리는 바지");
    expect(saidIn(events)).toEqual([expect.stringContaining("못 찾았어요"), "먼저 찾을 옷이 없어서 어울리는 옷은 고르지 못했어요."]);
    expect(events).toContainEqual({ type: "notFound", conditions: ["10원 이하", "니트"] });
  });
});

describe("부탁마다 다른 조건", () => {
  // AI가 값을 빠뜨렸을 때 코드가 손님의 말에서 채우는 값
  const search = async (text: string, ...calls: Record<string, unknown>[]) => {
    clerk.state.script = [calling(...calls.map((args): [string, Record<string, unknown>] => ["find_clothes", args]))];
    return clerk.talk(text, { who: "guest" });
  };
  const knit = { types: ["니트"] };
  const pants = { kinds: ["pants"] };

  test.each(["니트랑 5만원 이하 바지 보여 줘요", "니트 보여 주고 5만원 이하 바지도 찾아 줘"])("%s: 값은 바지에만 건다", async (text) => {
    const [knits, found] = searchesIn(await search(text, knit, pants));
    expect(Math.max(...pricesOf(found!))).toBeLessThanOrEqual(50_000);
    expect(knits).toEqual(shownIn(await search("니트 보여 줄래요?", knit)));
  });

  test("10만원 이하 상의랑 5만원 이하 바지 보여 줘요: 저마다 제 값을 지킨다", async () => {
    const said = saidIn(await search("10만원 이하 상의랑 5만원 이하 바지 보여 줘요", { kinds: ["top"] }, pants));
    expect(said).toEqual([expect.stringContaining("100,000원 이하, 상의 조건으로"), expect.stringContaining("50,000원 이하, 바지 조건으로")]);
  });

  test("후기 좋은 니트랑 바지: 바지는 후기로 찾지 않는다", async () => {
    const said = saidIn(await search("후기 좋은 니트랑 바지", knit, pants));
    expect(said[0]).toContain("후기");
    expect(said[1]).not.toContain("후기");
  });

  test("니트랑 그거에 어울리는 5만원 이하 바지: 니트에는 값을 걸지 않는다", async () => {
    const said = saidIn(await search("니트랑 그거에 어울리는 5만원 이하 바지", knit, { ...pants, goesWith: "found" }));
    expect(said[0]).toMatch(/^니트 조건으로/);
  });

  test("둘 다 5만원 이하라고 하면 둘 다 지킨다", async () => {
    const said = saidIn(await search("반팔티랑 바지 보여 줘요. 둘 다 5만원 이하로요", { types: ["반팔티"] }, pants));
    expect(said).toEqual([expect.stringContaining("50,000원 이하"), expect.stringContaining("50,000원 이하")]);
  });

  test("한 가지를 다시 찾을 때는 말 전체의 값을 지킨다", async () => {
    clerk.state.script = [calling(["find_clothes", { maxPrice: 10 }]), calling(["find_clothes", { kinds: ["pants"] }])];
    const shown = shownIn(await clerk.talk("4만원 이하로 있을까요?", { who: "guest" }));
    expect(shown.length).toBeGreaterThan(0);
    expect(Math.max(...pricesOf(shown))).toBeLessThanOrEqual(40_000);
  });
});

describe("못 한 일", () => {
  /** 부를 때마다 새로 만든다. 서버가 받은 답의 "found"를 진짜 번호로 고쳐 쓴다. */
  const twoJobs = () => calling(["find_clothes", { types: ["니트"] }], ["find_clothes", { kinds: ["pants"], goesWith: "found" }]);

  test("AI가 두 번째에 말로만 답하면, 그 말을 하고 못 고른 옷을 다시 부탁하는 단추를 준다", async () => {
    clerk.state.script = [twoJobs(), saying("어떤 느낌의 바지가 좋으세요?")];
    const events = await clerk.talk("니트랑 그거에 어울리는 바지 찾아 줘");
    const { name } = garment(shownIn(events)[0]!);
    expect(saidIn(events).slice(1)).toEqual(["어떤 느낌의 바지가 좋으세요?", `${name}에 어울리는 바지를 아직 고르지 못했어요.`]);
    expect(labelsIn(events)).toEqual([`${name}에 어울리는 바지 찾아 줘`, "비교해 줘"]);
  });

  test("AI가 두 번째에 멈추면 처음부터 다시 찾지 않고, 한 일은 대화에 남긴다", async () => {
    const options = { conversationId: crypto.randomUUID() };
    clerk.state.script = [twoJobs()];
    const events = await clerk.talk("니트랑 그거에 어울리는 바지 찾아 줘", options);
    expect(searchesIn(events)).toHaveLength(1);
    expect(saidIn(events)[1]).toMatch(/어울리는 바지를 아직 고르지 못했어요\.$/);
    clerk.state.script = [saying("네, 말씀하세요.")];
    clerk.state.heard = [];
    await clerk.talk("음 고민되네요", options);
    expect(resultsOf(0)).toHaveLength(2);
  });

  test("AI가 첫 검색을 되풀이하면 두 번 보여 주지 않는다", async () => {
    clerk.state.script = [twoJobs(), calling(["find_clothes", { types: ["니트"] }]), saying("더 필요한 것이 있으세요?")];
    const events = await clerk.talk("니트랑 그거에 어울리는 바지 찾아 줘");
    expect(searchesIn(events)).toHaveLength(1);
    expect(clerk.state.heard).toHaveLength(3);
  });

  test("한 답에 AI를 세 번까지만 부른다", async () => {
    const again = () => calling(["fly", {}]);
    clerk.state.script = [twoJobs(), again(), again(), again()];
    const events = await clerk.talk("니트랑 그거에 어울리는 바지 찾아 줘");
    expect(clerk.state.heard).toHaveLength(3);
    expect(saidIn(events).at(-1)).toMatch(/고르지 못했어요\.$/);
  });

  test("취향이 아닌 말과 되풀이한 부름은 못 한 일이 아니다", async () => {
    clerk.state.script = [calling(["remember_taste", { likes: false, kinds: ["skirt"] }], ["find_clothes", { kinds: ["pants"] }], ["find_clothes", { kinds: ["pants"] }])];
    await clerk.talk("치마 말고 바지 보여 줄래요?");
    expect(clerk.state.heard).toHaveLength(1);
  });

  test("아무것도 하기 전에 AI가 되물으면 그 말만 한다", async () => {
    clerk.state.script = [calling(["measure_size", { productId: "없는 번호" }]), saying("어떤 옷을 말씀하세요?")];
    expect(saidIn(await clerk.talk("그거 맞을까"))).toEqual(["어떤 옷을 말씀하세요?"]);
  });
});

describe("AI가 빠뜨린 일", () => {
  test("뒤에 말한 옷을 찾지 않았으면 무엇이 남았는지 알려 주고 한 번 더 부른다", async () => {
    clerk.state.script = [calling(["find_clothes", { types: ["니트"] }]), calling(["find_clothes", { kinds: ["pants"], colors: ["black"] }])];
    const events = await clerk.talk("니트랑 그거에 어울리는 바지 찾아 줘");
    expect(resultsOf(1)[0]).toContain("그거에 어울리는 바지 찾아 줘");
    expect(saidIn(events)[1]).toContain(`${garment(shownIn(events)[0]!).name}에 어울리는 옷으로`);
    expect(clerk.state.heard).toHaveLength(2);
  });

  test("찾은 옷의 사이즈를 재지 않았으면 AI를 더 부르지 않고 코드가 잰다", async () => {
    clerk.state.script = [calling(["find_clothes", { types: ["니트"] }])];
    const events = await clerk.talk("니트 찾고 사이즈도 봐 줘");
    expect(clerk.state.heard).toHaveLength(1);
    expect(saidIn(events)[1]).toContain(`${garment(shownIn(events)[0]!).name} 치수로 재 봤어요.`);
  });

  test("한 가지만 부탁한 말에서는 빠뜨린 일을 찾지 않는다", () => {
    const single = [...searchQuestions.map(({ text }) => text), ...outfitQuestions.map(({ text }) => text), ...sizeQuestions.map(({ text }) => text), ...judgedByPeople,
      ...freshQuestions.flatMap((question) => (question.part === "jobs" || question.part === "jobsDev" || question.part === "leave" ? [] : [question.text])),
      "셔츠랑 입을 바지 보여 줘", "니트 보여 줘요. 바지는 많아요", "청바지 말고 면바지 보여 줘", "사이즈 맞는 바지 보여 줘"];
    const wrong = single.filter((text) => missedIn(text, [wantedOf(readQuery(text).conditions)]) || (asksSize(text) && !sizeQuestions.some((one) => one.text === text)));
    expect(wrong).toEqual([]);
  });
});

describe("found를 알려 주는 말", () => {
  const systemOf = () => String(clerk.state.heard[0]!.find(({ role }) => role === "system")!.content);
  test("한 가지만 부탁하면 알려 주지 않는다", async () => {
    clerk.state.script = [calling(["find_clothes", { goesWith: "slacks", kinds: ["top"] }])];
    await clerk.talk("이거에 어울리는 상의", { page: slacks });
    expect(systemOf()).not.toContain("found");
    const single = [...[...searchQuestions, ...outfitQuestions, ...sizeQuestions].map(({ text }) => text), "니트 찾고 있어요", "긴팔티 보고 싶어요", "이 코트에 어울리는 바지 골라 주세요"].filter(asksMany);
    expect(single).toEqual([]);
  });

  test("여러 가지를 부탁하면 알려 준다", async () => {
    clerk.state.script = [calling(["find_clothes", { types: ["니트"] }], ["find_clothes", { kinds: ["pants"], goesWith: "found" }]), calling(["find_clothes", { kinds: ["pants"] }])];
    await clerk.talk("니트랑 그거에 어울리는 바지 찾아 줘");
    expect(systemOf()).toContain("found");
    for (const text of ["니트 찾고 사이즈도 봐 줘", "니트 찾아서 보여 주고 세탁법도 알려 줘", "이거랑 비슷한 거 찾아 주고 사이즈도 봐 줘", "코트 추천해 줘요. 거기에 받쳐 입을 치마도요"]) expect(asksMany(text), text).toBe(true);
  });
});

describe("놓치기 쉬운 자리", () => {
  test("어울리는 옷이 하나도 없으면 없다고 말한다", async () => {
    clerk.state.script = [calling(["find_clothes", { types: ["니트"] }], ["find_clothes", { kinds: ["pants"], goesWith: "found" }]), calling(["find_clothes", { kinds: ["pants"], maxPrice: 1_000 }])];
    const events = await clerk.talk("니트 찾아 주고 그거에 어울리는 1천원 이하 바지도 찾아 줘");
    expect(saidIn(events)).toHaveLength(2);
    expect(saidIn(events)[1]).toMatch(/못 찾|없/);
  });

  test("AI가 뒤의 부탁을 빠뜨려도 그 옷의 값을 앞의 옷에 걸지 않는다", async () => {
    clerk.state.script = [calling(["find_clothes", { types: ["니트"] }]), calling(["find_clothes", { kinds: ["pants"] }])];
    const events = await clerk.talk("니트 보여 주고 5만원 이하 바지도 찾아 줘");
    expect(saidIn(events)[0]).not.toContain("원 이하");
    expect(saidIn(events)[1]).toContain("50,000원 이하");
    clerk.state.script = [calling(["find_clothes", { types: ["니트"] }]), calling(["find_clothes", { types: ["셔츠"] }])];
    expect(saidIn(await clerk.talk("니트 보여 주고 5만원 이하 셔츠도 찾아 줘"))[0]).not.toContain("원 이하");
  });

  test.each([[calling(["find_clothes", { types: ["니트"] }])], [calling(["find_clothes", { types: ["니트"] }], ["measure_size", { productId: "found" }])]])("남이 입을 옷은 손님의 치수로 재지 않는다", async (answer) => {
    clerk.state.script = [answer];
    const events = await clerk.talk("엄마 선물로 니트 찾고 사이즈도 알려 줘");
    expect(saidIn(events)[1]).toContain("그분의 치수를 몰라서");
    expect(saidIn(events).join()).not.toMatch(/[SML]이? ?(?:가|이) 맞아요/);
    expect(labelsIn(events).join()).not.toContain("담기");
  });

  test("어울리는 옷을 둘 부탁했는데 하나만 찾으면 나머지를 못 했다고 말한다", async () => {
    const both = () => calling(["find_clothes", { types: ["니트"] }], ["find_clothes", { kinds: ["pants"], goesWith: "found" }], ["find_clothes", { kinds: ["skirt"], goesWith: "found" }]);
    clerk.state.script = [both(), calling(["find_clothes", { kinds: ["pants"] }]), saying("")];
    const events = await clerk.talk("니트랑 거기 어울리는 바지랑 치마 찾아 줘");
    expect(saidIn(events).at(-1)).toContain("어울리는 스커트를 아직 고르지 못했어요");
  });

  test("성별은 말 전체에서 본다", async () => {
    clerk.state.script = [calling(["find_clothes", { types: ["니트"], target: "여성" }], ["find_clothes", { kinds: ["pants"], target: "여성", maxPrice: 1_000 }])];
    const events = await clerk.talk("여자 니트랑 1천원 이하 바지 보여 줘");
    expect(saidIn(events).at(-1)).not.toContain("여성은 빼고");
    expect(shownIn(events).every((id) => garment(id).target !== "남성")).toBe(true);
  });

  test("AI가 찾은 옷까지 되풀이해 불러도 어울리는 옷을 끝까지 찾는다", async () => {
    const first = () => calling(["find_clothes", { types: ["니트"] }], ["find_clothes", { kinds: ["pants"], goesWith: "found" }]);
    clerk.state.script = [first(), first(), calling(["find_clothes", { kinds: ["pants"] }])];
    const events = await clerk.talk("니트랑 그거에 어울리는 바지 찾아 줘");
    expect(resultsOf(2).at(-1)).toContain(`"goesWith":"${shownIn(events)[0]}"`);
    expect(searchesIn(events)).toHaveLength(2);
    expect(saidIn(events)[1]).toContain("에 어울리는 옷으로");
  });

  test("빠뜨린 일을 알려 줘도 앞의 결과를 지우지 않고, 대화에는 남기지 않는다", async () => {
    const conversationId = crypto.randomUUID();
    clerk.state.script = [calling(["find_clothes", { types: ["니트"] }], ["measure_size", { productId: "found" }]), calling(["find_clothes", { kinds: ["pants"] }])];
    await clerk.talk("니트 찾아서 사이즈 봐 주고 바지도 찾아 줘", { conversationId });
    expect(resultsOf(1).join()).toContain("치수로 재 봤어요");
    expect(resultsOf(1).join()).toContain("아직 하지 않았음");
    clerk.state.script = [saying("네.")];
    await clerk.talk("그렇군요", { conversationId });
    expect(resultsOf(2).join()).toContain("치수로 재 봤어요");
    expect(resultsOf(2).join()).not.toContain("아직 하지 않았음");
  });

  test("AI가 두 번째에 답하지 않으면 끝까지 기다리지 않고, 무엇을 못 했는지 말한다", async () => {
    const { timeout } = AbortSignal;
    const waits = vi.spyOn(AbortSignal, "timeout").mockImplementation((ms) => timeout.call(AbortSignal, ms === 20_000 ? 30 : ms));
    clerk.state.script = [calling(["find_clothes", { types: ["니트"] }]), (_, signal) => new Promise((_, reject) => { signal.addEventListener("abort", () => reject(new Error("늦음"))); })];
    const events = await clerk.talk("니트 보여 주고 바지도 찾아 줘");
    waits.mockRestore();
    expect(typesOf(events).at(-1)).toBe("done");
    expect(saidIn(events).at(-1)).toBe("바지를 아직 찾지 못했어요.");
    expect(labelsIn(events)).toContain("바지 찾아 줘");
  });

  test.each(["친구 결혼식에 입고 갈 니트 찾고 사이즈도 봐 줘", "여자친구랑 데이트할 때 제가 입을 니트 찾고 사이즈도 봐 줘"])("%s: 손님이 입을 옷이면 잰다", async (text) => {
    clerk.state.script = [calling(["find_clothes", { types: ["니트"] }], ["measure_size", { productId: "found" }])];
    expect(saidIn(await clerk.talk(text))[1]).toContain("치수로 재 봤어요");
  });

  test.each(["엄마가 결혼식에 입고 갈 니트 찾고 사이즈도 봐 줘", "엄마 선물로 니트 찾고 사이즈도 봐 줘"])("%s: 남이 입을 옷이면 재지 않는다", async (text) => {
    clerk.state.script = [calling(["find_clothes", { types: ["니트"] }], ["measure_size", { productId: "found" }])];
    expect(saidIn(await clerk.talk(text))[1]).toContain("그분의 치수를 몰라서");
  });

  test("남이 입을 옷을 둘 찾아도 사이즈를 못 쟀다는 말은 한 번만 한다", async () => {
    clerk.state.script = [calling(["find_clothes", { types: ["니트"] }], ["measure_size", { productId: "found" }], ["find_clothes", { kinds: ["pants"] }], ["measure_size", { productId: "found", size: "M" }])];
    const events = await clerk.talk("엄마 선물로 니트랑 바지 찾고 사이즈도 봐 줘");
    expect(saidIn(events).filter((text) => text.includes("그분의 치수를 몰라서"))).toHaveLength(1);
  });

  test("AI가 종류를 바꿔 어울리는 옷을 찾았으면 못 했다고 하지 않는다", async () => {
    clerk.state.script = [calling(["find_clothes", { types: ["니트"] }], ["find_clothes", { kinds: ["pants"], goesWith: "found" }]),
      async (messages) => calling(["find_clothes", { kinds: ["outer"], goesWith: (JSON.parse(String(messages.findLast(({ role }) => role === "tool")!.content)) as { goesWith: string }).goesWith }])];
    const events = await clerk.talk("니트 찾고 거기에 어울리는 옷도 찾아 줘");
    expect(clerk.state.heard).toHaveLength(2);
    expect(saidIn(events).join()).not.toContain("고르지 못했어요");
  });

  test("못 한 일 하나를 두 번 말하지 않는다", async () => {
    clerk.state.script = [calling(["find_clothes", { types: ["니트"] }]), calling(["find_clothes", { kinds: ["pants"], goesWith: "found" }]), new Error("멈춤")];
    const events = await clerk.talk("니트 보여 주고 바지도 찾아 줘");
    expect(saidIn(events).filter((text) => text.includes("바지를 아직"))).toHaveLength(1);
  });

  const three = () => calling(["find_clothes", { types: ["니트"] }], ["find_clothes", { kinds: ["pants"], goesWith: "found" }], ["find_clothes", { kinds: ["skirt"], goesWith: "found" }]);
  test("세 가지를 이어서 부탁해도, 못 찾은 것을 말하고 찾은 것은 못 했다고 하지 않는다", async () => {
    clerk.state.script = [three(), calling(["find_clothes", { kinds: ["pants"], maxPrice: 1_000 }]), calling(["find_clothes", { kinds: ["skirt"] }])];
    const missing = saidIn(await clerk.talk("니트랑 거기 어울리는 1천원 이하 바지랑 치마 찾아 줘"));
    expect(missing.some((text) => text.includes("1,000원 이하 옷을 못 찾았어요")), missing.join(" / ")).toBe(true);
    clerk.state.script = [three(), calling(["find_clothes", { kinds: ["pants"] }], ["find_clothes", { kinds: ["skirt"] }])];
    const events = await clerk.talk("니트랑 거기 어울리는 바지랑 치마 찾아 줘");
    expect(searchesIn(events)).toHaveLength(3);
    expect(saidIn(events).join()).not.toContain("고르지 못했어요");
  });

  test("사이즈는 재지 말라고 하면 재지 않는다", () => {
    for (const text of ["니트 보여 줘요. 사이즈는 재지 말고요", "니트 찾아 줘. 사이즈는 안 봐도 돼요"]) expect(asksSize(text), text).toBe(false);
    for (const text of ["니트 찾고 사이즈도 봐 줘", "사이즈 알려 줘", "니트 찾고 사이즈까지 말해 줘"]) expect(asksSize(text), text).toBe(true);
  });
});

test("같은 말 안의 그중에는 앞의 답에서 보여 준 옷이고, 다음 말의 그중에는 이번에 보여 준 옷 모두다", async () => {
  const options = { conversationId: crypto.randomUUID() };
  clerk.state.script = [calling(["find_clothes", { types: ["니트"] }])];
  const knits = shownIn(await clerk.talk("포근한 니트 좀 골라 줄래요?", options));
  clerk.state.script = [calling(["find_clothes", { kinds: ["pants"] }], ["find_clothes", { types: ["니트"], among: "previous", cheapestFirst: true }])];
  const events = await clerk.talk("바지 보여 주고 아까 니트 가운데 싼 것도 알려 줘", options);
  expect(searchesIn(events)[1]!.every((id) => knits.includes(id))).toBe(true);
  clerk.state.script = [calling(["find_clothes", { among: "previous", cheapestFirst: true }])];
  const next = await clerk.talk("그중에 제일 싼 거", options);
  expect(shownIn(next).every((id) => shownIn(events).includes(id))).toBe(true);
});

test("두 옷의 사이즈를 재면 담기 단추에 옷 이름을 적는다", async () => {
  clerk.state.script = [calling(["measure_size", {}], ["find_clothes", { types: ["니트"] }], ["measure_size", { productId: "found" }])];
  const events = await clerk.talk("이거 맞아요? 니트도 찾아서 사이즈 봐 줘", { page: slacks });
  const carts = labelsIn(events).filter((label) => label.endsWith("담기"));
  const [knit] = shownIn(events);
  expect(carts.some((label) => label.startsWith(garment("slacks").name))).toBe(true);
  expect(carts.some((label) => label.startsWith(garment(knit!).name))).toBe(true);
});

describe("막연한 부탁", () => {
  const vague = (messages = {}) => calling(["find_clothes", { season: "winter", rest: "데일리", ...messages }]);

  test("먼저 보여 주고 좁히는 단추를 준다. 누르면 AI 없이, 상품 화면에서도 앞의 조건을 지킨다", async () => {
    const options = { conversationId: crypto.randomUUID(), who: "guest" } as const;
    clerk.state.script = [vague()];
    const events = await clerk.talk("겨울에 입을 거 좀 골라 줘", options);
    const kinds = new Set(shownIn(events).map((id) => garment(id).kind));
    const labels = labelsIn(events);
    expect(kinds.size).toBeGreaterThan(1);
    expect(labels.length).toBeGreaterThan(0);
    clerk.state.heard = [];
    const next = await clerk.talk(labels[0]!, { ...options, page: slacks });
    expect(clerk.state.heard).toHaveLength(0);
    expect(saidIn(next)[0]).toContain("겨울");
    expect(new Set(shownIn(next).map((id) => garment(id).kind)).size).toBe(1);
  });

  test("종류나 값을 말했거나 남이 입을 옷이면 주지 않는다", async () => {
    clerk.state.script = [vague({ kinds: ["outer"] })];
    expect(labelsIn(await clerk.talk("겨울에 입을 겉옷 좀 골라 줘", { who: "guest" }))).toEqual(["비교해 줘"]);
    clerk.state.script = [vague()];
    expect(labelsIn(await clerk.talk("엄마 겨울에 입으실 거 좀 골라 줘", { who: "guest" }))).toEqual([]);
  });

  test("다른 말을 한 뒤에는 그 단추의 글을 특별히 다루지 않는다", async () => {
    const options = { conversationId: crypto.randomUUID(), who: "guest" } as const;
    clerk.state.script = [vague(), saying("네, 말씀하세요."), saying("어떤 상의를 찾으세요?")];
    const [label] = labelsIn(await clerk.talk("겨울에 입을 거 좀 골라 줘", options));
    await clerk.talk("음 고민되네요", options);
    await clerk.talk(label!, options);
    expect(clerk.state.heard).toHaveLength(3);
  });
});
