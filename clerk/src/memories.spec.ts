import type { RequestListener } from "node:http";
import { Logger } from "@nestjs/common";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { calling, heardText, saying, serve, startClerk } from "./app.spec-util.js";
import type { ClerkEvent, NewMemory } from "./contract.js";
import { garment, row, shopper as profileOf } from "./fit/fixtures.spec-util.js";
import type { Garment } from "./garment.js";
import { arrangeBy, findMemories } from "./memories.js";
import { readTastes } from "./search/read-tastes.js";
import type { Shopper } from "./shopper.js";
import { runTool, type Turn } from "./tools.js";

/* 손님이 늘 좋아하거나 피하는 옷을 알아듣고, 이번 대화와 다음 방문의 옷 순서에 쓴다. */

const noSkirt: NewMemory = { text: "스커트는 안 입어요", likes: false, conditions: { kinds: ["skirt"] } };
const likesSkirt: NewMemory = { text: "스커트를 좋아해요", likes: true, conditions: { kinds: ["skirt"] } };
const noRed: NewMemory = { text: "빨간색은 피해요", likes: false, conditions: { colors: ["red"] } };
const likesBlack: NewMemory = { text: "검은색을 좋아해요", likes: true, conditions: { colors: ["black"] } };
const noKnit: NewMemory = { text: "니트는 안 입어요", likes: false, conditions: { types: ["니트"] } };
const under = (maxPrice: number, over: NewMemory["conditions"] = {}): NewMemory => ({ text: "값", likes: true, conditions: { ...over, maxPrice } });

const wear = (id: string, over: Partial<Garment> = {}): Garment => ({ ...garment("pants", [row("M")]), id, name: id, ...over });

// ---------- 알아듣기 ----------

test("취향마다 저장할 문장과 조건이 정해져 있고, 손님의 사정은 옮겨 적지 않는다", () => {
  const rows: [text: string, raw: Record<string, unknown>, memory: NewMemory][] = [
    ["다리가 굵어서 치마는 안 입어요", { likes: false, kinds: ["skirt"] }, noSkirt],
    ["빨간색은 싫어해요", { likes: false, colors: ["red"] }, noRed],
    ["니트 좋아해요", { likes: true, types: ["니트"] }, { text: "니트를 좋아해요", likes: true, conditions: { types: ["니트"] } }],
    ["5만 원 아래만 사요", { likes: true, maxPrice: 50_000 }, { text: "50,000원 아래로 봐요", likes: true, conditions: { maxPrice: 50_000 } }],
    ["바지는 5만 원 아래로만 봐요", { likes: true, kinds: ["pants"], maxPrice: 50_000 }, { text: "바지는 50,000원 아래로 봐요", likes: true, conditions: { kinds: ["pants"], maxPrice: 50_000 } }],
    ["검은색 바지는 안 입어요", { likes: false, kinds: ["pants"], colors: ["black"] }, { text: "검은색 바지는 안 입어요", likes: false, conditions: { kinds: ["pants"], colors: ["black"] } }],
    // 넘는 것이 싫다는 말도 그 값 아래로 적는다. 모델이 피한다고 적어도 같다.
    ["10만 원 넘는 옷은 안 사요", { likes: false, maxPrice: 100_000 }, { text: "100,000원 아래로 봐요", likes: true, conditions: { maxPrice: 100_000 } }],
    ["50,000원 아래만 사요", { likes: true, maxPrice: 50_000 }, { text: "50,000원 아래로 봐요", likes: true, conditions: { maxPrice: 50_000 } }],
    ["저 치마 안 입어요", { likes: false, kinds: ["skirt"] }, noSkirt],
    // 말이 분명하면 모델이 거꾸로 적어도 손님의 말을 따른다.
    ["치마는 안 입어요", { likes: true, kinds: ["skirt"] }, noSkirt],
    ["치마는 안 입고 바지는 좋아해요", { kinds: ["skirt"] }, noSkirt],
    // AI가 넓게 적거나 색을 빠뜨려도 손님이 말한 만큼만 기억한다.
    ["청바지는 안 입어요", { likes: false, kinds: ["pants"] }, { text: "청바지는 안 입어요", likes: false, conditions: { types: ["청바지"] } }],
    ["검은색 바지는 안 입어요", { likes: false, kinds: ["pants"] }, { text: "검은색 바지는 안 입어요", likes: false, conditions: { kinds: ["pants"], colors: ["black"] } }],
    ["패딩은 부해 보여서 안 입어요", { likes: false, types: ["패딩"] }, { text: "패딩은 안 입어요", likes: false, conditions: { types: ["패딩"] } }],
    ["불편해서 치마는 잘 안 입어요ㅎㅎ", { likes: false, kinds: ["skirt"] }, noSkirt],
    ["저는 바지만 입어요", { likes: true, kinds: ["pants"] }, { text: "바지를 좋아해요", likes: true, conditions: { kinds: ["pants"] } }],
    ["코트는 비싸서 10만 원 이하만 사요", { likes: true, types: ["코트"], maxPrice: 100_000 }, { text: "코트는 100,000원 아래로 봐요", likes: true, conditions: { types: ["코트"], maxPrice: 100_000 } }],
    ["치마는 안 입어요. 따뜻한 바지 추천해 주세요", { likes: false, kinds: ["skirt"] }, noSkirt],
    ["치마는 안 입으니까 다른 옷 추천해 줘", { likes: false, kinds: ["skirt"] }, noSkirt],
    ["치마는 안 입는데 바지 있어요?", { likes: false, kinds: ["skirt"] }, noSkirt],
    ["검은색 옷을 주로 입어요", { likes: true, colors: ["black"] }, likesBlack],
    ["3만 원에서 5만 원 사이만 사요", { likes: true, maxPrice: 50_000 }, { text: "50,000원 아래로 봐요", likes: true, conditions: { maxPrice: 50_000 } }],
  ];
  for (const [text, raw, memory] of rows) expect(readTastes(raw, text), text).toEqual([memory]);
});

