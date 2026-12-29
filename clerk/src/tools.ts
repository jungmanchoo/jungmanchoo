import { answerCart } from "./cart-answers.js";
import { compareClothes } from "./compare.js";
import type { Basis, ClerkEvent, ClerkOffer, PageView } from "./contract.js";
import type { Conversation } from "./conversations.js";
import type { Prepared } from "./fixed.js";
import { bestOf, fitSizes, mainPart } from "./fit/room.js";
import { findSize, object, quoted, sizeAnswer, subject, topic } from "./fit/words.js";
import { type BodyProfile, type Conditions, type FactField, factNames, type Garment, type Kind, type ReadQuery, type SizePart, sizeParts, type SizeRow } from "./garment.js";
import { recallShown } from "./recall.js";
import type { ReviewDigest } from "./garments/reviews.js";
import type { GarmentStore } from "./garments/store.js";
import type { Tool } from "./llm.js";
import { arrangeBy, notReady, type SavedMemories } from "./memories.js";
import { colors, conditionWords, kindNames, kinds, kindsOf, readConditions, seasons, targets, types, won } from "./search/conditions.js";
import { readQuery } from "./search/read-query.js";
import { clausesOf, isAskedNow, readTastes } from "./search/read-tastes.js";
import { opinionsIn } from "./search/opinions.js";
import { byTurns, type Vague } from "./search/narrow.js";
import { keepColors, onlyKind, missedIn, ownWords, type Wanted, wantedOf } from "./search/own-words.js";
import { orderWords, rank, readReviewWish, withoutWish } from "./search/review-wish.js";
import { colorWords, garmentWords, longestFirst, reviewTopics, targetWords } from "./search/words.js";
import { kindsForPlace, wrap } from "./search/worn-with.js";
import type { CartLine } from "./shop-cart.js";
import { findStock, type ShopStock } from "./shop-stock.js";
import { type Shopper, wearerOf } from "./shopper.js";

/*
 * AI가 부를 수 있는 도구. 도구는 화면에 이벤트를 보낼 뿐 장바구니나 주문을 바꾸지 않는다.
 * 사이즈, 찾은 옷, 짧은 상품 정보, "적혀 있지 않아요"는 AI에게 맡기지 않고 여기서 문장까지 만든 뒤 답을 끝낸다. 틀리지 않고, AI를 한 번 덜 기다린다.
 */

export type Turn = {
  store: Pick<GarmentStore, "find" | "byIds" | "storedMeaning" | "reviewsOf" | "reviewed">;
  shopper: Shopper;
  page: PageView;
  /** 지금 보고 있는 상품 */
  looking?: Garment;
  conversation: Conversation;
  /** 손님이 이번에 한 말 */
  text: string;
  hasPhoto?: boolean;
  signal: AbortSignal;
  send: (event: ClerkEvent) => void;
  /** 색 이름이 없는 옷의 색과 재고를 물을 쇼핑몰 서버. 예시 손님으로 켰으면 없다. */
  shopApiUrl?: string;
  /** 쇼핑몰 서버에 저장한 취향을 읽는다. 답 하나에 한 번만 묻는다. */
  memories?: () => Promise<SavedMemories>;
  /** 쇼핑몰 서버의 장바구니를 읽는다. 답 하나에 한 번만 묻는다. 못 읽으면 null */
  cart?: () => Promise<CartLine[] | null>;
  /** 이번 답에서 취향을 들었다고 이미 말했음. 취향을 둘 말해도 한 번만 말한다. */
  hasHeard?: true;
  /** 방금 읽은 상품 정보. 다음에 하는 말의 근거로 붙인다. */
  basis?: Basis;
  /** 못 찾았다는 말이나 긴 상품 정보처럼 아직 말하지 않은 것. AI에게 다시 묻지 않게 되면 이대로 말하고, 아니면 AI가 이어서 답한다. */
  unsaid?: Say[];
  /** 옷을 못 찾았을 때 알아들은 조건. AI가 조건을 바꿔 여러 번 찾아도 처음 것을 둔다. 뒤의 것은 손님이 말한 조건이 아닐 수 있다. 처음에 보낼 조건이 없었으면 빈 배열 */
  missed?: string[];
  /** 바로 앞에서 못 찾아 AI가 조건을 바꿔 다시 찾는 중 */
  isRetry?: boolean;
  /** AI가 아니라 코드가 정한 부름을 돌리는 중 */
  prepared?: Prepared;
  /** 이번 답의 검색 가운데 다음 말이 이어받을 수 있는 것 */
  searched?: Conversation["lastSearch"];
  /** 종류, 색, 값을 말하지 않은 검색과 그때 보여 준 옷. 좁히는 단추를 만든다. */
  vague?: Vague & { found: Garment[] };
  /** 이번 답을 시작할 때 "그중에"가 가리키던 옷. 답하는 동안 새로 보여 준 옷과 섞이지 않는다. 없으면 대화에 적힌 것을 쓴다. */
  earlier?: string[];
  /** 이번 답에서 AI가 찾는 옷들. 둘 이상이면 손님의 말에서 그 옷의 이야기만 읽는다. */
  searches?: Wanted[];
  /** 마지막 검색이 한 종류를 두 벌 이상 보여 줘서 견줄 수 있음 */
  isComparable?: boolean;
  /** 이번 답에서 사이즈를 재는 옷이 둘 이상이라 단추에 옷 이름을 적는다. */
  measuresMany?: boolean;
};
type Say = Extract<ClerkEvent, { type: "say" }>;
/** ends가 true면 도구가 이미 답했으니 AI에게 다시 묻지 않는다. 옷을 못 찾았는데 손님에게 줄 단추가 없으면 AI가 조건을 고쳐 다시 찾는다. */
export type Result = { content: unknown; ends?: true; /** 손님의 부탁을 아직 하지 못함. 다른 일을 해서 말했더라도 AI에게 다시 묻는다. */ unfinished?: true; /** 답은 했지만 AI가 한 문장 덧붙이면 더 좋음. 못 해도 그만이다. */ asksWords?: true };

export const SHOWN = 6;
/** 한 대화에서 지키는 취향의 수 */
const MAX_HEARD = 20;
const COLOR_BUTTONS = 3;
/** 두 사이즈를 함께 권하면 단추가 두 배가 되어 색을 줄인다. */
const COLOR_BUTTONS_FOR_TWO = 2;
/** 이 옷에 받쳐 입는 옷의 종류 */
const partners: Record<Kind, Kind[]> = { pants: ["top", "outer"], skirt: ["top", "outer"], top: ["pants", "skirt", "outer"], outer: ["top", "pants", "skirt", "dress"], dress: ["outer"] };
const readable = [...(Object.keys(factNames) as FactField[]), "sizeChart"] as const;
/** 짧게 적혀 있어 그대로 옮기면 답이 되는 칸. 설명과, 무엇을 묻는지 모르는 후기는 AI가 간추린다. */
const quotable: (typeof readable)[number][] = ["material", "thickness", "stretch", "lining", "waistBanding", "washing"];
const MAX_QUOTE = 120;
/** 그대로 보여 주는 후기의 수 */
const MAX_REVIEWS = 2;
/** 통틀어 물었을 때 AI에게 넘기는 후기의 수. 최근 것부터 고른다. */
const MAX_REVIEWS_FOR_AI = 30;
const partNames = { waistFlatCm: "허리 단면", hipFlatCm: "엉덩이 단면", hemFlatCm: "밑단 단면", inseamCm: "다리 안쪽 길이", shoulderCm: "어깨", chestFlatCm: "가슴 단면", lengthCm: "총장", sleeveCm: "소매" };

const list = (values: readonly string[], description: string) => ({ type: "array", items: { type: "string", enum: values }, description });
/** 값의 목록은 find_clothes에 한 번만 적는다. 도구 설명은 AI를 부를 때마다 보내서 길이가 곧 비용이다. */
const sameAs = (field: string, description: string, tool = "find_clothes의 ") => ({ type: "array", items: { type: "string" }, description: `${description}. ${tool}${field}에 있는 값` });
const define = (name: string, description: string, properties: Record<string, unknown>, required: string[] = []): Tool =>
  ({ type: "function", function: { name, description, parameters: { type: "object", properties, required } } });
