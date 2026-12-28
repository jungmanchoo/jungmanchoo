import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { calling, garment, noReviews, saidIn, saying, shownIn, startClerk, typesOf } from "./app.spec-util.js";
import { compareClothes } from "./compare.js";
import type { ClerkEvent } from "./contract.js";
import type { Garment } from "./garment.js";
import type { ReviewDigest } from "./garments/reviews.js";
import { exampleShoppers } from "./shopper-examples.js";
import { readShopper, type Shopper } from "./shopper.js";
import type { Turn } from "./tools.js";

/* 비교 카드. 명세는 docs/specs/clerk-agent.md */

type Card = Extract<ClerkEvent, { type: "compare" }>;
const cardIn = (events: ClerkEvent[]) => events.find((event): event is Card => event.type === "compare");

describe("고르기와 값", () => {
  const me = readShopper(exampleShoppers.body);
  const slacks = garment("slacks");
  const tooSmall = slacks.sizes.map((row) => ({ ...row, waistFlatCm: 20 }));
  const digest = (stars: number, count = 5): ReviewDigest => ({ count, stars, fits: { small: 0, right: count, large: 0 }, lines: [], opinions: {} });

  async function compare(over: Partial<Garment>[], { shopper = { kind: "guest" } as Shopper, reviews = {} as Record<string, ReviewDigest>, text = "비교해 줘", raw = {} } = {}) {
    const garments = over.map((one, at): Garment => ({ ...slacks, id: `g${at}`, name: `바지 ${at}`, price: 30_000, ...one }));
    const events: ClerkEvent[] = [];
    const store = { ...noReviews, byIds: async (ids: string[]) => ids.flatMap((id) => garments.find((one) => one.id === id) ?? []), reviewsOf: async (id: string) => reviews[id] ?? null } as unknown as Turn["store"];
    const conversation: Turn["conversation"] = { turns: [], shownIds: [], known: [], lastShown: garments.map(({ id }) => id) };
    const result = await compareClothes(raw, { store, shopper, page: { path: "/", visibleProductIds: [] }, conversation, text, signal: new AbortController().signal, send: (event) => events.push(event) });
    return { card: cardIn(events)!, said: saidIn(events).join(" "), result, conversation, row: (label: string) => cardIn(events)!.rows.find((one) => one.label.startsWith(label))?.values };
  }

  test("세 벌까지, 싼 것부터 놓고 제일 싼 옷을 권한다", async () => {
    const { card, said, row } = await compare([{ price: 50_000 }, { price: 20_000 }, { price: 40_000 }, { price: 60_000 }]);
    expect(card.productIds).toEqual(["g1", "g2", "g0"]);
    expect(row("가격")).toEqual(["20,000원", "40,000원", "50,000원"]);
    expect(card.pick).toBe("g1");
    expect(said).toBe("세 벌 가운데 바지 1을 권해 드려요. 제일 싸요.");
  });

  test("값이 같으면 제일 싸다고 하지 않고, 나은 것이 없으면 권하지 않는다", async () => {
    const { card, said } = await compare([{}, {}]);
    expect(card.pick).toBeNull();
    expect(said).toContain("하나를 고르기 어려워요");
  });

  test("맞는 옷이 별점보다, 별점이 값보다 먼저다", async () => {
    const reviews = { g0: digest(4.9), g1: digest(4.1), g2: digest(4.6) };
    const { card, row, said } = await compare([{ sizes: tooSmall, price: 10_000 }, { price: 20_000 }, { price: 30_000 }], { shopper: me, reviews });
    expect(card.productIds).toEqual(["g2", "g1", "g0"]);
    expect(row("사이즈")).toEqual([expect.stringMatching(/^[SML]/), expect.stringMatching(/^[SML]/), "맞는 사이즈 없음"]);
    // 별점이 제일 높고 제일 싼 옷은 맞지 않는 g0이라서, 맞는 옷끼리 견줬다고 말한다.
    expect(card.pick).toBe("g2");
    expect(said).toContain("맞는 사이즈가 있는 옷 가운데 골랐어요. 그중 후기가 5개 이상인 옷 가운데 별점이 가장 높아요.");
    expect(said).not.toContain("제일 싸요");
  });

  test("후기가 5개보다 적은 옷은 별점으로 견주지 않는다", async () => {
    const { card, said, row } = await compare([{ price: 10_000 }, { price: 20_000 }, { price: 30_000 }], { reviews: { g0: digest(5, 4), g1: digest(4.8), g2: digest(4.2) } });
    expect(card.pick).toBe("g1");
    expect(said).toMatch(/권해 드려요\. 후기가 5개 이상인 옷 가운데 별점이 가장 높아요\.$/);
    expect(row("후기")).toEqual(["별점 4.8 (5개)", "별점 4.2 (5개)", "별점 5.0 (4개)"]);
  });

  test("모르는 값은 null이고, 모두 모르는 줄은 보내지 않는다", async () => {
    const { card, row } = await compare([{ price: 10_000 }, { price: 20_000 }], { reviews: { g1: digest(4.2, 4) } });
    expect(row("후기")).toEqual([null, "별점 4.2 (4개)"]);
    expect(card.rows.every(({ values }) => values.length === card.productIds.length)).toBe(true);
    expect((await compare([{}, {}])).row("후기")).toBeUndefined();
  });

  test("맞는 옷이 하나도 없으면 권하지 않는다", async () => {
    const { card, said } = await compare([{ sizes: tooSmall }, { sizes: tooSmall, price: 10_000 }], { shopper: me });
    expect(card.pick).toBeNull();
    expect(said).toBe("두 벌 모두 맞는 사이즈가 없어서 하나를 권하지는 않을게요.");
  });

  test("로그인하지 않았거나, 맞춤 추천을 껐거나, 남이 입을 옷이면 사이즈를 보여 주지도 쓰지도 않는다", async () => {
    const clothes = [{ sizes: tooSmall, price: 10_000 }, { price: 20_000 }];
    const off = readShopper({ ...exampleShoppers.body, body: { ...exampleShoppers.body.body, personalized: false } });
    for (const options of [{}, { shopper: off }, { shopper: readShopper(exampleShoppers.noBody) }, { shopper: me, text: "아빠 드릴 건데 비교해 줘" }]) {
      const { card, row } = await compare(clothes, options);
      expect(row("사이즈")).toBeUndefined();
      expect(card.pick).toBe("g0");
    }
    expect((await compare(clothes, { shopper: me })).card.pick).toBe("g1");
  });

  test("견준 부위를 직접 재지 않았으면 짐작이라고 적는다", async () => {
    const guessed = readShopper({ ...exampleShoppers.body, body: { ...exampleShoppers.body.body, bodyProfile: { ...exampleShoppers.body.body.bodyProfile, measuredParts: [] } } });
    const labels = async (shopper: Shopper) => (await compare([{}, {}], { shopper })).card.rows.map(({ label }) => label);
    expect(await labels(guessed)).toContain("사이즈(짐작한 치수로)");
    expect(await labels(me)).toContain("사이즈");
    expect((await compare([{ sizes: tooSmall }, {}], { shopper: guessed })).said).toContain("짐작한 치수로 보면 맞는 사이즈가 있는 옷은 이것뿐이에요.");
    expect((await compare([{ sizes: tooSmall }, { sizes: tooSmall }], { shopper: guessed })).said).toMatch(/^짐작한 치수로 보면 두 벌 모두/);
  });

  test("맞지 않는 옷이 더 싸도, 맞는 옷 가운데 싼 옷을 권한다", async () => {
    const { card, said } = await compare([{ price: 20_000 }, { price: 30_000 }, { sizes: tooSmall, price: 10_000 }], { shopper: me });
    expect(card.pick).toBe("g0");
    expect(said).toBe("세 벌 가운데 바지 0을 권해 드려요. 맞는 사이즈가 있는 옷 가운데 골랐어요. 그중 제일 싸요.");
  });

  test("맞지 않는 옷이 섞여 있으면, 고르지 못해도 값만 보고 고르라고 하지 않는다", async () => {
    const { card, said } = await compare([{}, {}, { sizes: tooSmall, price: 10_000 }], { shopper: me });
    expect(card.pick).toBeNull();
    expect(said).toBe("맞는 사이즈가 없는 옷을 빼면 나머지는 비슷해서 하나를 고르기 어려워요.");
  });

  test("사이즈를 모르는 옷을 맞는 옷이라고 하지 않는다", async () => {
    const { card, said } = await compare([{ sizes: [], price: 20_000 }, { sizes: [] }, { sizes: tooSmall, price: 10_000 }], { shopper: me });
    expect(card.pick).toBe("g0");
    expect(said).toContain("맞는 사이즈가 없는 옷을 빼고 골랐어요. 그중 제일 싸요.");
  });

  test("두 사이즈가 비슷하게 맞으면 둘 다 적는다", async () => {
    const [size] = slacks.sizes.filter((row) => row.size === "M");
    const { row } = await compare([{ sizes: [size!, { ...size!, size: "L" }] }, {}], { shopper: me });
    expect(row("사이즈")).toContain("M 또는 L");
  });

  test("섞여 있으면 많은 종류만 견준다", async () => {
    expect((await compare([{ kind: "top" }, { price: 10_000 }, {}])).card.productIds).toEqual(["g1", "g2"]);
  });
});