test("좋아하는 것과 피하는 것, 종류와 자세한 종류를 함께 말하면 나눠서 기억한다", () => {
  const text = "치마는 안 입고 검은색 좋아해요";
  expect(readTastes({ likes: false, kinds: ["skirt"] }, text)).toEqual([noSkirt]);
  expect(readTastes({ likes: true, colors: ["black"] }, text)).toEqual([likesBlack]);
  // 한 조건에 함께 넣으면 "치마이면서 니트인 옷"이 되어 아무 옷에도 맞지 않는다.
  expect(readTastes({ likes: false, kinds: ["skirt"], types: ["니트"] }, "치마랑 니트는 안 입어요")).toEqual([noSkirt, noKnit]);
  expect(readTastes({ likes: false, kinds: ["skirt"], colors: ["red"] }, "치마랑 빨간색은 싫어요")).toEqual([noSkirt, noRed]);
  // AI가 한 번에 적어도 피하는 것을 가격에 붙이지 않는다.
  expect(readTastes({ likes: false, kinds: ["skirt"], maxPrice: 50_000 }, "치마는 안 입고 5만 원 아래만 사요")).toEqual([noSkirt, { text: "50,000원 아래로 봐요", likes: true, conditions: { maxPrice: 50_000 } }]);
});

test("낱말만 보면 거꾸로 읽기 쉬운 말은 AI도 같은 뜻으로 알아들었을 때만 기억한다", () => {
  const likesPants: NewMemory = { text: "바지를 좋아해요", likes: true, conditions: { kinds: ["pants"] } };
  const rows: [text: string, raw: Record<string, unknown>, memory: NewMemory][] = [
    ["바지밖에 안 입어요", { likes: true, kinds: ["pants"] }, likesPants],
    ["바지 말고는 안 입어요", { likes: true, kinds: ["pants"] }, likesPants],
    ["검은색밖에 안 입어요", { likes: true, colors: ["black"] }, likesBlack],
    ["검은색 아니면 안 입어요", { likes: true, colors: ["black"] }, likesBlack],
    ["치마는 좋아하진 않아요", { likes: false, kinds: ["skirt"] }, noSkirt],
    ["치마는 좋아하는 편이 아니에요", { likes: false, kinds: ["skirt"] }, noSkirt],
  ];
  for (const [text, raw, memory] of rows) {
    expect(readTastes(raw, text), text).toEqual([memory]);
    expect(readTastes({ ...raw, likes: !raw.likes }, text), text).toEqual([]);
  }
  // 싫지 않다는 말은 좋아한다는 말도 아니다.
  for (const text of ["치마 싫어하지 않아요", "치마 안 싫어해요", "치마를 안 입지는 않아요"]) for (const likes of [true, false]) expect(readTastes({ likes, kinds: ["skirt"] }, text), text).toEqual([]);
});

test("손님의 말에 없는 것, 넓혀 적은 것, 취향이 아닌 말은 기억하지 않는다", () => {
  const rows: [text: string, raw: Record<string, unknown>][] = [
    ["치마는 안 입어요", { likes: false, colors: ["red"] }],
    ["5만 원 아래만 사요", { likes: true, kinds: ["pants"] }],
    ["미니스커트는 안 입어요", { likes: false, kinds: ["skirt"] }],
    ["재킷은 안 입어요", { likes: false, kinds: ["outer"] }],
    ["이 바지 별로예요", { likes: false, kinds: ["pants"] }],
    ["이거 빨간색이라 싫어요", { likes: false, colors: ["red"] }],
    ["치마 말고 바지 보여 줘", { likes: false, kinds: ["skirt"] }],
    ["화려한 거 싫어요", { likes: false }],
    ["치마는 안 입어 봤어요", { likes: false, kinds: ["skirt"] }],
    ["바지가 별로 안 비싸네요", { likes: false, kinds: ["pants"] }],
    ["10만 원 이상만 사요", { likes: true, maxPrice: 100_000 }],
    ["안 비싼 것만 사요", { likes: true, maxPrice: 30_000 }],
    ["치마는 안 입어요", { likes: false, kinds: "skirt", maxPrice: "많이" }],
    // 좁은 말을 바지 전부, 스커트 전부, 코트 전부로 넓히지 않는다.
    ["통 넓은 바지는 안 입어요", { likes: false, kinds: ["pants"] }],
    ["붙는 바지는 안 입어요", { likes: false, kinds: ["pants"] }],
    ["나팔바지는 안 입어요", { likes: false, kinds: ["pants"] }],
    ["꽃무늬 치마는 싫어요", { likes: false, kinds: ["skirt"] }],
    ["트렌치코트는 안 입어요", { likes: false, types: ["코트"] }],
    ["슬랙스 바지는 안 입어요", { likes: false, kinds: ["pants"] }],
    ["겨울에 치마는 안 입어요", { likes: false, kinds: ["skirt"] }],
    ["집에서 바지만 입어요", { likes: true, kinds: ["pants"] }],
    ["바지 사이즈가 싫어요", { likes: false, kinds: ["pants"] }],
    ["이런 바지 별로예요", { likes: false, kinds: ["pants"] }],
    ["저 바지 별로예요", { likes: false, kinds: ["pants"] }],
    ["니트가 별로 없어서 하나 사려고요", { likes: false, types: ["니트"] }],
    ["부담 없는 바지 보여 줘", { likes: false, kinds: ["pants"] }],
    ["바지보다 치마를 좋아해요", { likes: true, kinds: ["skirt"] }],
    ["원래 치마는 안 입었는데 요즘은 입어요", { likes: false, kinds: ["skirt"] }],
    ["치마 안 입어요?", { likes: false, kinds: ["skirt"] }],
    ["치마 안 입어 봤는데 어울릴까요?", { likes: false, kinds: ["skirt"] }],
    ["엄마는 치마를 안 입으세요", { likes: false, kinds: ["skirt"] }],
    // 손님이 말한 값이 아니거나 뜻이 반대인 가격
    ["바지는 5만 원 아래, 코트는 20만 원 아래로만 봐요", { likes: true, kinds: ["pants"], maxPrice: 50_000 }],
    ["5만 원 아래는 안 사요", { likes: false, maxPrice: 50_000 }],
    ["0만 원 아래만 사요", { likes: true, maxPrice: 0 }],
    ["5만 원 아래 바지 보여 줘", { likes: true, kinds: ["pants"], maxPrice: 50_000 }],
    [`${"9".repeat(400)}원 아래만 사요`, { likes: true, maxPrice: 1 }],
  ];
  for (const [text, raw] of rows) expect(readTastes(raw, text), text).toEqual([]);
});