const productId = { type: "string", description: "상품 번호. 빼면 손님이 지금 보고 있는 상품." };

export const tools: Tool[] = [
  define("find_clothes", "조건에 맞는 옷을 찾아 화면에 보여 준다. 찾기, 추천, 이어서 좁히기에 쓴다. '후기 좋은 바지'처럼 후기로 찾을 때도 쓰고, 후기 이야기는 적지 않는다.", {
    kinds: list(kinds, "바지, 자켓처럼 넓은 말을 했을 때만"),
    types: list(types, "슬랙스, 코트처럼 분명한 종류를 말했을 때만 kinds 대신 쓴다. 소재나 느낌으로 짐작하지 않는다. 플리츠, 크롭처럼 여기 없는 말은 rest에 적는다"),
    colors: list(colors, "손님이 원한 색"),
    notColors: sameAs("colors", "손님이 싫다고 한 색", ""),
    minPrice: { type: "integer", description: "원" },
    maxPrice: { type: "integer", description: "원" },
    target: { type: "string", enum: targets },
    season: { type: "string", enum: seasons, description: "손님이 계절을 말했을 때" },
    rest: { type: "string", description: "조건으로 나타낼 수 없는 말. 손님이 쓴 낱말을 맨 앞에 그대로 적고, 상품 이름에 쓰일 다른 이름이 있으면 나란히 적는다. 예: 야상이면 '야상, 필드 자켓, field jacket'. 느낌과 상황은 상품 설명에 나올 말로 푼다. 예: 면접이면 '단정하고 격식 있는, 무늬 없는, 긴바지'. 손님이 말하지 않은 계절이나 종류는 덧붙이지 않는다" },
    among: { type: "string", enum: ["all", "previous", "earlier", "visible"], description: "previous는 바로 앞에 보여 준 옷 가운데('그중에'), earlier는 더 앞에서 보여 준 옷까지('처음에 보여 준 코트 중에', '아까 그거 다시 보여 줘'), visible은 지금 화면에 보이는 옷 가운데('여기 있는 거')" },
    goesWith: { type: "string", description: "이 상품 번호의 옷과 함께 입을 옷을 찾을 때. 어울리는 색과 느낌은 colors와 rest에 직접 고른다." },
    cheapestFirst: { type: "boolean", description: "싼 것부터 보여 달라고 할 때" },
    fitsMe: { type: "boolean", description: "손님이 자기 몸에 맞는 것만 보여 달라고 할 때" },
  }),
  define("remember_taste", "손님이 늘 좋아하거나 피하는 옷 종류, 색, 가격을 알려 줄 때 쓴다. 예: '치마는 안 입어요', '검은색 좋아해요', '5만 원 아래만 사요'. 이번에만 찾는 조건('치마 말고 바지 보여 줘'), 옷 하나에 대한 말('이 바지 별로예요'), 느낌이나 핏('화려한 거 싫어요')에는 쓰지 않는다. 좋아하는 것과 피하는 것, 종류와 색을 따로 말했으면 나눠서 부른다.", {
    likes: { type: "boolean", description: "좋아하면 true, 피하면 false" },
    kinds: sameAs("kinds", "넓은 말"),
    types: sameAs("types", "분명한 종류"),
    colors: sameAs("colors", "말한 색"),
    maxPrice: { type: "integer", description: "이 값(원) 아래만 산다고 할 때" },
  }, ["likes"]),
  define("measure_size", "손님 몸에 맞는 사이즈를 재서 손님에게 바로 답한다. 맞는지, 어떤 사이즈를 살지 묻거나 담아 달라고 할 때 쓴다.", {
    productId,
    size: { type: "string", description: "손님이 콕 집어 물은 사이즈. 예: M" },
  }),
  define("compare_clothes", "바로 앞에 보여 준 옷을 표로 견주고 하나를 권한다. '뭐가 제일 나아요', '비교해 줘', '하나만 골라 줘'에 쓴다.", {
    purpose: { type: "string", description: "손님이 말한 쓸 곳. 예: 면접. 말하지 않았으면 비운다" },
  }),
  define("read_product", "상품 정보에 적힌 것을 읽는다. 적혀 있지 않으면 판매자에게 묻는 단추를 보여 주고 끝낸다.", {
    productId,
    field: { type: "string", enum: readable, description: "material 소재, thickness 두께, stretch 신축성, lining 안감, waistBanding 허리 밴딩, washing 세탁, reviews 후기, note 상품 설명, sizeChart 사이즈표 치수, other 나머지 모두(배송, 재고, 원산지 등)" },
    about: { type: "string", description: "무엇을 묻는지 낱말 하나. 예: 원산지" },
  }, ["field", "about"]),
];

/** 장바구니를 묻는 말에만 더한다. 늘 두면 다른 말에도 토큰이 든다. */
export const cartTool: Tool = define("answer_cart", "장바구니에 담은 옷 전체를 묻는 말에 손님에게 바로 답한다.", {
  about: { type: "string", enum: ["list", "fit", "stock", "match"], description: "list 무엇을 담았는지만 물을 때, fit 담은 사이즈가 다 맞는지, stock 남은 수와 품절, match 담은 옷과 어울리는 옷(어느 옷인지 말하지 않았을 때)" },
}, ["about"]);

export const workingWords: Record<string, string> = { find_clothes: "옷을 찾아보고 있어요", measure_size: "사이즈를 재 보고 있어요", read_product: "상품 정보를 읽고 있어요", compare_clothes: "옷을 견줘 보고 있어요", answer_cart: "장바구니를 보고 있어요", recall_shown: "앞에서 본 옷을 찾고 있어요" };

export async function runTool(name: string, raw: Record<string, unknown>, turn: Turn): Promise<Result> {
  if (name === "find_clothes") return findClothes(raw, turn);
  if (name === "remember_taste") return rememberTaste(raw, turn);
  if (name === "measure_size") return measureSize(raw, turn);
  if (name === "read_product") return readProduct(raw, turn);
  if (name === "compare_clothes") return compareClothes(raw, turn);
  // 장바구니를 묻는 말에만 AI에게 알려 주는 도구다. 알려 주지 않았는데 AI가 지어 부르면 없는 도구다.
  if (name === "answer_cart" && (turn.prepared?.name === name || turn.conversation.cartIds)) return answerCart(raw.about, turn);
  if (name === "recall_shown" && turn.prepared?.name === name) return recallShown(raw, turn);
  return { content: `${name}이라는 도구는 없음`, unfinished: true };
}

/** AI에게 알려 주는 옷의 모양. 여기 적힌 값은 AI가 말해도 된다. */
export const brief = ({ id, name, brand, kind, type, price, colorNames, colors: families, material, description, sizes }: Garment) =>
  ({ id, name, brand, kind, type, material, about: description.slice(0, 80), price: won(price), colors: colorNames.length > 0 ? colorNames : families, sizes: sizes.map(({ size }) => size) });

/** 화면에 있거나, 이 대화에서 보여 줬거나, 장바구니에 담은 옷인지. AI가 번호를 지어내도 엉뚱한 옷을 말하지 않는다. */
export const isKnownId = (id: unknown, { page, conversation, earlier }: Turn): id is string =>
  typeof id === "string" && [page.productId, ...page.visibleProductIds, ...(earlier ?? []), ...conversation.shownIds, ...(conversation.shownLists ?? []).flat(), ...(conversation.cartIds ?? [])].includes(id);

async function chosen(raw: unknown, turn: Turn): Promise<Garment | null> {
  const id = typeof raw === "string" && raw !== "" ? raw : turn.page.productId;
  return isKnownId(id, turn) ? (await turn.store.byIds([id]))[0] ?? null : null;
}
const unclear: Result = { content: "어느 옷인지 알 수 없음. 손님에게 어떤 옷인지 물어볼 것", unfinished: true };

export function learn({ conversation, signal }: Turn, fact: unknown) {
  signal.throwIfAborted();
  conversation.known.push(typeof fact === "string" ? fact : JSON.stringify(fact));
}

