import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { noReviews } from "./app.spec-util.js";
import { samples } from "./app.spec-util.js";
import type { ClerkEvent, PageView } from "./contract.js";
import type { Garment, ReadQuery } from "./garment.js";
import { row } from "./fit/fixtures.spec-util.js";
import { readShopper } from "./shopper.js";
import { exampleShoppers } from "./shopper-examples.js";
import { notStated, runTool, type Turn } from "./tools.js";

const dress = { ...samples[0]!, id: "dress", target: "여성" as const };

/** 여성 옷 한 벌만 있는 가게 */
function turnOf(text: string) {
  const asked: ReadQuery[] = [];
  const events: ClerkEvent[] = [];
  const turn: Turn = {
    store: { find: async (query) => { asked.push(query); return [undefined, "여성"].includes(query.conditions.target) ? [dress] : []; }, byIds: async () => [], storedMeaning: async () => null, ...noReviews },
    shopper: { kind: "guest" }, page: { path: "/", visibleProductIds: [] }, conversation: { turns: [], shownIds: [], known: [] },
    text, signal: new AbortController().signal, send: (event) => { events.push(event); },
  };
  return { turn, asked, events };
}

test("사이즈가 애매하면 두 사이즈의 단추를 주고, 뚜렷하면 하나만 준다", async () => {
  const slacks = samples.find(({ id }) => id === "slacks")!;
  const labels = async (waistOfL: number, colorName?: string) => {
    // 예시 손님은 허리 80, 엉덩이 97. M은 허리 0, 엉덩이 5(점수 3)
    const garment = { ...slacks, sizes: [row("M", { waistFlatCm: 40, hipFlatCm: 51 }), row("L", { waistFlatCm: waistOfL, hipFlatCm: 52 })] };
    const { turn, events } = turnOf("이거 저한테 맞아요?");
    await runTool("measure_size", {}, { ...turn, store: { ...turn.store, byIds: async () => [garment] }, shopper: readShopper(exampleShoppers.body), page: { path: "/products/slacks", productId: "slacks", visibleProductIds: [], ...(colorName ? { colorName } : {}) } });
    return events.flatMap((event) => (event.type === "offer" ? event.offers : [])).map(({ label }) => label);
  };
  expect(await labels(41.5, "블랙")).toEqual(["블랙 M 담기", "블랙 L 담기", "블랙 M 입어 보기", "블랙 L 입어 보기"]);
  expect(await labels(41.5)).toEqual(["차콜 M 담기", "블랙 M 담기", "차콜 L 담기", "블랙 L 담기", "차콜 M 입어 보기", "차콜 L 입어 보기"]);
  expect(await labels(43, "블랙")).toEqual(["블랙 M 담기", "블랙 M 입어 보기"]);
});

test("모델이 짐작한 대상에 맞는 옷이 없으면 풀고 찾고, 풀었다고 손님에게 말한다", async () => {
  const { turn, asked, events } = turnOf("원피스 있어요?");
  await runTool("find_clothes", { kinds: ["dress"], target: "남성" }, turn);
  expect(asked.map(({ conditions }) => conditions.target)).toEqual(["남성", undefined]);
  expect(events).toEqual([{ type: "say", text: "남성 옷 가운데는 없어서 모든 옷에서 찾았어요. 원피스 조건으로 1벌 골라 왔어요." }, { type: "products", productIds: ["dress"] }]);
});