test("문장에 모르는 말이 하나라도 있으면, 아는 부분만 떼어 기억하지 않는다", () => {
  const noKind = (...kinds: string[]) => ({ likes: false, kinds });
  const noType = (...types: string[]) => ({ likes: false, types });
  const color = (likes: boolean, ...colors: string[]) => ({ likes, colors });
  const rows: [text: string, raw: Record<string, unknown>][] = [
    // 때, 곳, 길이를 빼면 늘 안 입는 것이 된다.
    ["겨울에는 추워서 치마는 안 입어요", noKind("skirt")], ["여름에는 더워서 청바지는 안 입어요", noType("청바지")], ["회사에서는 눈치 보여서 반바지는 안 입어요", noType("반바지")],
    ["출근할 때는 불편해서 치마는 안 입어요", noKind("skirt")], ["치마는 짧으면 불편해서 안 입어요", noKind("skirt")], ["원피스는 겨울에 추워서 안 입어요", noType("원피스")],
    ["임신 중이라서 청바지는 안 입어요", noType("청바지")], ["겨울에는 추우니까 치마는 안 입어요", noKind("skirt")], ["치마는 안 입어요 겨울에는", noKind("skirt")],
    ["결혼식 가는데 흰색은 피하고 싶어요", color(false, "white")], ["면접 보러 가는데 청바지는 피하려고요", noType("청바지")], ["오늘은 비가 오니까 치마는 안 입고 바지 입을래요", noKind("skirt")],
    // 있어서 안 사는 것은 싫은 것이 아니다.
    ["패딩은 이미 있어서 안 사요", noType("패딩")], ["코트는 작년에 사서 안 사요", noType("코트")], ["청바지는 안 사요", noType("청바지")], ["바지는 안 사고 상의만 볼게요", noKind("pants")],
    // 다음 절이 앞의 말을 뒤집거나 예외를 둔다.
    ["치마 좋아하는데 안 어울려서 안 입어요", noKind("skirt")], ["치마를 좋아하지만 잘 안 입어요", noKind("skirt")], ["치마 싫어해서 그런 건 아니에요", { likes: true, kinds: ["skirt"] }],
    ["치마를 안 입고 다니는 건 아니에요", { likes: true, kinds: ["skirt"] }], ["항상 검은색만 입는데 이제 질려요", color(true, "black")], ["검은색만 입는데 다른 색도 입어 보고 싶어요", color(true, "black")],
    ["바지는 안 입는데 청바지는 입어요", noKind("pants")], ["치마는 안 입는데 롱스커트는 입어요", noKind("skirt")], ["바지는 안 입어요. 청바지만 빼고요", noKind("pants")],
    ["5만 원 넘는 건 안 사는데 코트는 괜찮아요", { likes: true, maxPrice: 50_000 }], ["치마는 안 입어요. 아니다, 치마 좋아해요", noKind("skirt")],
    ["바지가 편해서 치마는 안 입어요", noKind("skirt")], ["검은색이 편해서 바지는 안 입어요", noKind("pants")],
    // 아니라는 말
    ["빨간색은 부담스럽지 않아요", color(true, "red")], ["빨간색도 피하지 않아요", color(true, "red")], ["빨간색은 안 피해요", color(true, "red")], ["흰색이 별로인 건 아니에요", color(true, "white")],
    ["치마를 입지 않는 건 아니에요", { likes: true, kinds: ["skirt"] }], ["치마 싫어하는 건 전혀 아니에요", { likes: true, kinds: ["skirt"] }], ["검은색만 입는 건 아니에요", color(true, "black")], ["치마만 입지는 않아요", { likes: true, kinds: ["skirt"] }],
    ["빨간색 아닌 옷만 입어요", color(false, "red")], ["치마 아닌 것만 입어요", noKind("skirt")], ["검은색 아닌 걸 좋아해요", color(false, "black")],
    // 뜻이 반대인 가격
    ["5만 원 아래는 안 좋아해요", { likes: false, maxPrice: 50_000 }], ["10만 원 이하는 별로 안 좋아해요", { likes: false, maxPrice: 100_000 }], ["10만 원 이상 아니면 안 사요", { likes: true, maxPrice: 100_000 }],
    ["10만 원 이상밖에 안 사요", { likes: true, maxPrice: 100_000 }], ["10만 원 이상은 부담스럽지 않아요", { likes: true, maxPrice: 100_000 }], ["10만 원 넘는 옷도 싫지 않아요", { likes: true, maxPrice: 100_000 }],
    ["코트는 10만 원 이하만 찾아요", { likes: true, types: ["코트"], maxPrice: 100_000 }], ["3만 원대만 사요", { likes: true, maxPrice: 39_999 }],
    // 묻는 말
    ["치마는 별로일까요", noKind("skirt")], ["빨간색 별로인가요", color(false, "red")], ["빨간색은 별로예요...?", color(false, "red")], ["치마는 별로예요 ?", noKind("skirt")],
    // 남의 이야기
    ["며느리 옷 고르는데 치마는 안 입어요", noKind("skirt")], ["애인 옷 찾는데 검은색만 입어요", color(true, "black")], ["룸메가 그러는데 치마는 안 입는대요", noKind("skirt")], ["치마는 안 입는대요", noKind("skirt")],
    // 한 가지 색조나 모양을 색과 종류 전부로 넓히지 않는다.
    ["하늘색은 안 입어요", color(false, "blue")], ["와인색은 싫어요", color(false, "red")], ["연청 바지는 안 입어요", { ...noKind("pants"), colors: ["blue"] }], ["와이셔츠는 안 입어요", noType("셔츠")], ["하의는 안 입어요", noKind("pants")],
    ["빨간색은 안 입는데 와인색은 좋아해요", color(false, "red")], ["빨간색 느낌 치마는 안 입어요", { ...noKind("skirt"), colors: ["red"] }],
    // 물음에 답하는 말과 보고 있는 옷
    ["네, 검은색 좋아요", color(true, "black")], ["저 코트는 부담스러워요", noType("코트")], ["저 바지는 싫어요", noKind("pants")], ["바지가 별로네요", noKind("pants")], ["일단 바지만 봐요", { likes: true, kinds: ["pants"] }],
  ];
  for (const [text, raw] of rows) expect(readTastes(raw, text), text).toEqual([]);
});