/* "그중에"와 "여기 있는 거"를 모델이 놓치면 보여 준 적 없는 옷이 섞인다. 뜻이 분명한 말이라 손님의 말에서도 직접 찾는다. */
const saysPrevious = /그\s?중|이\s?중에/;
/** 보여 준 옷 안에서 고르라는 뜻이 있는 말. "겨울에 입을 거 골라 줘"에는 없는데도 AI는 절반쯤 보여 준 옷에서만 고른다. */
const pointsAtShown = /중에|중 ?에서|가운데|아까|방금|처음|앞에서|보여 ?[준줬]|[본봤]|이거|이것|그거|그것|저거|여기|얘|둘|셋|[두세네] ?벌|제일|가장|젤|하나만|뭐가|어느|어떤 게|순서/;
const saysVisible = /여기\s?(있는|보이는)|이 화면/;
/** "여기 있는 거 말고", "그중에는 없네요. 다른 거"는 그 옷들을 빼 달라는 말이고, "여기 있는 거랑 어울리는"은 다른 옷을 찾는 말이다. */
const saysOther = /말고|빼고|다른\s?(?:거|것|옷|신발)|없(?:네|어|었|는데)|어울리|받쳐/;
/** "치마는 싫고", "바지는 안 입어요", "바지랑 같이 입을"에 나온 종류는 찾는 옷이 아니다. 넓게 걸려도 종류를 채우지 않을 뿐이다. */
const refusesKind = /싫|별로|제외|아닌|아니고|안\s?(?:입|좋아|어울)|(?:같이|함께)\s?입/;
const saysLimit = /[만천]\s*원?\s*(대|이하|미만|안쪽|안으로|까지|밑|아래|이상|넘는|부터|정도|쯤|내외)/;
/** "4만원 넘는 건 빼고", "4만원 이상은 부담스러워요"는 규칙으로 읽으면 뜻이 뒤집힌다. */
const refusesPrice = /(?:이상|넘는)[^.!?]{0,15}(?:빼|말고|부담|싫)/;
const oneOf = (words: string[]) => longestFirst(words).join("|");
const clothesWords = oneOf(["옷", ...garmentWords]);
const lookWords = oneOf(["여름", "겨울", ...Object.values(colorWords).flat()]);
/**
 * "이 중에 별로예요. 다른 검정 코트"는 보여 준 옷에 묶이지 않는 말이다. 코트가 싫다는 말은 아니어서 saysOther와 나눈다.
 * "색이 다른 코트"와 "다른 반팔티보다 싼 거"는 보여 준 옷에서 고르는 말이다. \1은 "반팔티"를 "반팔"까지만 읽고 넘어가지 않게 한다.
 */
const saysOtherKind = new RegExp(`(?<![이가]\\s?)다른\\s?(?:(?:${lookWords})\\s*)*(?=(${clothesWords}))\\1(?!\\s*보다)`);
const saysKidsClothes = new RegExp(`(?:^|\\s)(?:아이|아기|애기|유아|키즈|아동)들?(?:(?:이|가|에게|한테)?\\s*(?:입힐|입을|입는|입혀)|용?\\s*(?:(?:${lookWords})\\s*)*(?:${clothesWords})(?!\\s*(?:이랑|랑|와|과|하고|같은|처럼)))`);
/** "아이 옷 갈아입힐 때 편한 상의", "아이 옷 사면서 제가 입을 바지"는 어른 옷이다. "어때요"의 "때"는 보지 않는다. */
const saysGrownUp = new RegExp(`(?<!어)때|제가|내가|저도|나도|${oneOf([...targetWords.남성, ...targetWords.여성])}`);
/** "아빠가 입으실", "여자친구 선물"처럼 그 사람이 입을 옷. "엄마랑 놀러 갈 때 입을"과 "아빠 생신에 제가 입을"은 아니다. 아이도 함께 말하면 애매해서 두지 않는다. */
const wearsIt = new RegExp(`^(?!.*(?:제가|내가|저도|나도|아이|아기|애기)).*(?:${oneOf([...targetWords.남성, ...targetWords.여성])})(?:친구)?(?![가-힣]*(?:랑|하고|처럼|보다)|[와과])[^.?!]*(?:입으실|입힐|입을|선물|드릴)`);
/** 아이가 입을 옷이 분명한 말. 잘못 읽으면 어른 옷이 하나도 안 나오므로 애매하면 아니라고 본다. */
const wantsKidsClothes = (text: string) => saysKidsClothes.test(text) && !saysGrownUp.test(text) && !saysOther.test(text) && !refusesKind.test(text);
/**
 * 모델이 금액을 빠뜨리거나 높게 적으면 손님이 말한 값보다 비싼 옷이 나온다. 규칙으로 읽은 값으로 채우거나 낮추기만 한다.
 * "오만원", "3~4만원대"처럼 규칙이 다 읽지 못하는 말도 있어서, 모델이 적은 값을 지우지는 않는다.
 */
function keepPrice(given: Conditions, said: Conditions, text: string) {
  if (!saysLimit.test(text) || refusesPrice.test(text)) return;
  if (given.minPrice === undefined && given.maxPrice === undefined) Object.assign(given, { minPrice: said.minPrice, maxPrice: said.maxPrice });
  else if (said.maxPrice !== undefined) {
    given.maxPrice = Math.min(given.maxPrice ?? Infinity, said.maxPrice);
    if (given.minPrice !== undefined && given.minPrice > given.maxPrice) given.minPrice = said.minPrice;
  }
}
function amongOf(raw: unknown, text: string, { page, conversation, earlier = conversation.shownIds }: Turn): string[] | undefined {
  const isClear = !saysOther.test(text) && !saysOtherKind.test(text);
  if (raw === "visible" && page.visibleProductIds.length > 0) return page.visibleProductIds;
  if (raw === "earlier" && pointsAtShown.test(text) && conversation.shownLists?.length) return [...new Set(conversation.shownLists.flat())];
  const isPrevious = (raw === "previous" && pointsAtShown.test(text)) || (isClear && saysPrevious.test(text));
  if (isPrevious && earlier.length > 0) return earlier;
  // 가리키는 옷이 하나도 없으면 "없어요"라고 하기보다 모든 옷에서 찾는다.
  return (isPrevious || (isClear && saysVisible.test(text))) && page.visibleProductIds.length > 0 ? page.visibleProductIds : undefined;
}

/** 손님 말에 남이나 선물이 나오면 손님 몸에 견주지 않는다. "아이보리", "알아내", "체형"처럼 글자만 겹치는 말은 뺀다. */
export const namesOther = /남친|여친|친구|남편|신랑|와이프|(?<![가-힣])아내|(?<!학)부모|아빠|아버지|엄마|어머니|할머니|오빠|(?<![가-힣])(?:우리|친|큰|작은|사촌)?형(?!광|태|식|상|편)|누나|언니|동생|(?<![알받])아들|딸(?!기)|조카|며느리|사위(?!원)|장모|장인어른|이모(?!티)|고모|삼촌|손녀|손자|애인|동료|룸메|우리\s?애|(?:(?<![가-힣])|남자|여자)아이(?!보리|템|스|돌|비|리|언|폰|패드|유)|선물/;
const othersWear = new RegExp(`(?:${namesOther.source})(?:이|가|께서)`);
/** "친구 결혼식에 입고 갈 셔츠", "여자친구랑 데이트할 때 제가 입을 니트"는 남이 나와도 손님이 입을 옷이다. */
const wearsSelf = (text: string) => /(?:제|내)가\s*입(?:을|고|으려)/.test(text) || (/입고\s?(?:갈|나갈|가려|가야)/.test(text) && !othersWear.test(text));
/** 이번 말이나 앞의 세 마디에서 남이 입을 옷이라고 했는지 */
export const isForOther = ({ conversation, text }: Turn) => !wearsSelf(text) && [...saidBefore(conversation), text].some((one) => namesOther.test(one));
export const isForShopper = (target: Conditions["target"], shopper: Shopper, text: string) => {
  const wearer = wearerOf(shopper);
  return target !== "키즈" && !(wearer && target && target !== "유니섹스" && target !== wearer) && !namesOther.test(text);
};

