import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import { Logger } from "@nestjs/common";
import { afterAll, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import { Clerk } from "./agent.js";
import { calling, garment, saidIn, saying, serve, shownIn, startClerk } from "./app.spec-util.js";
import type { ClerkEvent } from "./contract.js";
import type { Conversation } from "./conversations.js";
import type { Garment } from "./garment.js";
import { load } from "./garments/load.js";
import { GarmentStore } from "./garments/store.js";
import { Limits } from "./limits.js";
import { followUp } from "./search/known.js";
import type { Shopper } from "./shopper.js";
import { exampleShoppers } from "./shopper-examples.js";

/* 옷을 찾은 다음에 하나만 바꾸는 말은 AI 없이 답하고, 조금이라도 분명하지 않으면 AI에게 넘긴다. */

const member: Extract<Shopper, { kind: "member" }> = { kind: "member", id: "m", personalized: true, taste: null, sex: "male", bodyProfile: null };
const talked = (lastSearch?: Conversation["lastSearch"], shownIds = ["slacks"], said: string[] = []): Conversation =>
  ({ turns: said.map((content) => [{ role: "user", content }]), shownIds, known: [], lastSearch });
const last: NonNullable<Conversation["lastSearch"]> = { conditions: { kinds: ["pants"], colors: ["black"], notColors: ["red"], maxPrice: 50_000, season: "summer" }, rest: "바지", byRules: true };
const ask = (text: string, search = last, shopper: Shopper = member) => followUp(text, talked(search), search, shopper);
const argsOf = (text: string, search = last, shopper: Shopper = member) => ask(text, search, shopper)?.args;

describe("하나만 바꾸는 말", () => {
  test("옷 종류를 바꾸면 계절은 버리고 색, 싫다고 한 색, 값은 둔다", () => {
    const { season: _, kinds: __, ...kept } = last.conditions;
    for (const text of ["치마", "치마는?", "치마는요?", "치마로", "그럼 치마는?", "치마는 어때요?", "치마로 보여 줘", "  치마?? "]) {
      expect(ask(text), text).toMatchObject({ name: "find_clothes", byRules: true, args: { ...kept, kinds: ["skirt"], target: "남성" } });
      expect(argsOf(text), text).not.toHaveProperty("season");
    }
    expect(argsOf("청바지는?")).toMatchObject({ types: ["청바지"], kinds: undefined });
    expect(argsOf("원피스로")).toMatchObject({ types: ["원피스"] });
  });

  test("색을 바꾸면 나머지는 두고, 싫다고 했던 그 색을 다시 말하면 뺀 색에서 지운다", () => {
    for (const text of ["흰색은?", "흰색으로", "흰색", "화이트로 해 주세요", "그러면 하얀색은요?"]) {
      expect(argsOf(text), text).toMatchObject({ kinds: ["pants"], colors: ["white"], notColors: ["red"], maxPrice: 50_000, season: "summer", rest: "바지" });
    }
    expect(argsOf("빨간색은?")).toMatchObject({ colors: ["red"], notColors: [] });
  });

  test("값은 말한 쪽만 바꾸고, 다른 쪽이 있으면 AI에게 넘긴다", () => {
    for (const [text, maxPrice] of [["3만원 이하로", 30_000], ["3만 원 아래로", 30_000], ["3만5천원 이하", 35_000], ["4.5만원까지", 45_000], ["3만원 안으로요", 30_000]] as const) {
      expect(argsOf(text), text).toMatchObject({ kinds: ["pants"], colors: ["black"], maxPrice });
    }
    for (const text of ["3만원 이상", "3만원부터"]) expect(argsOf(text), text).toBeUndefined();
    const atLeast = { ...last, conditions: { minPrice: 20_000 } };
    expect(argsOf("3만원 이상으로", atLeast)).toMatchObject({ minPrice: 30_000 });
    expect(argsOf("3만원 이하로", atLeast)).toBeUndefined();
  });

  test("조건을 풀고 찾은 다음에는 색과 옷 종류만 바꾸고, 값은 AI에게 넘긴다", () => {
    const loosened = { ...last, loosened: true as const };
    for (const text of ["5만원 이하로", "10만원까지"]) expect(ask(text, loosened), text).toBeNull();
    expect(argsOf("흰색은?", loosened)).toMatchObject({ colors: ["white"] });
    expect(argsOf("치마는?", loosened)).toMatchObject({ kinds: ["skirt"] });
  });

  test("그중에 싼 것은 앞의 검색이 없어도 보여 준 옷에서 고르고, 보여 준 옷이 없으면 AI에게 넘긴다", () => {
    for (const text of ["그중에 더 싼 거", "그중에 제일 싼 거", "그 중에서 가장 저렴한 거 보여 줘", "그럼 그중에 더 싼 걸로", "그중에 더 싼 거 있어?", "그중에 제일 싼 게 뭐야"]) {
      expect(followUp(text, talked(), undefined, member), text).toEqual({ name: "find_clothes", args: { among: "previous", cheapestFirst: true }, byRules: true });
    }
    expect(followUp("그중에 더 싼 거", talked(undefined, []), undefined, member)).toBeNull();
    expect(followUp("흰색은?", talked(), undefined, member)).toBeNull();
  });

  test("다른 이름으로 찾은 뒤에는 색은 바꾸고 옷 종류는 AI에게 넘긴다", () => {
    const hinted = { conditions: { kinds: ["pants" as const] }, rest: "코듀로이 corduroy", byRules: "near" as const };
    expect(ask("흰색은?", hinted)).toMatchObject({ byRules: "near", args: { rest: "코듀로이 corduroy", colors: ["white"] } });
    expect(ask("치마는?", hinted)).toBeNull();
  });

  test("손님이 말한 대상은 두고, 성별은 말할 때마다 다시 확인한다", () => {
    expect(ask("흰색은?", { ...last, conditions: { target: "여성" } })).toMatchObject({ namedTarget: true, args: { target: "여성" } });
    expect(ask("흰색은?")).not.toHaveProperty("namedTarget");
    expect(argsOf("흰색은?", last, { ...member, personalized: false })!.target).toBeUndefined();
    expect(argsOf("흰색은?", last, { kind: "guest" })!.target).toBeUndefined();
  });

  test("앞에서 선물이나 남의 이야기를 했으면 AI에게 넘긴다", () => {
    for (const text of ["흰색은?", "그중에 더 싼 거"]) expect(followUp(text, talked(last, ["slacks"], ["아빠 선물 찾아요"]), last, member), text).toBeNull();
  });
});

/** 하나라도 답하면 손님이 말하지 않은 것을 확신 있게 보여 주게 된다. */
const refused = [
  // "그중에"가 없는 "싼 거", "그중에"인데 다른 것을 더 말함
  "더 싼 거", "제일 싼 거", "더 싼 거 없어?", "더 저렴한 걸로", "좀 더 싼 거", "싼 걸로", "가장 싼 거 보여 줘", "더 싼 거는?",
  "그중에 더 비싼 거", "그중에 흰색", "그중에 제일 예쁜 거", "그중에 흰색으로 제일 싼 거", "그중에 5만원 이하", "그중에 치마", "여기서 제일 싼 거", "이 중에 제일 싼 거",
  "그중에 제일 싼 거 말고", "그중에 제일 싼 거 빼고", "그중에 더 싼 거 없어?", "그중에 제일 싼 거 담아 줘", "그중에 제일 싼 거 나한테 맞아?", "그거보다 싼 거", "그중에 제일 싼 치마", "그중에 싼 거 두 개", "그중에 첫 번째",
  // 빼 달라는 말, 싫다는 말
  "흰색 빼고", "흰색 말고", "흰색은 싫어", "흰색 제외", "흰색 아닌 거", "흰색 빼 줘", "흰색은 별로야", "흰색 안 돼", "아니 흰색 말고", "치마 말고", "치마는 안 입어요", "흰색으로 하지 마", "흰색으로 바꾸지 마", "5만원 이하 말고",
  // 두 가지를 바꿈
  "흰색 치마", "치마 흰색", "흰색 5만원 이하", "5만원 이하 치마", "흰색이나 베이지", "흰색, 베이지", "흰색 바지 5만원 이하로", "치마랑 셔츠", "3만원 이상 5만원 이하", "흰색은? 치마는?", "흰색 그리고 5만원 이하",
  // 대상, 선물, 계절, 쓸 곳, 취향
  "남자 바지", "여자 거", "남자 거는?", "아빠 바지", "엄마 거는?", "아이 바지", "남친 선물", "친구 줄 건데 흰색", "여름 바지", "여름용은?", "겨울 거로", "면접용은?", "출근할 때는?", "결혼식에는?", "검은색 좋아해요", "흰색을 자주 입어", "치마는 잘 안 입어",
  // 가리키는 말, 보여 준 옷을 묻는 말
  "그거 흰색은?", "이거 흰색 있어?", "저건?", "두 번째 거 흰색", "그 치마는?", "흰 거", "흰 거로", "검은 거는?", "하얀 건?", "흰색 거는?", "흰색 있어?", "흰색도 있어?", "흰색은 있어요?", "치마 있어?", "치마도", "치마도 보여 줘", "흰색도", "다른 색은?", "다른 거", "다른 치마", "비슷한 치마",
  // 좁히는 말, 아직 읽지 못하는 말
  "더 긴 거", "더 넓은 거", "연청은?", "진청으로", "반팔은?", "긴팔로", "점퍼는?", "짧은 치마", "긴 치마는?", "미니 스커트", "플리츠 치마", "주름치마는?", "마이는?", "블레이저로", "재킷은?", "자켓은?", "잠바로", "와이드 바지", "통 넓은 바지", "후리스는?", "골덴은?", "가죽은?", "린넨 바지",
  // 값
  "5만원", "5만원 정도", "3만원대", "5만원 넘는 거", "오만원 이하", "50000원 이하", "50,000원 이하", "5만원 이하인 것만", "5만원 이하만", "0만원 이하", "0원 이하", "5만원 이하 있어?", "5만원 이하로 살 수 있어?", "만원 이하", "5만원보다 싼 거", "비싼 거", "가격대 낮춰 줘",
  // 옷을 새로 찾는 말, 다른 일, 다른 질문
  "치마 보여 줘", "치마 찾아 줘", "치마 추천해 줘", "흰색 보여 줘", "치마로 담아 줘", "흰색으로 담아 줘", "흰색으로 주문해 줘", "치마는 얼마야?", "치마 세탁은?", "치마 잘 맞아?", "흰색 어울려?", "흰색이 나을까?", "치마에 어울리는 상의", "흰색은 어떤 게 있어?", "이거랑 입을 치마", "치마ㅋㅋ", "치마 말고 바지",
  "네", "응", "좋아", "고마워", "안녕", "환불", "배송은?", "교환은요?", "후기는?", "소재는?", "사이즈는?", "그래서?", "흰색이요 아니 베이지",
];

test("분명하지 않은 말은 앞의 검색이 있어도 AI에게 넘긴다", () => {
  expect(refused.length).toBeGreaterThan(60);
  const searches = [last, { conditions: { kinds: ["top" as const] }, rest: "", byRules: true as const }];
  for (const search of searches) expect(refused.filter((text) => ask(text, search) !== null)).toEqual([]);
  expect(ask(`${"흰색".repeat(500)}!`)).toBeNull();
});

describe("서버에서", () => {
  let clerk: Awaited<ReturnType<typeof startClerk>>;
  // 한 서버에 1분에 60번보다 많이 말하므로 요청 제한은 끈다.
  beforeAll(async () => { vi.spyOn(Limits.prototype, "enter").mockReturnValue(() => {}); clerk = await startClerk(); }, 120_000);
  afterAll(() => clerk.stop());
  beforeEach(() => { clerk.state.script = []; clerk.state.heard = []; clerk.state.seeing = "검정 슬랙스"; });

  type Options = Parameters<typeof clerk.talk>[1];
  const talk = () => {
    const conversationId = crypto.randomUUID();
    return (text: string, options: Options = {}) => clerk.talk(text, { conversationId, who: "guest", ...options });
  };
  /** 다음 말을 AI에게 물었는지 */
  const asksAi = async (say: ReturnType<typeof talk>, text = "흰색은?", options?: Options) => {
    clerk.state.script = [saying("네, 말씀하세요.")];
    const before = clerk.state.heard.length;
    await say(text, options);
    return clerk.state.heard.length > before;
  };
  const all = (events: ClerkEvent[], check: (one: Garment) => boolean) => shownIn(events).length > 0 && shownIn(events).every((id) => check(garment(id)));

  test("색, 값, 옷 종류를 차례로 바꾸고 그중에 싼 것을 골라도 AI를 부르지 않는다", async () => {
    const say = talk();
    await say("검은색 바지");
    const white = await say("흰색은?");
    expect(saidIn(white)).toEqual(["흰색, 바지 조건으로 6벌 골라 왔어요."]);
    expect(all(white, (one) => one.kind === "pants" && one.colors.includes("white"))).toBe(true);
    const cheap = await say("4만원 이하로");
    expect(saidIn(cheap)[0]).toContain("흰색, 40,000원 이하, 바지 조건으로");
    expect(all(cheap, (one) => one.colors.includes("white") && one.price <= 40_000)).toBe(true);
    const skirts = await say("치마는요?");
    expect(saidIn(skirts)[0]).toContain("흰색, 40,000원 이하, 스커트 조건으로");
    const cheapest = await say("그중에 제일 싼 거");
    const prices = shownIn(cheapest).map((id) => garment(id).price);
    expect(prices).toEqual(prices.toSorted((a, b) => a - b));
    expect([...shownIn(cheapest)].sort()).toEqual([...shownIn(skirts)].sort());
    expect(clerk.state.heard).toEqual([]);
    // 보여 준 옷 안에서 고른 것은 다음 말이 이어받지 않는다.
    expect(await asksAi(say)).toBe(true);
  });

  test("인사는 대화에 남지 않아서, 앞의 검색이 인사 다음 말에도 이어진다", async () => {
    const say = talk();
    await say("검은색 바지");
    await say("고마워요");
    expect(saidIn(await say("흰색은?"))).toEqual(["흰색, 바지 조건으로 6벌 골라 왔어요."]);
    expect(clerk.state.heard).toEqual([]);
  });

  const slacks = { path: "/products/slacks", productId: "slacks" };
  const between: [string, string, Parameters<typeof calling> | string | Error | null, Options?][] = [
    ["사이즈 재기", "이거 저한테 맞아요?", null, { page: slacks, who: "body" }],
    ["상품 질문", "소재 뭐예요?", null, { page: slacks }],
    ["비슷한 옷", "비슷한 옷 보여 줘", null, { page: slacks }],
    ["AI의 말", "뭐가 어울릴까", "어떤 자리에 가세요?"],
    ["AI 오류", "뭐가 어울릴까", new Error("멈춤")],
    ["AI가 남은 말을 쓴 검색", "단정한 바지", [["find_clothes", { kinds: ["pants"], rest: "단정한" }]]],
    ["코디", "이거에 어울리는 상의", [["find_clothes", { goesWith: "slacks", kinds: ["top"] }]], { page: slacks }],
    ["보여 준 옷 안에서", "그중에 예쁜 거", [["find_clothes", { among: "previous" }]]],
    ["맞는 것만", "맞는 것만", [["find_clothes", { kinds: ["pants"], fitsMe: true }]], { who: "body" }],
    ["싼 것부터", "싼 바지부터", [["find_clothes", { kinds: ["pants"], cheapestFirst: true }]]],
    ["후기로 찾기", "후기 좋은 바지", [["find_clothes", { kinds: ["pants"] }]]],
    ["두 번 찾기", "바지랑 상의", [["find_clothes", { kinds: ["pants"] }], ["find_clothes", { kinds: ["top"] }]]],
    ["취향과 함께", "치마는 안 입어요. 바지 찾아 줘", [["remember_taste", { likes: false, kinds: ["skirt"] }], ["find_clothes", { kinds: ["pants"] }]]],
  ];
  test.each(between)("%s 다음에는 AI가 답한다", async (_, text, reply, options) => {
    vi.spyOn(Logger.prototype, "error").mockImplementation(() => {});
    const say = talk();
    // 같은 손님이어야 같은 대화다.
    const who = options?.who ?? "guest";
    await say("검은색 바지", { who });
    clerk.state.script = reply === null ? [] : typeof reply === "string" ? [saying(reply)] : reply instanceof Error ? [reply] : [calling(...reply)];
    expect((await say(text, { ...options, who })).at(-1)).toEqual({ type: "done" });
    expect(await asksAi(say, "흰색은?", { who })).toBe(true);
  });

  test("사진으로 찾은 것과 사진을 읽지 못한 답 다음에는 AI가 답한다", async () => {
    vi.spyOn(Logger.prototype, "error").mockImplementation(() => {});
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(20)]);
    const { origin, server } = await serve((_, response) => response.end(png));
    clerk.imageOrigins.push(origin);
    for (const seeing of ["검정 슬랙스", new Error("못 읽음")]) {
      const say = talk();
      await say("검은색 바지");
      clerk.state.seeing = seeing;
      clerk.state.script = [calling(["find_clothes", { types: ["슬랙스"], colors: ["black"] }])];
      await say("", { imageUrls: [`${origin}/a.png`] });
      expect(await asksAi(say), String(seeing)).toBe(true);
    }
    server.close();
  });

  test("AI가 조건만으로 한 번 찾은 검색은 다음 말이 이어받는다", async () => {
    const say = talk();
    clerk.state.script = [calling(["find_clothes", { kinds: ["pants"], colors: ["black"] }])];
    await say("까만 바지 같은 거 있나");
    expect(saidIn(await say("흰색은?"))[0]).toContain("흰색, 바지 조건으로");
    expect(clerk.state.heard).toHaveLength(1);
  });

  test("못 찾았다고 끝낸 검색은 이어받고, AI에게 넘긴 검색은 이어받지 않는다", async () => {
    const say = talk();
    expect(await say("1천원 이하 바지")).toContainEqual({ type: "notFound", conditions: ["1,000원 이하", "바지"] });
    expect(saidIn(await say("5만원 이하로"))[0]).toContain("50,000원 이하, 바지 조건으로");
    expect(clerk.state.heard).toEqual([]);

    clerk.state.script = [calling(["find_clothes", { maxPrice: 1_000 }]), saying("값을 올려 볼까요?")];
    await say("천원짜리 있어?");
    expect(await asksAi(say, "치마는?")).toBe(true);
  });

  test("풀고 찾은 조건은 다음 말에도 빠진 채로 이어진다", async () => {
    const say = talk();
    expect(saidIn(await say("보라색 코트"))[0]).toContain("보라색 조건에 맞는 옷이 없어서 그 조건은 뺐어요.");
    const next = saidIn(await say("치마는?"))[0]!;
    expect(next).toMatch(/^스커트 조건으로/);
    expect(clerk.state.heard).toEqual([]);
  });

  test("후기로 찾은 다음에는 후기 조건을 아는 AI가 답한다", async () => {
    const say = talk();
    expect(shownIn(await say("후기 좋은 바지"))).not.toEqual([]);
    expect(clerk.state.heard).toEqual([]);
    expect(await asksAi(say)).toBe(true);
  });

  test("색을 풀고 찾은 다음에 값을 바꾸면, 뺀 색을 아는 AI가 답한다", async () => {
    const say = talk();
    expect(saidIn(await say("보라색 코트"))[0]).toContain("보라색 조건에 맞는 옷이 없어서 그 조건은 뺐어요.");
    expect(await asksAi(say, "50만원 이하로")).toBe(true);
    expect(JSON.stringify(clerk.state.heard.at(-1))).toContain("보라색 코트");
  });

  test("같은 대화 번호라도 다른 손님은 앞의 조건을 이어받지 않는다", async () => {
    const say = talk();
    await say("검은색 바지", { who: "body" });
    for (const who of ["other", "guest", "down"]) {
      expect(await asksAi(say, "흰색은?", { who }), who).toBe(true);
      expect(JSON.stringify(clerk.state.heard.at(-1)), who).not.toContain("검은색 바지");
    }
    expect(saidIn(await say("흰색은?", { who: "body" }))[0]).toContain("흰색, 바지 조건으로");
  });
});