test("보고 있는 옷 이야기와 취향을 함께 말하면 취향만 기억한다", () => {
  expect(readTastes({ likes: false, kinds: ["skirt"] }, "이 바지 예쁘네요. 치마는 안 입어요. 3.5만 원 정도면 좋겠어요")).toEqual([noSkirt]);
});

// ---------- 순서 ----------

const arranged = (garments: Garment[], memories: NewMemory[], fits?: (garment: Garment) => boolean, count = 6) => {
  const { arrange, why } = arrangeBy(memories, count, fits);
  return { ids: arrange(garments).map(({ id }) => id).join(" "), why: why() };
};

test("피하는 옷은 뒤로, 좋아하는 옷은 앞으로 가고 까닭을 말한다. 빼지 않는다", () => {
  const rack = [wear("치마", { kind: "skirt" }), wear("바지"), wear("니트", { kind: "top", type: "니트", colors: ["black"], price: 90_000 })];
  expect(arranged(rack, [noSkirt])).toEqual({ ids: "바지 니트 치마", why: " 스커트는 안 입으신다고 해서 뒤에 뒀어요." });
  expect(arranged(rack, [likesBlack])).toEqual({ ids: "니트 치마 바지", why: " 검은색을 좋아하신다고 해서 앞에 뒀어요." });
  expect(arranged(rack.toReversed(), [under(50_000)])).toEqual({ ids: "바지 치마 니트", why: " 50,000원 아래로 보신다고 해서 더 비싼 옷은 뒤에 뒀어요." });
  expect(arranged(rack.toReversed(), [under(50_000, { kinds: ["pants"] })])).toEqual({ ids: "니트 바지 치마", why: "" });
  expect(arranged(rack, [noSkirt, likesBlack])).toEqual({ ids: "니트 바지 치마", why: " 말씀하신 취향에 맞춰 순서를 바꿨어요." });
});

test("취향 때문에 보여 줄 옷이 달라지지 않았으면 까닭을 말하지 않는다", () => {
  expect(arranged([wear("바지"), wear("치마", { kind: "skirt" })], [noSkirt]).why).toBe("");
  // 치마가 처음부터 보여 줄 두 벌 밖에 있었다.
  expect(arranged([wear("a"), wear("b"), wear("치마", { kind: "skirt" }), wear("c")], [noSkirt], undefined, 2)).toEqual({ ids: "a b c 치마", why: "" });
  expect(arranged([wear("치마", { kind: "skirt" }), wear("a"), wear("b")], [noSkirt], undefined, 2).why).toBe(" 스커트는 안 입으신다고 해서 뒤에 뒀어요.");
});