/** 이 옷들을 견준 부위를 손님이 직접 재지 않았는지 */
export const isGuessedFor = (found: Garment[], { measuredParts }: BodyProfile) => found.some(({ kind }) => !measuredParts.includes(mainPart(kind) === "waist" ? "waistGirthCm" : "chestGirthCm"));
/** 보여 준 옷 가운데 몇 벌이 치수에 맞는지. 견준 부위를 직접 재지 않았으면 짐작이라고 말한다. 치수는 말하지 않는다. */
function fitNote(found: Garment[], fits: (garment: Garment) => boolean, profile: BodyProfile, isByPrice: boolean): string {
  const count = found.filter(fits).length;
  const isGuessed = isGuessedFor(found, profile);
  const start = isGuessed ? "짐작한 치수로 보면 " : "";
  const about = isGuessed ? "" : "치수에 ";
  if (count === 0) return ` ${start}이 가운데 ${about}맞는 옷은 없어요.`;
  if (count === found.length) return ` ${start}${count > 1 ? "모두 " : ""}${about}맞는 옷이에요.`;
  // 맞는 옷이라도 손님이 피하는 옷이면 뒤에 있다.
  const isInFront = !isByPrice && found.slice(0, count).every(fits);
  return ` ${start}${!isInFront ? "이 가운데 " : "앞의 "}${count}벌이 ${about}맞아요.`;
}

type Attempt = { conditions: Conditions; /** 손님에게 뺐다고 말할 조건 */ dropped?: Conditions };
/** 하나도 없을 때 풀어 볼 조건. 계절, 색, 자세한 종류(넓은 종류로) 차례로 하나씩만 푼다. 값, 싫다고 한 색, 대상은 풀지 않는다. */
function looser(conditions: Conditions): Attempt[] {
  const { season, ...noSeason } = conditions;
  const { colors, ...noColors } = conditions;
  const { types, ...noTypes } = conditions;
  return [
    season && { conditions: noSeason, dropped: { season } },
    colors && { conditions: noColors, dropped: { colors } },
    types && { conditions: { ...noTypes, kinds: kindsOf(types) }, dropped: { types } },
  ].filter((one) => one !== undefined);
}

/** 이 대화에서 손님이 마지막으로 말한 대상 */
const namedTarget = ({ conversation, text }: Turn) => [...wordsIn(conversation.turns), text].map((one) => readQuery(one).conditions.target).findLast(Boolean);
/** 다음 말이 이어받을 검색. 성별은 다음 말에서 다시 확인해야 맞춤 추천을 끄면 바로 빠지므로, 대상은 손님이 말한 것만 남긴다. */
function carried({ conditions, dropped }: Attempt, rest: string, turn: Turn): Turn["searched"] {
  const named = namedTarget(turn);
  const { target, ...others } = conditions;
  // AI가 손님이 말한 대상을 빠뜨렸거나, 손님의 성별이 아닌 대상을 스스로 넣었으면 누가 입을지 알 수 없다.
  if (named ? target !== named : target !== undefined && target !== wearerOf(turn.shopper)) return undefined;
  return { conditions: named ? conditions : others, rest, byRules: turn.prepared?.byRules ?? true, ...(dropped ? { loosened: true } : {}) };
}