test("찾은 옷을 말할 때 실제로 쓴 조건만 말한다", async () => {
  const saidFor = async (raw: Record<string, unknown>, over: Partial<Turn> = {}, text = "골라 주세요") => {
    const { turn, events } = turnOf(text);
    await runTool("find_clothes", raw, { ...turn, store: { ...turn.store, byIds: async () => [dress] }, ...over });
    return events.flatMap((event) => (event.type === "say" ? [event.text] : [])).join(" ");
  };
  expect(await saidFor({ target: "여성", season: "summer", colors: ["black", "red"], notColors: ["blue"], minPrice: 30_000, maxPrice: 39_999, types: ["니트"] }))
    .toBe("여성, 여름, 검은색, 빨간색, 파란색 빼고, 30,000원에서 39,999원, 니트 조건으로 1벌 골라 왔어요.");
  expect(await saidFor({ kinds: ["top", "outer"], minPrice: 30_000, rest: "단정한" }, {}, "3만원 넘는 단정한 상의나 겉옷")).toBe("30,000원 이상, 상의, 아우터 조건에서 말씀하신 것에 가까운 옷으로 1벌 골라 왔어요.");
  expect(await saidFor({ rest: "후리스" })).toBe("말씀하신 것에 가까운 옷으로 1벌 골라 왔어요.");
  // 함께 입을 옷의 종류와 색은 모델이 골랐을 수 있어 말하지 않는다.
  const page = { path: "/products/dress", productId: "dress", visibleProductIds: ["dress"] };
  expect(await saidFor({ goesWith: "dress", colors: ["black"], maxPrice: 50_000, rest: "단정한" }, { page })).toBe(`${dress.name}에 어울리는 50,000원 이하 옷으로 1벌 골라 왔어요.`);
  expect(await saidFor({ among: "visible", cheapestFirst: true }, { page })).toBe("화면에 있는 옷 가운데 말씀하신 것에 가까운 옷으로 1벌 골라 왔어요. 싼 것부터 보여 드릴게요.");
  for (const [who, why] of [["guest", "로그인하지 않으셔서"], ["noBody", "치수를 아직 몰라서"]] as const) {
    expect(await saidFor({ kinds: ["pants"], fitsMe: true }, { shopper: readShopper(exampleShoppers[who]) })).toBe(`${why} 몸에 맞는지는 거르지 못했어요. 바지 조건으로 1벌 골라 왔어요.`);
  }
  expect(await saidFor({ kinds: ["pants"], fitsMe: true }, { shopper: { kind: "unknown" } })).toContain("치수를 불러오지 못해서");
});

test("짧은 상품 정보는 적힌 그대로 말하고, 짐작한 값은 짐작이라고 말하고, 길면 모델에게 맡긴다", async () => {
  const read = async (field: string, value: string) => {
    const { turn, events } = turnOf("궁금해요");
    const store = { ...turn.store, byIds: async () => [{ ...dress, facts: { [field]: value } }] };
    const { ends } = await runTool("read_product", { field, about: "그것" }, { ...turn, store, page: { path: "/", productId: "dress", visibleProductIds: [] } });
    return { ends, said: events.flatMap((event) => (event.type === "say" ? [event.text] : [])) };
  };
  expect(await read("thickness", "보통")).toEqual({ ends: true, said: ["두께는 '보통'이라고 적혀 있어요."] });
  expect(await read("material", "면 100%")).toEqual({ ends: true, said: ["소재는 '면 100%'라고 적혀 있어요."] });
  expect(await read("waistBanding", "전체 (사진을 보고 짐작함)")).toEqual({ ends: true, said: ["허리 밴딩은 있는 것으로 보여요. 사진을 보고 짐작한 거예요."] });
  expect(await read("waistBanding", "없음 (사진을 보고 짐작함)")).toEqual({ ends: true, said: ["허리 밴딩은 없는 것으로 보여요. 사진을 보고 짐작한 거예요."] });
  expect(await read("material", "면".repeat(120))).toMatchObject({ ends: true });
  expect(await read("material", "면".repeat(121))).toEqual({ ends: undefined, said: [] });
  expect(await read("reviews", "좋아요")).toEqual({ ends: undefined, said: [] });
});

test("손님이 말한 대상과 아이 옷은 풀지 않는다", async () => {
  for (const [text, target] of [["남자 원피스 있어요?", "남성"], ["원피스 있어요?", "키즈"]]) {
    const { turn, asked, events } = turnOf(text!);
    expect(await runTool("find_clothes", { kinds: ["dress"], target }, turn), text).toEqual({ content: { found: [] }, ends: true });
    expect(asked).toHaveLength(1);
    expect(events).toEqual([]);
  }
});