test("같은 것을 두고 말이 바뀌면 나중 말을 따르고, 다른 것에 대한 말은 함께 지킨다", () => {
  const rack = [wear("바지"), wear("검은 치마", { kind: "skirt", colors: ["black"], price: 70_000 })];
  expect(arranged(rack, [likesSkirt, noSkirt]).ids).toBe("검은 치마 바지");
  expect(arranged(rack.toReversed(), [noSkirt, likesSkirt]).ids).toBe("바지 검은 치마");
  // 검은색을 나중에 좋아한다고 했어도 치마를 입겠다는 말은 아니다.
  expect(arranged(rack.toReversed(), [likesBlack, noSkirt]).ids).toBe("바지 검은 치마");
  expect(arranged(rack.toReversed(), [likesBlack, under(50_000)]).ids).toBe("바지 검은 치마");
  // 10만 원으로 올렸으면 앞에 말한 5만 원은 보지 않는다.
  expect(arranged(rack.toReversed(), [under(100_000), under(50_000)]).ids).toBe("검은 치마 바지");
});

test("피하는 색이 아닌 색도 있는 옷은 뒤로 보내지 않고, 색을 모르는 옷은 그대로 둔다", () => {
  const rack = [wear("빨강", { colors: ["red"] }), wear("빨강과 검정", { colors: ["red", "black"] }), wear("모름")];
  expect(arranged(rack, [noRed]).ids).toBe("빨강과 검정 모름 빨강");
});

test("맞는 옷이 좋아하는 옷보다 앞이고, 맞아도 피하는 옷은 맨 뒤다", () => {
  const rack = [wear("맞는 치마", { kind: "skirt" }), wear("맞는 바지"), wear("안 맞는 검정", { colors: ["black"] }), wear("안 맞는 바지"), wear("맞는 검정", { colors: ["black"] })];
  expect(arranged(rack, [noSkirt, likesBlack], ({ id }) => id.startsWith("맞는")).ids).toBe("맞는 검정 맞는 바지 안 맞는 검정 안 맞는 바지 맞는 치마");
});

// ---------- 옷 찾기 ----------

const me = (over: Partial<Extract<Shopper, { kind: "member" }>> = {}): Shopper => ({ kind: "member", id: "me", personalized: true, taste: null, sex: null, bodyProfile: null, ...over });
const shop = [wear("a-skirt", { kind: "skirt", price: 30_000 }), wear("b-coat", { kind: "outer", type: "코트", price: 90_000 }), wear("c-coat", { kind: "outer", type: "코트", price: 40_000 }), wear("d-pants", { price: 20_000 })];

async function find(text: string, args: Record<string, unknown>, { heard = [], saved = [], ...over }: Partial<Turn> & { heard?: NewMemory[]; saved?: NewMemory[] } = {}, garments = shop) {
  const events: ClerkEvent[] = [];
  const memories = vi.fn(async () => ({ ready: true, saved }));
  const store: Turn["store"] = {
    // 종류만 거르고 값 순서가 아니면 준 차례대로 놓는 가게
    find: async ({ conditions: { kinds, types } }, { count, first, arrange, cheapestFirst }) => {
      let found = garments.filter(({ kind, type }) => (!kinds || kinds.includes(kind)) && (!types || types.includes(type)));
      if (cheapestFirst) return found.toSorted((a, b) => a.price - b.price).slice(0, count);
      if (first) found = [...found.filter(first), ...found.filter((one) => !first(one))];
      return (arrange?.(found) ?? found).slice(0, count);
    },
    byIds: async () => [], storedMeaning: async () => null,
  };
  await runTool("find_clothes", args, { store, shopper: me(), page: { path: "/", visibleProductIds: [] }, conversation: { turns: [], shownIds: [], known: [], heard }, text, memories, signal: new AbortController().signal, send: (event) => { events.push(event); }, ...over });
  return {
    ids: events.flatMap((event) => (event.type === "products" ? event.productIds : [])).join(" "),
    said: events.flatMap((event) => (event.type === "say" ? [event.text] : [])).join(" "),
    asked: memories.mock.calls.length,
  };
}
const usual = "a-skirt b-coat c-coat d-pants";

test("들은 취향과 저장한 취향을 옷 순서에 쓴다", async () => {
  const guest: Partial<Turn> = { shopper: { kind: "guest" } };
  expect(await find("옷 추천해 줘", {}, { ...guest, heard: [noSkirt] })).toEqual({ ids: "b-coat c-coat d-pants a-skirt", said: "말씀하신 것에 가까운 옷으로 4벌 골라 왔어요. 스커트는 안 입으신다고 해서 뒤에 뒀어요.", asked: 0 });
  expect((await find("옷 추천해 줘", {}, { saved: [noSkirt] })).ids).toBe("b-coat c-coat d-pants a-skirt");
  // 저장한 뒤에 마음이 바뀌었다.
  expect((await find("옷 추천해 줘", {}, { heard: [likesSkirt], saved: [noSkirt] })).ids).toBe(usual);
  for (const text of ["치마는 안 입으니까 다른 거 추천해 줘", "치마 말고 다른 거 추천해 줘"]) expect((await find(text, {}, { heard: [noSkirt] })).ids, text).toBe("b-coat c-coat d-pants a-skirt");
});