/** outfit은 코드가 장바구니의 옷에 어울리는 옷을 찾을 때만 준다. */
export async function findClothes(raw: Record<string, unknown>, turn: Turn, outfit?: { base: Garment; except: string[] }): Promise<Result> {
  const { store, shopper, page, conversation, signal, send } = turn;
  const { similarTo, byRules } = turn.prepared ?? {};
  const query = readConditions(raw);
  const base = outfit?.base ?? (raw.goesWith ? await chosen(raw.goesWith, turn) : null);
  if (raw.goesWith && !base) return unclear;
  // 다른 옷도 함께 찾는 말이면 이 옷의 이야기에서만 조건을 읽는다. 누가 입을지와 취향은 말 전체에서 본다.
  const searches = turn.searches ?? [];
  // AI가 빠뜨린 부탁도 다른 옷의 이야기다. "니트 보여 주고 5만원 이하 바지도"에서 니트만 불렀어도 값은 바지의 것이다.
  const mine = wantedOf(query.conditions);
  const missed = mine.kinds.length > 0 ? missedIn(turn.text, searches)?.wanted : undefined;
  const words = searches.length > 1 || missed ? ownWords(turn.text, mine, missed ? [...searches, missed] : searches) : turn.text;
  const said = readQuery(words).conditions;
  // 여기 없는 성별을 말했으면 다른 옷의 이야기일 수 있어, AI가 이 옷에 건 것과 같을 때만 손님의 말로 본다.
  const spoken = readQuery(turn.text).conditions.target;
  if (spoken === query.conditions.target) said.target ??= spoken;
  // "바지는 이걸로 정했고 윗도리"처럼 보고 있는 옷도 말하므로 그 종류는 뺀다.
  const others = said.kinds?.filter((kind) => kind !== base?.kind) ?? [];
  if (base && !query.conditions.kinds && !query.conditions.types) query.conditions.kinds = others.length > 0 ? others : kindsForPlace(words, partners[base.kind]);
  // "후리스"를 겉옷으로 좁히면 바지나 윗옷인 후리스가 빠진다. 손님의 말, 보던 옷, 앞의 대화, 사진 어디에도 없는 종류는 모델이 짐작한 것이다.
  if (query.rest && !said.kinds && !said.types && !base && !page.productId && !turn.hasPhoto && conversation.turns.length === 0 && !wrap.said.test(words)) delete query.conditions.kinds;
  // "바지"라고 했는데 모델이 종류를 빠뜨리면 윗옷도 나온다.
  if (said.kinds && !query.conditions.kinds && !query.conditions.types && !saysOther.test(words) && !refusesKind.test(words)) query.conditions.kinds = said.kinds;
  if (said.types && !base && !query.conditions.kinds && !query.conditions.types && !saysOther.test(words) && !refusesKind.test(words)) query.conditions.kinds = onlyKind(words);
  // "이 코트에 맞는 바지"에서 AI가 윗옷까지 넣으면 손님이 말한 종류만 남긴다.
  if (base && others.length > 0 && query.conditions.kinds?.some((kind) => !others.includes(kind)) && others.every((kind) => query.conditions.kinds!.includes(kind)) && !refusesKind.test(words)) query.conditions.kinds = others;
  // "아빠 등산 가실 때 입을 점퍼"에서 AI가 대상을 빠뜨리면 여성 옷이 나온다.
  if (!base && !query.conditions.target && said.target !== "키즈" && wearsIt.test(words)) query.conditions.target = said.target;
  if (!base && !turn.hasPhoto) keepColors(query.conditions, said, words);
  if (base?.target === "키즈") query.conditions.target = "키즈";
  // "아이 입힐 겨울 바지"라고 했는데 모델이 대상을 빠뜨리면 어른 옷만 나온다.
  if (!query.conditions.target && wantsKidsClothes(turn.text)) query.conditions.target = "키즈";
  keepPrice(query.conditions, said, words);

  // 넣을 때 저장한 뜻끼리 견주므로 AI를 부르지 않는다. 저장한 뜻이 없으면 같은 종류를 낱말로 찾는다.
  // 코드가 읽은 말은 뜻을 묻지 않는다. 다 읽었으면 물을 것이 없고, 다른 이름을 바꿨으면 상품에 쓰는 낱말이 이미 있다.
  // 장바구니의 옷에 어울리는 옷은 그 옷의 뜻과 가까운 순서로 놓는다. 아니면 어느 옷을 담았든 같은 옷이 나온다.
  const like = similarTo ?? outfit?.base;
  const meaning = like ? await store.storedMeaning(like.id) : byRules ? null : undefined;
  if (like && !meaning) query.rest = like.type;

  // 후기로 찾아 달라는 말은 코드가 읽고 센다. 비슷한 옷은 단추로 찾으므로 보지 않는다.
  const wish = similarTo ? undefined : readReviewWish(words)?.wish;
  if (wish) query.rest = withoutWish(query.rest, wish);
  // 싼 것부터 볼 때는 별점과 후기 수의 순서를 함께 지킬 수 없다.
  const reviews = wish && (wish.by === "opinion" || raw.cheapestFirst !== true) ? await store.reviewed() : null;
  let ranked = wish && reviews ? rank(reviews, wish) : null;

  // 맞춤 추천을 끈 손님의 치수는 추천에 쓰지 않는다.
  const profile = shopper.kind === "member" && shopper.personalized ? shopper.bodyProfile : null;
  const fits = profile ? (garment: Garment) => bestOf(fitSizes(profile.body, garment, profile.preference))?.wearable === true : undefined;
  const onlyFitting = raw.fitsMe === true;
  /** "여자 바지" 다음의 "그중에 더 싼 거"는 대상을 다시 말하지 않으므로 앞에서 말한 대상으로 본다. */
  const isOwn = (target: Conditions["target"]) => isForShopper(target ?? (options.among && options.among !== page.visibleProductIds ? namedTarget(turn) : undefined), shopper, turn.text);
  /** 맞는 옷만 달라고 하지 않았으면, 손님이 입을 옷을 찾을 때 맞는 옷을 앞에 놓는다. */
  const putsFirst = (target: Conditions["target"]) => !onlyFitting && fits !== undefined && isOwn(target);
  const options = {
    count: SHOWN,
    among: amongOf(raw.among, words, turn),
    except: outfit ? outfit.except : base ? [base.id] : similarTo ? [similarTo.id] : undefined,
    keep: onlyFitting ? fits : undefined,
    cheapestFirst: raw.cheapestFirst === true,
    signal,
    meaning,
    // 어울리는 옷과 사진은 AI가 고른 느낌으로 찾으므로 가까운 옷까지 모두 본다.
    onlyClose: like || base || turn.hasPhoto ? undefined : words,
  };
  // 느낌이나 쓸 곳을 말했으면 가까운 옷 안에서만 옮긴다. 맞기만 하고 상관없는 옷이 찾던 옷을 밀어내지 않게 한다.
  const reach = like || (query.rest && byRules !== true) ? SHOWN * 2 : undefined;
  const saved = shopper.kind === "member" && shopper.personalized && !options.cheapestFirst ? (await turn.memories?.() ?? notReady).saved : [];
  // "치마는 안 입으니까 다른 거", "치마 말고 다른 거"의 치마는 찾는 옷이 아니다. "치마 보여 줘. 붙는 건 싫어요"의 치마는 찾는 옷이다.
  const wanted = clausesOf(turn.text).filter((clause) => !refusesKind.test(clause) && !saysOther.test(clause));
  // 코드가 고른 어울리는 색은 손님이 찾은 색이 아니라서, 그 색을 피하는 취향은 그대로 지킨다.
  const sought = outfit ? { ...query.conditions, colors: undefined } : query.conditions;
  const tastes = [...(conversation.heard ?? []), ...saved].filter((memory) => !isAskedNow(memory, wanted, sought));
  let why = () => "";
  const find = (asked: ReadQuery) => {
    if (ranked) {
      const [scores, isNear] = [ranked, byRules !== true && query.rest !== ""];
      const byReviews = (a: Garment, b: Garment) => { const [x, y] = [scores.get(a.id)!, scores.get(b.id)!]; return y[0] - x[0] || y[1] - x[1] || a.id.localeCompare(b.id); };
      why = () => "";
      return store.find(asked, {
        ...options, keep: (garment) => scores.has(garment.id) && options.keep?.(garment) !== false,
        // "면접 때 입을 후기 좋은 바지"는 말에 가까운 옷 안에서만 순서를 바꾼다.
        arrange: (all) => (isNear ? [...all.slice(0, SHOWN * 2).sort(byReviews), ...all.slice(SHOWN * 2)] : all.sort(byReviews)),
      });
    }
    const first = putsFirst(asked.conditions.target) ? fits : undefined;
    const order = tastes.length > 0 && !options.cheapestFirst && isOwn(asked.conditions.target) ? arrangeBy(tastes, SHOWN, first) : undefined;
    why = order?.why ?? (() => "");
    // 취향으로 순서를 정했으면 그대로 둔다. 섞으면 피하는 옷이 앞으로 온다. 한 번에 다 보여 줄 수 있어도 섞을 까닭이 없다.
    const isOpen = !asked.rest && !asked.conditions.kinds && !asked.conditions.types && !like && !base && !options.among && !onlyFitting && !options.cheapestFirst;
    const mixed = isOpen && !order ? (all: Garment[]) => (all.length <= SHOWN ? all : first ? [...byTurns(all.filter(first)), ...byTurns(all.filter((one) => !first(one)))] : byTurns(all)) : undefined;
    return store.find(asked, first || order || mixed ? { ...options, first, arrange: order?.arrange ?? mixed, reach } : options);
  };
  let found = await find(query);
  // 코드가 고른 어울리는 색은 손님 말이 아니라, 하나도 없으면 다른 조건보다 먼저 말없이 뺀다.
  if (found.length === 0 && outfit) {
    delete query.conditions.colors;
    found = await find(query);
  }
  // 손님이 말하지 않은 대상(성별)은 모델이나 규칙이 짐작해 넣은 것이라, 하나도 없으면 먼저 푼다.
  const { target, ...unsexed } = query.conditions;
  const isGuessedSex = target !== undefined && target !== "키즈" && !said.target && !turn.prepared?.namedTarget;
  // 규칙으로 다 읽은 말은 모두 조건이 되었고, 남은 말은 옷 종류뿐이다.
  const wished = byRules === true ? "" : query.rest;
  // "그중에", "여기 있는 거", "맞는 것만", "비슷한 옷"은 그 테두리 안에서 찾아 달라는 말이라 조건을 풀지 않는다.
  const mayLoosen = !options.among && !onlyFitting && !similarTo;
  // 조건도 남은 말도 없으면 번호순으로 아무 옷이나 나오므로 마지막 조건은 풀지 않는다. 짐작한 대상은 조건으로 세지 않는다.
  const loosened = (from: Conditions) => (mayLoosen ? looser(from) : [])
    .filter(({ conditions }) => wished || conditionWords(isGuessedSex ? { ...conditions, target: undefined } : conditions).length > 0);
  // 대상만 풀어도 없으면 대상을 되돌려 놓고 푼다. 아니면 남성 손님의 "보라색 코트"에 여성 코트가 나온다.
  const attempts: Attempt[] = isGuessedSex ? [{ conditions: unsexed }, ...loosened(query.conditions), ...loosened(unsexed)] : loosened(query.conditions);
  let used: Attempt = { conditions: query.conditions };
  const loosen = async () => {
    for (const attempt of attempts) {
      if (found.length > 0) break;
      used = attempt;
      found = await find({ ...query, conditions: attempt.conditions });
    }
  };
  let withoutReviews = "";
  if (found.length === 0 && ranked) {
    const leaveOut = reviews!.size === 0 ? "지금은 후기를 불러오지 못해서 후기는 빼고 찾았어요. " : "그런 후기가 달린 옷은 없어서 후기는 빼고 찾았어요. ";
    // 말한 조건의 옷이 있으면 후기를 빼고 그 옷을 보여 준다. 그런 옷이 아예 없을 때만 후기를 지킨 채 조건을 푼다.
    const kept = ranked;
    ranked = null;
    found = await find(query);
    if (found.length > 0) withoutReviews = leaveOut;
    else {
      ranked = kept;
      await loosen();
      if (found.length === 0) { ranked = null; withoutReviews = leaveOut; }
    }
  }
  await loosen();
  // 하나도 없으면 풀어 본 조건이 아니라 손님이 말한 조건을 말한다.
  if (found.length === 0) used = { conditions: isGuessedSex ? unsexed : query.conditions };

  // 다른 방법이나 후기로 찾았거나, AI나 단추가 남은 말을 쓴 검색은 조건만으로 다시 만들 수 없어 이어받지 않는다.
  const isOrdinary = !base && !similarTo && !wish && !options.among && !onlyFitting && !options.cheapestFirst && !turn.hasPhoto && !turn.prepared?.isGuess && (!query.rest || byRules !== undefined);
  const carry = () => { if (isOrdinary) turn.searched = carried(used, query.rest, turn); };
  const wordsFor = soughtWords({ conditions: used.conditions, rest: wished }, base, similarTo);
  const place = !options.among ? "" : options.among !== page.visibleProductIds ? "보여 드린 옷 가운데 " : "화면에 있는 옷 가운데 ";
  const unfitted = onlyFitting && !profile ? `${whyNotMeasured(shopper)} 몸에 맞는지는 거르지 못했어요. ` : "";
  // 조건이 둘 이상인 단추는 아래의 말과 조건을 빼는 단추로 답한다. 그보다 적으면 뺄 것이 없어 따로 말한다.
  if (found.length === 0 && turn.prepared?.settles && (wordsFor.conditions?.length ?? 0) < 2) {
    const kind = used.conditions.kinds?.[0];
    const name = kind ? kindNames[kind] : "옷";
    // 그런 옷이 하나도 없으면 치수 탓이 아니다.
    const isUnfit = onlyFitting && profile !== null && (await store.find({ conditions: used.conditions, rest: "" }, { count: 1, signal, meaning: null })).length > 0;
    const sorry = base ? `${base.name}에 어울리는 옷을 못 찾았어요.` : similarTo ? "비슷한 옷을 못 찾았어요." : isUnfit ? `치수에 맞는 ${object(name)} 못 찾았어요.` : `지금은 보여 드릴 ${subject(name)} 없어요.`;
    send({ type: "say", text: `${unfitted}${sorry}` });
    const next = similarTo || isUnfit ? name : "옷";
    // 방금 누른 단추는 다시 권하지 않는다.
    if (!(options.cheapestFirst && next === name)) send({ type: "offer", offers: [{ kind: "say", label: `싼 ${next}부터 보여 줘` }] });
    return { content: { found: [] }, ends: true };
  }
  if (found.length === 0) {
    turn.missed ??= wordsFor.conditions ?? [];
    (turn.unsaid ??= []).push({ type: "say", text: `${unfitted}${place}${wordsFor.missing}` });
    // 조건이 둘 이상이면 화면이 하나씩 빼는 단추를 주므로 여기서 끝낸다. 그보다 적으면 누를 것이 없어 AI가 이어받는다.
    // 코드가 풀어 보지 않은 검색도 AI가 이어받는다. 여자 바지를 본 손님의 "회색으로"를 AI가 보여 준 옷에서만 찾았으면, 스스로 고칠 수 있어야 한다.
    const ends = turn.prepared?.settles || (mayLoosen && turn.missed.length > 1) || undefined;
    if (ends) carry();
    return { content: { found: [], ...(unfitted ? { note: "손님의 치수를 쓸 수 없어 몸에 맞는지는 거르지 못했음. 그렇다고 말할 것" } : {}) }, ends };
  }
  const text = [
    turn.isRetry && "말씀하신 조건에 맞는 옷이 없어서 조건을 바꿔 찾았어요. ",
    withoutReviews,
    isGuessedSex && !used.conditions.target && `${target} 옷 가운데는 없어서 모든 옷에서 찾았어요. `,
    // 어울리는 옷의 색은 손님이 말했을 때만 뺐다고 말한다. 아니면 AI가 고른 색이다.
    used.dropped && !(base && used.dropped.colors && !used.dropped.colors.some((color) => said.colors?.includes(color))) && `${conditionWords(used.dropped).join(", ")} 조건에 맞는 옷이 없어서 그 조건은 뺐어요. `,
    unfitted,
    `${place}${wordsFor.found} ${found.length}벌 골라 왔어요.`,
    onlyFitting && profile && (isGuessedFor(found, profile) ? " 짐작한 치수로 보고 맞는 옷만 골랐어요." : " 치수를 보고 몸에 맞는 옷만 골랐어요."),
    putsFirst(used.conditions.target) && fitNote(found, fits!, profile!, options.cheapestFirst || ranked !== null),
    why(),
    wish && ranked && !options.cheapestFirst && orderWords(wish, reviews!.get(found[0]!.id)!),
    options.cheapestFirst && (!wish ? " 싼 것부터 보여 드릴게요." : ranked ? " 그런 후기가 달린 옷만 골라 싼 것부터 보여 드릴게요." : " 후기는 빼고 싼 것부터 보여 드릴게요."),
    // "아까 카고 중에 제일 싼 거 얼마였어?"는 옷이 아니라 값을 묻는 말이다.
    options.cheapestFirst && /얼마|가격/.test(turn.text) && ` 가장 싼 옷은 ${won(found[0]!.price)}이에요.`,
  ].filter(Boolean).join("");
  // 화면은 옷을 바로 앞의 말 아래에 붙인다.
  send({ type: "say", text });
  send({ type: "products", productIds: found.map(({ id }) => id) });
  const content = { found: found.map(brief) };
  learn(turn, content);
  carry();
  turn.isComparable = found.length > 1 && found.every(({ kind }) => kind === found[0]!.kind);
  const isVague = (["kinds", "types", "colors", "notColors", "minPrice", "maxPrice"] as const).every((key) => used.conditions[key] === undefined);
  if (isVague && !base && !similarTo && !wish && !options.among && !onlyFitting && !options.cheapestFirst && !turn.hasPhoto) {
    const kept = carried(used, query.rest, turn);
    turn.vague = kept && { conditions: kept.conditions, rest: kept.rest, found };
  }
  return { content, ends: true };
}