test("모델이 대상을 빠뜨리면 아이에게 입히는 말이 분명할 때만 키즈로 채운다", async () => {
  const targetFor = async (text: string, raw: Record<string, unknown> = {}) => {
    const { turn, asked } = turnOf(text);
    await runTool("find_clothes", raw, turn);
    return asked[0]!.conditions.target;
  };
  for (const text of ["아이 입힐 겨울 바지", "아기 패딩", "아이가 입을 바지 있어요?", "아이한테 입힐 옷", "키즈 후드티", "아이 겨울 바지", "유아용 검은색 바지", "아이들 옷 보여 주세요", "아기 패딩 어때요?"]) expect(await targetFor(text), text).toBe("키즈");
  for (const text of ["아기자기한 원피스", "아이랑 놀 때 입을 바지", "아이보리 니트", "아이 등원시킬 때 입을 바지", "키즈 카페 갈 때 편한 바지", "아기 엄마가 입을 원피스", "아이 옷 말고 바지", "아이 옷이랑 맞춰 입을 원피스", "아기 옷 같은 원피스", "아이 옷 갈아입힐 때 편한 상의", "아이 옷 사면서 제가 입을 바지도", "조카 결혼식에 입을 원피스", "아들 정장 바지", "바지"]) expect(await targetFor(text), text).toBeUndefined();
});

test("모델이 적은 대상은 아이 옷이라는 말로 바꾸지 않는다", async () => {
  const { turn, asked } = turnOf("아이 입힐 바지");
  await runTool("find_clothes", { kinds: ["pants"], target: "여성" }, turn);
  expect(asked[0]!.conditions.target).toBe("여성");
});

test("아이 옷으로 채운 뒤 옷이 없으면 대상을 풀어 어른 옷을 찾지 않는다", async () => {
  const { turn, asked } = turnOf("아이 입힐 겨울 바지");
  expect(await runTool("find_clothes", { kinds: ["pants"], season: "winter" }, turn)).toEqual({ content: { found: [] }, ends: true });
  // 계절은 풀어 보지만 대상은 풀지 않는다.
  expect(asked.map(({ conditions }) => [conditions.target, conditions.season])).toEqual([["키즈", "winter"], ["키즈", undefined]]);
});

test("이 중에 별로라며 다른 종류의 옷을 찾으면 보여 준 옷에서만 고르지 않는다", async () => {
  const isAmongShown = async (text: string) => {
    const { turn, events } = turnOf(text);
    await runTool("find_clothes", { colors: ["black"] }, { ...turn, conversation: { ...turn.conversation, shownIds: ["dress"] } });
    return events.some((event) => event.type === "say" && event.text.startsWith("보여 드린 옷 가운데"));
  };
  for (const text of ["이 중에 검정 있어요?", "그중에 다른 코트보다 싼 거", "그중에 다른 검정 코트보다 싼 거", "그중에 다른 반팔티보다 싼 거", "이 중에 다른 색 원피스 있어요?", "그중에 색이 다른 겨울 코트"]) expect(await isAmongShown(text), text).toBe(true);
  for (const word of ["바지", "겉옷", "아우터", "치마", "스커트", "원피스", "재킷", "코트", "니트", "검정 아우터", "겨울 검은색 코트"]) expect(await isAmongShown(`이 중에 별로예요. 검정으로 다른 ${word}`), word).toBe(false);
});

test("손님이 종류를 말하지 않았고 다른 단서도 없으면 모델이 짐작한 종류로 좁히지 않는다", async () => {
  const kindsFor = async (text: string, over: Partial<Turn> = {}, rest = "후리스, 플리스") => {
    const { turn, asked } = turnOf(text);
    await runTool("find_clothes", { kinds: ["outer"], rest }, { ...turn, ...over });
    return asked[0]!.conditions.kinds;
  };
  expect(await kindsFor("후리스")).toBeUndefined();
  for (const text of ["후리스 자켓", "후리스 잠바"]) expect(await kindsFor(text), text).toEqual(["outer"]);
  // 보던 옷, 앞의 대화, 사진에서 종류를 알았을 수 있다. 찾을 말이 없으면 종류라도 있어야 한다.
  const { conversation } = turnOf("").turn;
  expect(await kindsFor("비슷한 거", { page: { path: "/products/coat", productId: "coat", visibleProductIds: [] } })).toEqual(["outer"]);
  expect(await kindsFor("더 따뜻한 거", { conversation: { ...conversation, turns: [[{ role: "user", content: "겉옷 보여 줘" }]] } })).toEqual(["outer"]);
  expect(await kindsFor("이런 거", { hasPhoto: true })).toEqual(["outer"]);
  expect(await kindsFor("아무거나", {}, "")).toEqual(["outer"]);
});