test("콕 집어 말한 종류, 색, 값이 취향보다 먼저다", async () => {
  expect((await find("치마나 코트 보여 줘", { kinds: ["skirt", "outer"] }, { saved: [noSkirt] })).ids).toBe("a-skirt b-coat c-coat");
  expect((await find("빨간 옷 보여 줘", { colors: ["red"] }, { saved: [noRed] }, [wear("a", { colors: ["red"] }), wear("b")])).ids).toBe("a b");
  const noOuter: NewMemory = { text: "아우터는 안 입어요", likes: false, conditions: { kinds: ["outer"] } };
  expect((await find("코트나 바지 보여 줘", {}, { saved: [noOuter] })).ids).toBe(usual);
  // 다른 것을 싫다고 함께 말해도, 찾는 옷은 찾는 옷이다.
  expect((await find("빨간 옷 보여 줘. 너무 짧은 건 말고", { colors: ["red"] }, { saved: [noRed] }, [wear("a", { colors: ["red"] }), wear("b")])).ids).toBe("a b");
  expect((await find("치마나 코트 보여 줘. 붙는 건 싫어요", { kinds: ["skirt", "outer"] }, { saved: [noSkirt] })).ids).toBe("a-skirt b-coat c-coat");
  for (const text of ["치마나 코트 보여 줘, 붙는 건 싫어요", "치마나 코트 보여 줘 붙는 건 말고"]) expect((await find(text, { kinds: ["skirt", "outer"] }, { saved: [noSkirt] })).ids, text).toBe("a-skirt b-coat c-coat");
  // 말에 나왔어도 찾는 옷이 아니면 취향을 지킨다.
  for (const text of ["치마는 불편하니까 빼고 추천해 줘", "치마는 추워요. 다른 거 보여 줘", "치마는 많은데 다른 거 보여 줘", "치마만 빼고 보여 줘"]) expect((await find(text, {}, { saved: [noSkirt] })).ids, text).toBe("b-coat c-coat d-pants a-skirt");
  // 넓은 종류를 찾을 때는 그 가운데 피하는 것을 뒤로 보낸다.
  const tops = [wear("knit", { kind: "top", type: "니트" }), wear("shirt", { kind: "top", type: "셔츠" })];
  expect((await find("상의 보여 줘", { kinds: ["top"] }, { saved: [noKnit] }, tops)).ids).toBe("shirt knit");
});

test("기억한 값은 값을 말하지 않고 찾을 때만 쓴다", async () => {
  const cheap = await find("코트 보여 줘", { types: ["코트"] }, { saved: [under(50_000)] });
  expect(cheap).toMatchObject({ ids: "c-coat b-coat", said: "코트 조건으로 2벌 골라 왔어요. 50,000원 아래로 보신다고 해서 더 비싼 옷은 뒤에 뒀어요." });
  expect((await find("10만 원 아래 코트 보여 줘", { types: ["코트"], maxPrice: 100_000 }, { saved: [under(50_000)] })).ids).toBe("b-coat c-coat");
});

test("한 대화에서 말이 바뀌면 나중 말을 따르고, 남의 취향은 손님의 취향으로 듣지 않는다", async () => {
  const conversation: Turn["conversation"] = { turns: [], shownIds: [], known: [] };
  const tell = async (text: string, args: Record<string, unknown>) => {
    const send = vi.fn();
    const store: Turn["store"] = { find: async () => [], byIds: async () => [], storedMeaning: async () => null };
    await runTool("remember_taste", args, { store, shopper: me(), page: { path: "/", visibleProductIds: [] }, conversation, text, memories: async () => ({ ready: true, saved: [] }), signal: new AbortController().signal, send });
    return send.mock.calls.length;
  };
  await tell("치마는 안 입어요", { likes: false, kinds: ["skirt"] });
  await tell("치마 좋아해요", { likes: true, kinds: ["skirt"] });
  expect(conversation.heard).toEqual([likesSkirt, noSkirt]);
  for (const text of ["엄마 선물 찾아요. 치마는 안 입어요", "장모님 옷 추천해 주세요. 치마는 안 입어요"]) expect(await tell(text, { likes: false, kinds: ["skirt"] }), text).toBe(0);
  conversation.turns.push([{ role: "user", content: "엄마 선물 찾아요" }, { role: "assistant", content: "어떤 옷을 좋아하세요?" }]);
  expect(await tell("니트는 안 입어요", { likes: false, types: ["니트"] })).toBe(0);
  expect(conversation.heard).toHaveLength(2);
});

test("느낌으로 찾을 때는 취향이 있어도 가까운 옷 안에서만 옮긴다", async () => {
  const find = vi.fn<Turn["store"]["find"]>(async () => []);
  const store: Turn["store"] = { find, byIds: async () => [], storedMeaning: async () => null };
  const turn: Turn = { store, shopper: me(), page: { path: "/", visibleProductIds: [] }, conversation: { turns: [], shownIds: [], known: [], heard: [noSkirt] }, text: "면접에 입을 옷", signal: new AbortController().signal, send: () => {} };
  await runTool("find_clothes", { rest: "면접" }, turn);
  expect(find.mock.calls[0]![1].reach).toBe(12);
  await runTool("find_clothes", {}, { ...turn, text: "옷 추천해 줘" });
  expect(find.mock.calls[1]![1].reach).toBeUndefined();
});

test("맞춤 추천을 끈 손님의 저장한 취향은 읽지도 않고, 방금 한 말은 지킨다", async () => {
  const off = { shopper: me({ personalized: false }), saved: [noSkirt] };
  expect(await find("옷 추천해 줘", {}, off)).toMatchObject({ ids: usual, asked: 0 });
  expect(await find("옷 추천해 줘", {}, { ...off, heard: [noSkirt] })).toMatchObject({ ids: "b-coat c-coat d-pants a-skirt", asked: 0 });
});

test("선물, 아이 옷, 싼 것부터는 전과 같다", async () => {
  const both = { heard: [noSkirt], saved: [noSkirt] };
  expect((await find("엄마 선물 추천해 줘", {}, both)).ids).toBe(usual);
  expect((await find("아이 옷 추천해 줘", { target: "키즈" }, both)).ids).toBe(usual);
  expect(await find("싼 것부터 보여 줘", { cheapestFirst: true }, both)).toMatchObject({ ids: "d-pants a-skirt c-coat b-coat", said: "말씀하신 것에 가까운 옷으로 4벌 골라 왔어요. 싼 것부터 보여 드릴게요." });
});