describe("대상", () => {
  const made = (id: string, target: Garment["target"], color: Garment["colors"][number]): Garment =>
    ({ id, name: id, brand: "가게", target, price: 10_000, kind: "outer", type: "코트", colors: [color], colorNames: [], material: "면", description: "", soldOut: false, facts: {}, sizes: [] });
  let db: PGlite;
  let store: GarmentStore;
  beforeAll(async () => {
    db = await PGlite.create({ extensions: { vector } });
    await load(db, null, [made("m-coat", "남성", "gray"), made("w-coat", "여성", "black"), made("k-coat", "키즈", "red")]);
    store = new GarmentStore(db, null);
  }, 120_000);
  afterAll(() => db.close());

  /** AI를 부르면 실패하는 서버에 말한다. */
  function start(chat: () => Promise<ReturnType<typeof calling>> = async () => { throw new Error("AI를 부름"); }) {
    const clerk = new Clerk({ chat, see: async () => "" }, store, []);
    const conversation: Conversation = { turns: [], shownIds: [], known: [] };
    return { conversation, say: async (text: string, shopper: Shopper, signal = new AbortController(), stopAt?: ClerkEvent["type"]) => {
      const events: ClerkEvent[] = [];
      const turn = await clerk.answer({ conversationId: "c", text, imageUrls: [], page: { path: "/", visibleProductIds: [] } }, shopper, conversation, signal.signal, (event) => {
        signal.signal.throwIfAborted();
        events.push(event);
        if (event.type === stopAt) signal.abort();
      });
      if (turn) conversation.turns.push(turn);
      return events;
    } };
  }

  test("손님이 말한 대상은 하나도 없어도 풀지 않는다", async () => {
    const { say } = start();
    expect(shownIn(await say("남자 코트", member))).toEqual(["m-coat"]);
    const none = await say("검은색은?", member);
    expect(saidIn(none)).toEqual(["검은색 조건에 맞는 옷이 없어서 그 조건은 뺐어요. 남성, 코트 조건으로 1벌 골라 왔어요."]);
    expect(shownIn(none)).toEqual(["m-coat"]);
    expect(shownIn(await say("아우터는?", { ...member, sex: "female" }))).toEqual(["m-coat"]);
  });

  test("다른 성별이나 아이의 옷을 찾은 다음의 \"그중에\"는 손님 치수에 견주지 않는다", async () => {
    const measured: Shopper = { ...member, bodyProfile: exampleShoppers.body.body.bodyProfile as typeof member.bodyProfile };
    const byAi = async () => calling(["find_clothes", { among: "previous" }]);
    for (const [first, id] of [["여자 코트", "w-coat"], ["키즈 코트", "k-coat"]] as const) {
      for (const [next, chat] of [["그중에 더 싼 거", undefined], ["그중에 예쁜 거", byAi]] as const) {
        const { say } = start(chat);
        expect(saidIn(await say(first, measured))[0], first).not.toContain("치수");
        const events = await say(next, measured);
        expect(shownIn(events), `${first} ${next}`).toEqual([id]);
        expect(saidIn(events)[0], `${first} ${next}`).not.toContain("치수");
      }
    }
    // 바로 앞이 아니라 더 앞에서 보여 준 옷에서 골라도 같다.
    const earlier = start(async () => calling(["find_clothes", { among: "earlier", types: ["코트"] }]));
    await earlier.say("여자 코트", measured);
    const looked = await earlier.say("아까 본 것들 중에 예쁜 거", measured);
    expect(shownIn(looked)).toEqual(["w-coat"]);
    expect(saidIn(looked)[0]).not.toContain("치수");
    // 손님이 입을 옷이면 전처럼 견준다.
    const { say } = start();
    await say("코트", measured);
    expect(saidIn(await say("그중에 더 싼 거", measured))[0]).toContain("치수");
  });

  test("맞춤 추천을 끄면 그 말부터 성별을 쓰지 않는다", async () => {
    const { say, conversation } = start();
    expect(shownIn(await say("코트", member))).toEqual(["m-coat"]);
    expect(conversation.lastSearch?.conditions.target).toBeUndefined();
    expect(shownIn(await say("검은색은?", { ...member, personalized: false }))).toEqual(["w-coat"]);
  });

  test("AI가 손님이 말한 대상을 빠뜨렸으면 이어받지 않는다", async () => {
    const answers = [calling(["find_clothes", { types: ["코트"] }])];
    const clerk = new Clerk({ chat: async () => answers.shift()!, see: async () => "" }, store, []);
    const conversation: Conversation = { turns: [[{ role: "user", content: "여자 코트" }]], shownIds: [], known: [] };
    await clerk.answer({ conversationId: "c", text: "더 긴 거", imageUrls: [], page: { path: "/", visibleProductIds: [] } }, member, conversation, new AbortController().signal, () => {});
    expect(conversation.lastSearch).toBeUndefined();
  });

  test("끊긴 답의 검색은 이어받지 않는다", async () => {
    const { say, conversation } = start();
    await say("코트", member);
    await expect(say("검은색은?", member, new AbortController(), "say")).rejects.toThrow();
    expect(conversation.lastSearch).toBeUndefined();
  });
});