test("모델이 종류를 빠뜨리면 손님이 말한 종류로 채우고, 빼 달라고 한 종류는 채우지 않는다", async () => {
  const conditionsFor = async (text: string, raw: Record<string, unknown> = {}) => {
    const { turn, asked } = turnOf(text);
    await runTool("find_clothes", { rest: "힙한", ...raw }, turn);
    return asked[0]!.conditions;
  };
  expect(await conditionsFor("힙한 바지")).toEqual({ kinds: ["pants"] });
  expect(await conditionsFor("힙한 바지", { types: ["카고팬츠"] })).toEqual({ types: ["카고팬츠"] });
  // 다른 재킷을 찾는 말은 재킷을 빼 달라는 말이 아니다.
  expect(await conditionsFor("힙한 다른 재킷")).toEqual({ kinds: ["outer"] });
  expect(await conditionsFor("아이 입힐 다른 원피스")).toMatchObject({ target: "키즈" });
  for (const text of ["바지 말고 힙한 거", "치마는 싫고 시원한 거", "바지는 안 입어요. 편한 거 추천해 주세요", "치마 제외하고 시원한 거", "바지랑 같이 입을 후리스"]) expect(await conditionsFor(text), text).toEqual({});
});

/** 치수를 넣은 손님이 슬랙스(차콜, 블랙, 베이지)의 사이즈를 물었을 때 */
async function measure(text: string, page: Partial<PageView> = {}, over: Partial<Garment> = {}) {
  const slacks = { ...samples.find(({ id }) => id === "slacks")!, ...over };
  const { turn, events } = turnOf(text);
  const shopper = { kind: "member", id: "body", personalized: true, taste: null, sex: "male", bodyProfile: exampleShoppers.body.body.bodyProfile } as Turn["shopper"];
  await runTool("measure_size", { productId: "slacks" }, { ...turn, shopper, page: { path: "/products/slacks", productId: "slacks", visibleProductIds: [], ...page }, store: { ...turn.store, byIds: async () => [slacks] } });
  return events;
}
const labels = async (...given: Parameters<typeof measure>) => (await measure(...given)).flatMap((event) => (event.type === "offer" ? event.offers.map(({ label }) => label) : []));

test("담기와 입어 보기 단추: 손님이 말한 색, 화면에서 고른 색 순서로 따른다", async () => {
  expect(await labels("저한테 맞는 걸로 담아 줘", { colorName: "블랙" })).toEqual(["블랙 M 담기", "블랙 M 입어 보기"]);
  expect(await labels("베이지로 담아 줘", { colorName: "블랙" })).toEqual(["베이지 M 담기", "베이지 M 입어 보기"]);
  const all = ["차콜 M 담기", "블랙 M 담기", "베이지 M 담기", "차콜 M 입어 보기"];
  // 이 옷의 색 이름과 다르게 말했거나, 없는 색이거나, 다른 옷 화면에서 고른 색이면 좁히지 않는다.
  expect(await labels("회색으로 담아 줘", { colorName: "블랙" })).toEqual(all);
  expect(await labels("저한테 맞아요?", { colorName: "핑크" })).toEqual(all);
  expect(await labels("저한테 맞아요?", { productId: "other", visibleProductIds: ["slacks"], colorName: "블랙" })).toEqual(all);
});