test("맞는 옷이 뒤로 갔으면 앞의 몇 벌이 맞는다고 말하지 않는다", async () => {
  const fitting = [row("M", { waistFlatCm: 40, hipFlatCm: 51 })];
  const tight = [row("M", { waistFlatCm: 35, hipFlatCm: 51 })];
  const rack = [wear("맞는 치마", { kind: "skirt", sizes: fitting }), wear("맞는 바지", { sizes: fitting }), wear("작은 바지", { sizes: tight })];
  const { ids, said } = await find("옷 추천해 줘", {}, { shopper: me({ bodyProfile: profileOf() }), saved: [noSkirt] }, rack);
  expect(ids).toBe("맞는 바지 작은 바지 맞는 치마");
  expect(said).toBe("말씀하신 것에 가까운 옷으로 3벌 골라 왔어요. 이 가운데 2벌이 치수에 맞아요. 스커트는 안 입으신다고 해서 뒤에 뒀어요.");
});

// ---------- 쇼핑몰 서버와 화면까지 ----------

let clerk: Awaited<ReturnType<typeof startClerk>>;
beforeAll(async () => { clerk = await startClerk(); }, 30_000);
afterAll(() => clerk.stop());
beforeEach(() => { clerk.state.script = []; clerk.state.heard = []; clerk.memories.asked = []; clerk.memories.answer = status(404); });
afterEach(() => { vi.restoreAllMocks(); });

const status = (code: number, body: unknown = {}): RequestListener => (_, response) => { response.writeHead(code, { "content-type": "application/json" }).end(typeof body === "string" ? body : JSON.stringify(body)); };
const listing = (items: unknown[]) => status(200, { items, nextCursor: null, total: items.length });
const saidIn = (events: ClerkEvent[]) => events.flatMap((event) => (event.type === "say" ? [event.text] : [])).join(" ");
const shownIn = (events: ClerkEvent[]) => events.flatMap((event) => (event.type === "products" ? event.productIds : []));
const offersIn = (events: ClerkEvent[]) => events.flatMap((event) => (event.type === "offer" ? event.offers : []));
const page = { visibleProductIds: ["long-coat", "pleats-skirt", "slacks"] };
const picking = () => calling(["find_clothes", { among: "visible" }]);
const telling = () => calling(["remember_taste", { likes: false, kinds: ["skirt"] }]);

test("말하고, 저장하고, 새 대화에서 지키고, 지우면 돌아온다", async () => {
  const saved: NewMemory[] = [];
  clerk.memories.answer = (request, response) => listing(saved.map((memory, at) => ({ ...memory, id: String(at), createdAt: "2026-12-27T00:00:00Z" })))(request, response);
  clerk.state.script = [telling(), picking(), picking(), picking()];

  const told = await clerk.talk("다리가 굵어서 치마는 안 입어요", { who: "noBody" });
  expect(told).toEqual([
    { type: "say", text: "네, 이제 말씀하신 대로 골라 드릴게요. 다음에 오셔도 기억할까요?" },
    { type: "offer", offers: [{ kind: "remember", label: "“스커트는 안 입어요” 기억해 줘", memory: noSkirt }] },
    { type: "done" },
  ]);
  expect(JSON.stringify(told)).not.toContain("다리");

  // 누르지 않고 새로고침하면 잊는다.
  expect(shownIn(await clerk.talk("여기 있는 거 중에 골라 줘", { who: "noBody", page }))).toEqual(["long-coat", "pleats-skirt", "slacks"]);
  // 손님이 누르면 화면이 받은 그대로 저장한다.
  for (const offer of offersIn(told)) if (offer.kind === "remember") saved.push(offer.memory);
  const later = await clerk.talk("여기 있는 거 중에 골라 줘", { who: "noBody", page });
  expect(shownIn(later)).toEqual(["long-coat", "slacks", "pleats-skirt"]);
  expect(saidIn(later)).toContain("스커트는 안 입으신다고 해서 뒤에 뒀어요.");
  expect(clerk.memories.asked).toContain("who=noBody");
  // 저장한 취향은 AI에게 알려 주지 않는다.
  expect(heardText(clerk.state.heard.at(-1))).not.toContain("안 입으신다고");

  saved.pop();
  const forgotten = await clerk.talk("여기 있는 거 중에 골라 줘", { who: "noBody", page });
  expect(shownIn(forgotten)).toEqual(["long-coat", "pleats-skirt", "slacks"]);
  expect(saidIn(forgotten)).not.toContain("스커트");
});

test("누르지 않아도 같은 대화에서는 로그인하지 않은 손님의 말도 지킨다", async () => {
  const conversationId = crypto.randomUUID();
  clerk.state.script = [telling(), picking()];
  await clerk.talk("치마는 안 입어요", { who: "guest", conversationId });
  const later = await clerk.talk("여기 있는 거 중에 골라 줘", { who: "guest", conversationId, page });
  expect(shownIn(later)).toEqual(["long-coat", "slacks", "pleats-skirt"]);
});