/** 손님이 바로 앞에서 한 말. 남의 옷 이야기였는지 볼 때 쓴다. */
export const saidBefore = ({ turns }: Conversation) => wordsIn(turns.slice(-3));
const wordsIn = (turns: Conversation["turns"]) => turns.flat().flatMap(({ role, content }) => (role === "user" && typeof content === "string" ? [content] : []));

/** 이번 대화에서 바로 지키고, 저장할 곳이 있으면 "기억해 줘" 단추를 준다. 저장은 손님이 눌러야 하고, 화면이 한다. */
async function rememberTaste(raw: Record<string, unknown>, turn: Turn): Promise<Result> {
  const { conversation, shopper, signal, send } = turn;
  // 남이 입을 옷 이야기는 손님의 취향이 아니다. "엄마 선물 찾아요" 다음에 온 "치마는 안 입어요"도 누구 이야기인지 알 수 없다.
  const tastes = [...saidBefore(conversation), turn.text].some((text) => namesOther.test(text)) ? [] : readTastes(raw, turn.text);
  if (tastes.length === 0) return { content: "기억하지 않았음. 손님이 늘 좋아하거나 피한다고 분명히 말한 옷 종류, 색, 가격만 기억할 수 있음. 기억했다고 말하지 말고 손님의 말에 답할 것" };
  // 맞춤 추천을 끈 손님에게는 저장해도 쓰지 않으므로 기억하겠다고 하지 않는다.
  const canSave = shopper.kind === "guest" || (shopper.kind === "member" && shopper.personalized);
  const { ready } = canSave ? await turn.memories?.() ?? notReady : notReady;
  signal.throwIfAborted();
  conversation.heard = [...tastes.toReversed(), ...(conversation.heard ?? []).filter(({ text }) => !tastes.some((taste) => taste.text === text))].slice(0, MAX_HEARD);
  const text = ready ? "네, 이제 말씀하신 대로 골라 드릴게요. 다음에 오셔도 기억할까요?" : "네, 이번 대화에서는 말씀하신 대로 골라 드릴게요.";
  if (!turn.hasHeard) send({ type: "say", text });
  turn.hasHeard = true;
  if (ready) send({ type: "offer", offers: tastes.map((memory) => ({ kind: "remember", label: `“${memory.text}” 기억해 줘`, memory })) });
  return { content: text, ends: true };
}

/** 무엇으로 찾았는지. 실제로 쓴 조건만 말한다. 함께 입을 옷의 종류와 색은 손님이 말한 것이 아니라 AI가 골랐을 수 있어 말하지 않는다. */
function soughtWords({ conditions, rest }: ReadQuery, base: Garment | null, similarTo?: Garment): { found: string; missing: string; conditions?: string[] } {
  const missing = (what: string) => `${what} 못 찾았어요. 조건을 하나만 바꿔 주시겠어요?`;
  if (similarTo) return { found: "이 옷과 비슷한 옷으로", missing: "비슷한 옷을 못 찾았어요." };
  if (base) {
    const { minPrice, maxPrice, season } = conditions;
    const garments = [`${base.name}에 어울리는`, ...conditionWords({ minPrice, maxPrice, season }), "옷"].join(" ");
    return { found: `${garments}으로`, missing: missing(`${garments}을`) };
  }
  const words = conditionWords(conditions);
  const said = words.join(", ");
  if (!said) return { found: "말씀하신 것에 가까운 옷으로", missing: missing("말씀하신 옷을") };
  return { found: rest ? `${said} 조건에서 말씀하신 것에 가까운 옷으로` : `${said} 조건으로`, missing: missing(`${said} 조건에 맞는 옷을`), conditions: words };
}