test("담기와 입어 보기 단추: 싫다고 한 색은 뺀다", async () => {
  const beige = ["베이지 M 담기", "베이지 M 입어 보기"];
  for (const text of ["블랙 말고 베이지로 담아 줘", "블랙은 싫고 베이지로", "블랙색 빼고 베이지요", "블랙보다 베이지로 담아 줘", "차콜이랑 블랙 말고 베이지로", "블랙도 차콜도 싫고 베이지", "베이지로 담아 줘, 블랙은 별로예요"]) expect(await labels(text), text).toEqual(beige);
  const others = ["차콜 M 담기", "베이지 M 담기", "차콜 M 입어 보기"];
  // 싫은 색만 말했으면 나머지 색을 모두 보여 준다. 화면에서 고른 색이 바로 그 색이어도, "검정"이라고 불러도 같다.
  for (const text of ["블랙 말고 담아 줘", "검정 말고 담아 줘"]) expect(await labels(text, { colorName: "블랙" }), text).toEqual(others);
  // 같은 회색이라도 이 옷의 다른 색 이름을 콕 집어 싫다고 한 것이면 그 색만 뺀다.
  expect(await labels("차콜 말고 담아 줘", {}, { colorNames: ["차콜", "그레이"] })).toEqual(["그레이 M 담기", "그레이 M 입어 보기"]);
  expect(await labels("블랙 말고 담아 줘", {}, { colorNames: ["블랙"] })).toEqual(["비슷한 옷 보여 줘"]);
  // 빈칸을 길게 넣은 말에도 서버가 멈추지 않는다.
  const started = performance.now();
  await labels(`블랙${" ".repeat(990)}x`);
  expect(performance.now() - started).toBeLessThan(200);
  // 싫다는 말이 아니면 빼지 않는다.
  for (const text of ["블랙 안 되나요?", "블랙 있으면 담아 줘"]) expect(await labels(text), text).toEqual(["블랙 M 담기", "블랙 M 입어 보기"]);
  expect(await labels("블랙 아니면 베이지로 담아 줘")).toEqual(["블랙 M 담기", "베이지 M 담기", "블랙 M 입어 보기"]);
});

test("품절인 옷은 사이즈는 재 주지만 담기 단추를 주지 않는다", async () => {
  const events = await measure("저한테 맞아요?", {}, { soldOut: true });
  expect(events).toContainEqual(expect.objectContaining({ type: "say", text: expect.stringMatching(/^M이 맞아요\..* 지금은 품절이라 담을 수 없어요\.$/) }));
  expect(events.at(-1)).toEqual({ type: "offer", offers: [{ kind: "say", label: "비슷한 옷 보여 줘" }] });
});

test("예시 손님으로 켜서 쇼핑몰 서버가 없으면 색 이름이 없는 옷은 담기 단추를 주지 않는다", async () => {
  expect(await labels("담아 줘", {}, { colorNames: [] })).toEqual(["비슷한 옷 보여 줘"]);
});

test("판매자에게 묻는 질문을 화면과 같은 이름으로 묶는다", () => {
  const web = readFileSync(new URL("../../web/src/features/clerk/answer-question.ts", import.meta.url), "utf8");
  const topicOf = (...[field, about]: [Parameters<typeof notStated>[1], string]) => {
    const { turn, events } = turnOf("궁금해요");
    notStated(dress, field, about, turn);
    return events.flatMap((event) => (event.type === "offer" ? event.offers : [])).flatMap((offer) => (offer.kind === "askSeller" ? offer.topic : []));
  };
  const shared = [["material", "소재", "fabric"], ["thickness", "두께", "thick"], ["stretch", "신축성", "stretch"], ["washing", "세탁", "wash"], ["sizeChart", "사이즈", "size"], ["other", "배송", "delivery"], ["other", "교환과 환불", "return"], ["other", "비침", "sheer"], ["other", "밑단 수선", "hem"]] as const;
  for (const [field, about, topic] of shared) {
    expect(topicOf(field, about)).toEqual([topic]);
    expect(web).toContain(`{ topic: "${topic}",`);
  }
  expect(topicOf("other", "원산지")).toEqual(["other:원산지"]);
});