describe("대화에서", () => {
  let clerk: Awaited<ReturnType<typeof startClerk>>;
  beforeAll(async () => { clerk = await startClerk(); }, 60_000);
  afterAll(() => clerk.stop());
  beforeEach(() => { clerk.state.script = []; clerk.state.heard = []; });
  const start = async () => {
    const options = { conversationId: crypto.randomUUID() };
    const events = await clerk.talk("검은색 바지", options);
    return { options, events };
  };

  test("찾은 뒤에 단추를 주고, 누르면 AI 없이 견준다", async () => {
    const { options, events } = await start();
    expect(events).toContainEqual({ type: "offer", offers: [{ kind: "say", label: "비교해 줘" }] });
    const compared = await clerk.talk("비교해 줘", options);
    expect(clerk.state.heard).toHaveLength(0);
    expect(typesOf(compared)).toEqual(["working", "say", "compare", "done"]);
    const { productIds } = cardIn(compared)!;
    expect(productIds).toHaveLength(3);
    expect(productIds.every((id) => shownIn(events).includes(id))).toBe(true);
  });

  test("말로 물으면 AI를 한 번 불러 같은 카드를 준다", async () => {
    const { options } = await start();
    const byButton = cardIn(await clerk.talk("비교해 줘", options));
    clerk.state.script = [calling(["compare_clothes", {}])];
    expect(cardIn(await clerk.talk("이 중에 뭐가 제일 나아요?", options))).toEqual(byButton);
    expect(clerk.state.heard).toHaveLength(1);
  });

  test("쓸 곳을 말했으면 카드를 먼저 주고 AI가 한 문장 덧붙인다. AI가 못 해도 카드는 그대로다", async () => {
    const { options } = await start();
    clerk.state.script = [calling(["compare_clothes", { purpose: "면접" }]), saying("면접에는 다리 선이 곧게 떨어지는 바지가 잘 어울려요.")];
    const events = await clerk.talk("면접에 입을 건데 이 중에 뭐가 나아요?", options);
    expect(typesOf(events)).toEqual(["working", "say", "compare", "working", "say", "done"]);
    expect(saidIn(events)[1]).toBe("면접에는 다리 선이 곧게 떨어지는 바지가 잘 어울려요.");
    clerk.state.script = [calling(["compare_clothes", { purpose: "면접" }])];
    const broken = await clerk.talk("면접에 입을 건데 이 중에 뭐가 나아요?", options);
    expect(typesOf(broken)).toEqual(["working", "say", "compare", "working", "done"]);
  });

  test("한 말에서 두 가지를 찾으면, 비교는 바로 앞에 찾은 옷으로 하고 사이즈는 권한 옷으로 잰다", async () => {
    clerk.state.script = [calling(["find_clothes", { types: ["니트"] }], ["compare_clothes", {}], ["find_clothes", { kinds: ["pants"] }])];
    const both = cardIn(await clerk.talk("니트 중에 하나 골라 주고 바지도 보여 줘"))!;
    expect(both.productIds.every((id) => garment(id).kind === "top")).toBe(true);

    clerk.state.script = [calling(["find_clothes", { kinds: ["pants"], colors: ["black"] }], ["compare_clothes", {}], ["measure_size", { productId: "found" }])];
    const events = await clerk.talk("검은 바지 중에 하나 골라서 사이즈도 봐 줘");
    const { pick, productIds } = cardIn(events)!;
    expect(saidIn(events).at(-1)).toContain(`${garment(pick ?? shownIn(events)[0]!).name} 치수로`);
    expect(productIds).toHaveLength(3);
    expect(JSON.stringify(events)).not.toContain('"비교해 줘"');
  });

  test("남이 입을 옷으로 찾았으면, 몇 마디 뒤에 견줘도 손님의 치수를 쓰지 않는다", async () => {
    const options = { conversationId: crypto.randomUUID() };
    clerk.state.script = [calling(["find_clothes", { kinds: ["pants"] }]), saying("네."), saying("네."), saying("네."), saying("네.")];
    await clerk.talk("엄마 드릴 바지 찾아 줘", options);
    for (const text of ["그렇군요", "음 어렵네요", "고민되네요", "잠시만요"]) await clerk.talk(text, options);
    expect(cardIn(await clerk.talk("비교해 줘", options))!.rows.map(({ label }) => label).join()).not.toContain("사이즈");
  });

  test("쓸 곳을 말하며 견줘 달라고 할 때 사이즈도 물었으면 잰다", async () => {
    clerk.state.script = [calling(["find_clothes", { kinds: ["pants"] }], ["compare_clothes", { purpose: "면접" }]), saying("면접에 단정하게 어울려요.")];
    const events = await clerk.talk("면접 바지 하나 골라 주고 사이즈도 봐 줘");
    expect(saidIn(events).join()).toContain("치수로 재 봤어요");
  });

  test("견줄 옷이 없으면 AI가 답한다", async () => {
    clerk.state.script = [saying("무엇을 견줄까요?")];
    expect(saidIn(await clerk.talk("비교해 줘"))).toEqual(["무엇을 견줄까요?"]);
  });

  test("한 벌만 찾았거나 여러 종류가 섞였으면 단추를 주지 않는다", async () => {
    clerk.state.script = [calling(["find_clothes", { rest: "데일리" }])];
    const mixed = await clerk.talk("데일리로 입을 만한 거 있을까", { who: "guest" });
    expect(new Set(shownIn(mixed).map((id) => garment(id).kind)).size).toBeGreaterThan(1);
    expect(JSON.stringify(mixed)).not.toContain("비교해 줘");
  });
});