const whyNotMeasured = (shopper: Shopper) =>
  shopper.kind === "guest" ? "로그인하지 않으셔서" : shopper.kind === "unknown" ? "치수를 불러오지 못해서" : shopper.personalized ? "치수를 아직 몰라서" : "맞춤 추천을 꺼 두셔서";

/** 모델이 옮긴 사이즈, 손님의 말에 나온 사이즈, 화면에서 고른 사이즈 순서로 본다. */
function askedSize(raw: unknown, garment: Garment, { text, page }: Turn): string | undefined {
  if (typeof raw === "string" && raw.trim()) return raw;
  const said = text.split(/[^0-9A-Za-z()]+/).find((word) => findSize(garment, word.toUpperCase()) && word === word.toUpperCase());
  return said ?? (page.productId === garment.id ? page.size : undefined);
}

/** 말하고, 누를 것이 있으면 주고, 답을 끝낸다. */
export function tell(turn: Turn, text: string, offers: ClerkOffer[] = []): Result {
  turn.send({ type: "say", text });
  if (offers.length > 0) turn.send({ type: "offer", offers });
  return { content: text, ends: true };
}

/** 사이즈를 잴 치수. 잴 수 없는 손님이면 대신 할 말 */
export function profileOrReply(shopper: Shopper): { profile: BodyProfile } | { text: string; offers: ClerkOffer[] } {
  if (shopper.kind === "unknown") return { text: "지금은 손님 치수를 불러오지 못했어요. 잠시 뒤에 다시 물어봐 주세요.", offers: [] };
  if (shopper.kind === "guest") return { text: "맞는 사이즈를 재려면 손님 치수가 필요해요. 로그인해 주시면 바로 재 드릴게요.", offers: [{ kind: "open", label: "로그인", path: "/login" }] };
  if (!shopper.bodyProfile) return { text: "맞는 사이즈를 재려면 손님 치수가 필요해요. 키와 몸무게만 적어도 돼요.", offers: [{ kind: "open", label: "체형 입력", path: "/join" }] };
  return { profile: shopper.bodyProfile };
}

/** isNamed면 보고 있는 옷이라도 어떤 옷을 쟀는지 말한다. 손님이 다른 옷을 물었을 수도 있을 때 쓴다. */
export async function measureSize(raw: Record<string, unknown>, turn: Turn, isNamed = false): Promise<Result> {
  const { shopper, page, send } = turn;
  const garment = await chosen(raw.productId, turn);
  if (!garment) return unclear;
  const able = profileOrReply(shopper);
  if (!("profile" in able)) return tell(turn, able.text, able.offers);

  const { text: measured, basis, size, hemCutCm, second } = sizeAnswer(able.profile, garment, askedSize(raw.size, garment, turn));
  const text = `${page.productId === garment.id && !isNamed ? "" : `${garment.name} 치수로 재 봤어요. `}${measured}${garment.soldOut ? " 지금은 품절이라 담을 수 없어요." : ""}`;
  if (size && page.productId === garment.id) send({ type: "point", target: { kind: "size", size } });
  send({ type: "say", text, ...(basis ? { basis } : {}) });
  learn(turn, text);
  if (size) {
    // 크롤링한 옷은 색 이름이 없어 담을 색과 재고를 쇼핑몰 서버에 묻는다.
    const shop = garment.colorNames.length === 0 && !garment.soldOut && turn.shopApiUrl ? await findStock(turn.shopApiUrl, garment.id, turn.signal) : null;
    send({ type: "offer", offers: cartOffers(garment, [{ size, hemCutCm }, ...(second ? [second] : [])], turn, shop) });
  }
  return { content: text, ends: true };
}

/** 색 이름 바로 뒤에 싫다는 말이 온다. "차콜이랑 블랙 말고"처럼 색을 나란히 말하면 하나를 건너뛰고 본다. */
const refused = /^ ?(?:색|컬러)?(?: ?(?:이랑|랑|이나|나|하고|와|과|도|,) ?\S+)?(?:은|는|이|가|도|을|를)? ?(?:말고|빼고|제외|아닌|아니고|싫|별로|보다|안 ?(?:어울|좋아|입))/;
/** 단추에 넣을 색. 싫다고 한 색은 빼고, 손님이 말한 색, 상품 화면에서 고른 색 순서로 본다. 둘 다 없으면 남은 색에서 고르게 한다. */
function colorsToOffer({ id, colorNames }: Garment, { text, page }: Turn): string[] {
  // 빈칸이 길게 이어지면 정규식이 오래 걸려서 하나로 줄이고 본다.
  const spoken = text.replace(/\s+/g, " ");
  const isRefused = (word: string) => spoken.split(word).slice(1).some((after) => refused.test(after));
  // 색 이름이 "블랙"인 옷을 "검정 말고"라고도 한다. 이 옷의 다른 색 이름은 그 색만 가리키는 말이라 뺀다.
  const alike = (name: string) => (Object.values(colorWords).find((words) => words.includes(name)) ?? []).filter((word) => !colorNames.includes(word));
  const left = colorNames.filter((name) => ![name, ...alike(name)].some(isRefused));
  const said = left.filter((name) => text.includes(name));
  if (said.length > 0) return said;
  // "검정"처럼 색 이름과 다르게 말했으면 어느 색인지 확실하지 않으니, 화면에서 고른 색으로 좁히지 않는다.
  const isPicked = page.productId === id && !readQuery(text).conditions.colors && left.some((name) => name === page.colorName);
  return isPicked ? [page.colorName!] : left;
}

/** shop은 쇼핑몰 서버에 물은 색과 재고. 있으면 그 사이즈에서 팔고 품절이 아닌 색만 준다. 남은 수를 모르면(null) 품절이 아니다. */
function cartOffers(garment: Garment, picks: { size: string; hemCutCm: number }[], turn: Turn, shop: ShopStock | null): ClerkOffer[] {
  const { page } = turn;
  const path = `/products/${encodeURIComponent(garment.id)}`;
  const colors = garment.soldOut ? [] : colorsToOffer(shop ? { ...garment, colorNames: shop.colorNames } : garment, turn);
  const canBuy = (size: string, colorName: string) => !shop || shop.stock.some((row) => row.size === size && row.colorName === colorName && row.left !== 0);
  const offered = picks
    .map((pick) => ({ ...pick, colors: colors.filter((colorName) => canBuy(pick.size, colorName)).slice(0, picks.length > 1 ? COLOR_BUTTONS_FOR_TWO : COLOR_BUTTONS) }))
    .filter((pick) => pick.colors.length > 0);
  // 품절이거나, 남은 색이 없거나, 색 이름을 모르면 담을 수 없다. 다른 옷을 찾거나 상품 화면에서 직접 고르게 한다.
  if (offered.length === 0) return page.productId === garment.id ? [{ kind: "say", label: "비슷한 옷 보여 줘" }] : [{ kind: "open", label: "상품 보기", path }];
  const productId = garment.id;
  const name = turn.measuresMany ? `${garment.name} ` : "";
  // 밑단을 줄이면 교환과 반품이 안 되므로 줄이지 않고 담는다. 줄일지는 장바구니에서 손님이 고른다.
  return [
    ...offered.flatMap(({ size, colors }) => colors.map((colorName): ClerkOffer => ({ kind: "addToCart", label: `${name}${colorName} ${size} 담기`, item: { productId, size, colorName, hemCutCm: 0 } }))),
    ...offered.map(({ size, hemCutCm, colors }): ClerkOffer => ({ kind: "wear", label: `${name}${colors[0]} ${size} 입어 보기`, item: { productId, size, colorName: colors[0]!, hemCutCm } })),
  ];
}