test("저장할 곳이 있고 저장하면 쓸 손님에게만 단추를 준다", async () => {
  const quiet = vi.spyOn(Logger.prototype, "error").mockReturnValue();
  const never: RequestListener = () => {};
  const rows: [label: string, who: string, answer: RequestListener, hasButton: boolean][] = [
    ["회원", "body", listing([]), true],
    ["로그인 안 함", "guest", status(401), true],
    ["회원, 주소가 없음", "body", status(404), false],
    ["로그인 안 함, 주소가 없음", "guest", status(404), false],
    ["서버 오류", "body", status(500), false],
    ["답이 없음", "body", never, false],
    ["맞춤 추천을 끔", "private", listing([]), false],
    ["누구인지 모름", "down", listing([]), false],
  ];
  for (const [label, who, answer, hasButton] of rows) {
    clerk.memories.answer = answer;
    clerk.state.script = [telling()];
    const events = await clerk.talk("치마는 안 입어요", { who });
    expect(offersIn(events).map(({ kind }) => kind), label).toEqual(hasButton ? ["remember"] : []);
    expect(saidIn(events), label).toBe(hasButton ? "네, 이제 말씀하신 대로 골라 드릴게요. 다음에 오셔도 기억할까요?" : "네, 이번 대화에서는 말씀하신 대로 골라 드릴게요.");
  }
  quiet.mockRestore();
});

test("취향과 옷 찾기를 함께 부탁하면 한 답에서 바로 지키고 단추는 맨 끝에 온다", async () => {
  clerk.memories.answer = listing([]);
  // AI가 부른 차례와 상관없이 취향을 먼저 듣는다.
  clerk.state.script = [calling(["find_clothes", { among: "visible" }], ["remember_taste", { likes: false, kinds: ["skirt"] }], ["remember_taste", { likes: true, colors: ["black"] }])];
  const events = await clerk.talk("치마는 안 입고 검은색 좋아해요. 여기 있는 거 중에 골라 줘", { who: "noBody", page });
  expect(shownIn(events)).toEqual(["slacks", "long-coat", "pleats-skirt"]);
  expect(saidIn(events).match(/기억할까요/g)).toHaveLength(1);
  expect(events.at(-2)).toEqual({ type: "offer", offers: [
    { kind: "remember", label: "“스커트는 안 입어요” 기억해 줘", memory: noSkirt },
    { kind: "remember", label: "“검은색을 좋아해요” 기억해 줘", memory: likesBlack },
  ] });
  // 한 답에서 여러 번 필요해도 한 번만 묻는다.
  expect(clerk.memories.asked).toHaveLength(1);
});

test("기억하지 못하는 말이면 단추 없이 AI가 이어서 답한다", async () => {
  clerk.memories.answer = listing([]);
  clerk.state.script = [calling(["remember_taste", { likes: false }]), saying("차분한 옷으로 찾아 드릴까요?")];
  const events = await clerk.talk("화려한 거 싫어요", { who: "body" });
  expect(events).toEqual([{ type: "say", text: "차분한 옷으로 찾아 드릴까요?" }, { type: "done" }]);
  vi.spyOn(Logger.prototype, "warn").mockReturnValue();
  clerk.state.script = [saying("네, 기억해 둘게요!")];
  expect(await clerk.talk("화려한 거 싫어요", { who: "body" })).toEqual([{ type: "say", text: "네, 알겠어요. 어떤 옷을 찾아 드릴까요?" }, { type: "done" }]);
  expect(clerk.memories.asked).toHaveLength(0);
});

test("쇼핑몰 서버가 늦거나 잘못 답하면 저장한 취향 없이 찾고, 취향을 로그에 남기지 않는다", async () => {
  const logged: string[] = [];
  for (const level of ["error", "warn", "log"] as const) vi.spyOn(Logger.prototype, level).mockImplementation((message: unknown) => { logged.push(String(message)); });
  const answers: RequestListener[] = [() => {}, status(500, { items: [noSkirt] }), status(200, [noSkirt]), status(200, `스커트는 안 입어요 {`), status(200, { items: null })];
  const started = performance.now();
  for (const answer of answers) {
    clerk.memories.answer = answer;
    clerk.state.script = [picking()];
    expect(shownIn(await clerk.talk("여기 있는 거 중에 골라 줘", { who: "noBody", page }))).toEqual(["long-coat", "pleats-skirt", "slacks"]);
  }
  // 답이 없는 서버는 1초만 기다린다.
  expect(performance.now() - started).toBeLessThan(4_000);
  expect(logged.filter((line) => line.startsWith("기억한 취향을 읽지 못함"))).toHaveLength(answers.length);
  expect(logged.join("\n")).not.toMatch(/스커트|안 입어요/);
});

test("모르는 낱말이나 틀린 값이 든 취향만 빼고 읽는다", async () => {
  const broken = [
    { ...noSkirt, conditions: {} }, { ...noSkirt, conditions: { kinds: [] } }, { ...noSkirt, conditions: { types: ["없는 종류"], colors: ["red"] } }, { ...noSkirt, conditions: { kinds: "skirt" } },
    { ...noSkirt, likes: "아니요" }, { ...noSkirt, text: null }, { ...noSkirt, conditions: null }, null, "치마",
    ...[0, -1, 1.5, "50000", null].map((maxPrice) => ({ ...noSkirt, conditions: { maxPrice } })),
  ];
  const { origin, server } = await serve(listing([noRed, ...broken, under(50_000)]));
  try {
    expect(await findMemories({ shopApiUrl: origin }, "who=body", new AbortController().signal)).toEqual({ ready: true, saved: [noRed, under(50_000)] });
    expect(await findMemories({ example: "body" }, undefined, new AbortController().signal)).toEqual({ ready: false, saved: [] });
  } finally {
    server.close();
  }
});