async function readProduct(raw: Record<string, unknown>, turn: Turn): Promise<Result> {
  const garment = await chosen(raw.productId, turn);
  if (!garment) return unclear;
  if (turn.prepared?.sizePart) return readSizes(garment, turn.prepared.sizePart, turn);
  const field = readable.find((one) => one === raw.field) ?? "other";
  // 이름, 브랜드, 가격은 facts에 없어도 모든 옷에 있다. "적혀 있지 않아요"라고 하면 거짓말이 된다.
  const asksBasic = field === "other" && typeof raw.about === "string" ? raw.about : "";
  const basic = garment.brand && /브랜드|상표|메이커/.test(asksBasic) ? `브랜드는 ${quoted(garment.brand)} 적혀 있어요.` : /가격|얼마/.test(asksBasic) ? `가격은 ${won(garment.price)}이에요.` : "";
  if (basic) {
    const text = `${ownerOf(garment, turn)}${basic}`;
    learn(turn, text);
    turn.send({ type: "say", text });
    return { content: text, ends: true };
  }
  const about = typeof raw.about === "string" && raw.about.trim() ? raw.about.trim().slice(0, 20) : factNames.other;
  // 쇼핑몰에 달린 후기가 먼저다. 예시 옷은 옷에 적힌 후기를 쓴다.
  const reviews = field === "reviews" ? await turn.store.reviewsOf(garment.id) : null;
  const written = field === "sizeChart" ? sizeChart(garment) : reviews ? reviews.lines.join("\n") : garment.facts[field];
  if (!written) return notStated(garment, field, about, turn);
  const asked = field === "reviews" ? reviewTopics.find((one) => one.about === about) : undefined;
  if (asked) {
    const lines = written.split("\n").filter((line) => asked.written.test(line));
    // "길다는 말"을 물었는데 앞에 적힌 "짧아요"만 보여 주면 길다는 말이 없는 것처럼 보인다.
    const side = asked.sides.find((one) => one.asked.test(turn.text));
    // "비친다는 말"에 "안 비쳐요"를 먼저 보여 주지 않게, 같은 의견으로 읽은 줄이 있으면 그 줄을 앞에 놓는다.
    const wanted = opinionsIn(turn.text.replace(/(?:다는|단|다던|다고)(?![가-힣])/g, "다")).filter((opinion) => opinion.startsWith(`${about}:`));
    const isSame = (line: string) => opinionsIn(line).some((opinion) => wanted.includes(opinion));
    const hasSame = lines.some(isSame);
    const isAsked = (line: string) => (hasSame ? isSame(line) : side?.written.test(line) ?? true);
    return quoteReviews([...lines.filter(isAsked), ...lines.filter((line) => !isAsked(line))].slice(0, MAX_REVIEWS), garment, turn);
  }

  if (field === "sizeChart" && turn.page.productId === garment.id) turn.send({ type: "point", target: { kind: "sizeTable" } });
  const label = field === "sizeChart" ? "사이즈표" : factNames[field];
  const value = reviews ? summaryOf(reviews) : written;
  const isLong = value.length > MAX_QUOTE;
  const basis = { label, value: isLong ? `${value.slice(0, MAX_QUOTE)}…` : value };
  const start = `${ownerOf(garment, turn)}${topic(label)}`;
  learn(turn, `${label}: ${value}`);
  if (quotable.includes(field) && !isLong) {
    // 사진을 보고 짐작한 값은 적혀 있는 것처럼 말하지 않는다. (from-crawl.ts)
    const text = field === "waistBanding" && value.includes("짐작") ? `${start} ${value.startsWith("없음") ? "없는" : "있는"} 것으로 보여요. 사진을 보고 짐작한 거예요.` : `${start} ${quoted(value)} 적혀 있어요.`;
    turn.send({ type: "say", text, basis });
    return { content: text, ends: true };
  }
  turn.basis = basis;
  (turn.unsaid ??= []).push({ type: "say", text: `${start} 이렇게 적혀 있어요.`, basis });
  return { content: { product: garment.name, field: label, value, rule: "여기 적힌 것만 말하고 짐작은 더하지 말 것" }, ends: turn.prepared?.settles };
}
/** AI가 간추릴 후기. 수와 평균은 코드가 센 것을 준다. */
function summaryOf({ count, stars, fits, lines }: ReviewDigest): string {
  const sizes = [["맞았다", fits.right], ["작았다", fits.small], ["컸다", fits.large]].filter(([, people]) => people !== 0).map(([word, people]) => `${word} ${people}명`).join(", ");
  return [`후기 ${count}개, 별점 평균 ${stars.toFixed(1)}점, 사이즈가 ${sizes}`, ...lines.slice(0, MAX_REVIEWS_FOR_AI)].join("\n");
}

/** 손님이 물은 이야기가 적힌 후기를 고치지 않고 옮긴다. */
function quoteReviews(lines: string[], garment: Garment, turn: Turn): Result {
  const value = lines.join(" / ");
  const text = `${ownerOf(garment, turn)}${value ? "후기는 이렇게 적혀 있어요." : "후기에 그 이야기는 없어요."}`;
  if (value) learn(turn, `후기: ${value}`);
  turn.send({ type: "say", text, ...(value ? { basis: { label: "후기", value } } : {}) });
  return { content: value ? `후기: ${value}` : text, ends: true };
}
/** 보고 있는 상품이 아니면 어떤 옷의 이야기인지 밝힌다. */
const ownerOf = ({ id, name }: Garment, { page }: Turn) => (page.productId === id ? "" : `${name}의 `);

/* 화면은 topic이 같은 질문을 한 묶음으로 센다. 화면(answer-question.ts)이 쓰는 이름에 맞춘다. */
const topicNames: Partial<Record<(typeof readable)[number], string>> = { material: "fabric", thickness: "thick", washing: "wash", sizeChart: "size" };
const otherTopics: [RegExp, string][] = [[/배송|도착/, "delivery"], [/교환|환불|반품/, "return"], [/비침|비치/, "sheer"], [/밑단|수선/, "hem"]];
const topicOf = (field: (typeof readable)[number], about: string) =>
  field === "other" ? otherTopics.find(([words]) => words.test(about))?.[1] ?? `other:${about}` : topicNames[field] ?? field;

/** 없는 정보는 AI가 짐작해서 답하지 않도록 여기서 답을 끝낸다. */
export function notStated(garment: Garment, field: (typeof readable)[number], about: string, turn: Turn): Result {
  const name = field === "sizeChart" ? "사이즈표" : field === "other" ? about : factNames[field];
  const text = `${ownerOf(garment, turn)}${topic(name)} 상품 정보에 적혀 있지 않아요. 판매자에게 물어볼까요?`;
  turn.send({ type: "say", text });
  turn.send({ type: "offer", offers: [{ kind: "askSeller", label: "판매자에게 묻기", productId: garment.id, topic: topicOf(field, about), title: `${name} 문의`, question: turn.text.slice(0, 200) }] });
  return { content: text, ends: true };
}

/** 짐작하거나 어림잡은 값은 "약"을 붙인다. */
const cm = (row: SizeRow, part: SizePart) => `${(part === "inseamCm" && row.inseamIsEstimate) || row.guessed?.includes(part) || row.estimated?.includes(part) ? "약 " : ""}${row[part]}cm`;

/** 한 부위의 치수를 사이즈마다 말한다. 값이 없는 사이즈는 뺀다. */
function readSizes(garment: Garment, part: SizePart, turn: Turn): Result {
  const name = partNames[part];
  const value = garment.sizes.filter((row) => row[part] !== null).map((row) => `${row.size} ${cm(row, part)}`).join(", ");
  if (!value) return notStated(garment, "other", name, turn);
  if (turn.page.productId === garment.id) turn.send({ type: "point", target: { kind: "sizeTable" } });
  // 단면은 둘레가 아니라서 어떻게 잰 값인지 함께 말한다.
  const text = `${ownerOf(garment, turn)}${topic(name)} ${value}예요.${part === "chestFlatCm" ? " 옷을 펴 놓고 잰 폭이에요." : ""}`;
  learn(turn, text);
  turn.send({ type: "say", text, basis: { label: "사이즈표", value } });
  return { content: text, ends: true };
}

function sizeChart({ sizes }: Garment): string {
  return sizes.map((row) => {
    const stated = sizeParts.filter((part) => row[part] !== null).map((part) => `${partNames[part]} ${cm(row, part)}`);
    return stated.length > 0 ? `${row.size}: ${stated.join(", ")}` : "";
  }).filter(Boolean).join(" / ");
}

