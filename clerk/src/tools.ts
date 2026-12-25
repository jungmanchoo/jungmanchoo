import type { ClerkEvent, ClerkOffer, PageView } from "./contract.js";
import type { Conversation } from "./conversations.js";
import { bestOf, fitSizes } from "./fit/room.js";
import { findSize, sizeAnswer } from "./fit/words.js";
import { type Conditions, type FactField, factNames, type Garment, type Kind, sizeParts } from "./garment.js";
import type { GarmentStore } from "./garments/store.js";
import type { Tool } from "./llm.js";
import { colors, kinds, readConditions, seasons, targets, types } from "./search/conditions.js";
import { readQuery } from "./search/read-query.js";
import { colorWords } from "./search/words.js";
import type { Shopper } from "./shopper.js";

/*
 * AI가 부를 수 있는 도구. 도구는 화면에 이벤트를 보낼 뿐 장바구니나 주문을 바꾸지 않는다.
 * 틀리면 안 되는 말(사이즈, "적혀 있지 않아요")은 AI에게 맡기지 않고 여기서 문장까지 만든 뒤 답을 끝낸다.
 */

export type Turn = {
  store: Pick<GarmentStore, "find" | "byIds">;
  shopper: Shopper;
  page: PageView;
  conversation: Conversation;
  /** 손님이 이번에 한 말 */
  text: string;
  hasPhoto?: boolean;
  signal: AbortSignal;
  send: (event: ClerkEvent) => void;
  /** 방금 읽은 상품 정보. 다음에 하는 말의 근거로 붙인다. */
  basis?: { label: string; value: string };
};
/** ends가 true면 도구가 이미 답했으니 AI에게 다시 묻지 않는다. */
type Result = { content: unknown; ends?: true };

const SHOWN = 6;
const COLOR_BUTTONS = 3;
/** 두 사이즈를 함께 권하면 단추가 두 배가 되어 색을 줄인다. */
const COLOR_BUTTONS_FOR_TWO = 2;
/** 이 옷에 받쳐 입는 옷의 종류 */
const partners: Record<Kind, Kind[]> = { pants: ["top", "outer"], skirt: ["top", "outer"], top: ["pants", "skirt", "outer"], outer: ["top", "pants", "skirt", "dress"], dress: ["outer"] };
const readable = [...(Object.keys(factNames) as FactField[]), "sizeChart"] as const;
const partNames = { waistFlatCm: "허리 단면", hipFlatCm: "엉덩이 단면", hemFlatCm: "밑단 단면", inseamCm: "다리 안쪽 길이", shoulderCm: "어깨", chestFlatCm: "가슴 단면", lengthCm: "총장", sleeveCm: "소매" };

const list = (values: readonly string[], description: string) => ({ type: "array", items: { type: "string", enum: values }, description });
const define = (name: string, description: string, properties: Record<string, unknown>, required: string[] = []): Tool =>
  ({ type: "function", function: { name, description, parameters: { type: "object", properties, required } } });
const productId = { type: "string", description: "상품 번호. 빼면 손님이 지금 보고 있는 상품" };

export const tools: Tool[] = [
  define("find_clothes", "조건에 맞는 옷을 찾아 화면에 보여 준다. 옷을 찾거나 추천해 달라는 말, 이어서 좁혀 달라는 말에 쓴다.", {
    kinds: list(kinds, "손님이 바지, 자켓처럼 넓은 말을 했을 때. 그런 말이 없으면 비운다"),
    types: list(types, "손님이 슬랙스, 코트처럼 분명한 종류를 말했을 때만. kinds 대신 쓴다. 소재나 느낌만 듣고 종류를 짐작하지 않는다. 플리츠, 크롭처럼 여기 없는 말은 rest에 적는다"),
    colors: list(colors, "손님이 원한 색"),
    notColors: list(colors, "손님이 싫다고 한 색"),
    minPrice: { type: "integer", description: "원" },
    maxPrice: { type: "integer", description: "원" },
    target: { type: "string", enum: targets },
    season: { type: "string", enum: seasons, description: "손님이 계절을 말했을 때" },
    rest: { type: "string", description: "조건으로 나타낼 수 없는 말. 손님이 쓴 낱말을 맨 앞에 그대로 적고, 상품 이름에 쓰일 다른 이름이 있으면 나란히 적는다. 예: 야상이면 '야상, 필드 자켓, field jacket'. 느낌과 상황은 상품 설명에 나올 말로 푼다. 예: 면접이면 '단정하고 격식 있는, 무늬 없는, 긴바지'. 손님이 말하지 않은 계절이나 종류는 덧붙이지 않는다" },
    among: { type: "string", enum: ["all", "previous", "visible"], description: "previous는 바로 앞에 보여 준 옷 가운데('그중에'), visible은 지금 화면에 보이는 옷 가운데('여기 있는 거')" },
    goesWith: { type: "string", description: "이 상품 번호의 옷과 함께 입을 옷을 찾을 때. 어울리는 색과 느낌은 colors와 rest에 직접 고른다" },
    cheapestFirst: { type: "boolean", description: "싼 것부터 보여 달라고 할 때" },
    fitsMe: { type: "boolean", description: "손님이 자기 몸에 맞는 것만 보여 달라고 할 때" },
  }),
  define("measure_size", "손님 몸에 맞는 사이즈를 재서 손님에게 바로 답한다. 맞는지, 어떤 사이즈를 살지 묻거나 담아 달라고 할 때 쓴다. 사이즈는 이 도구로만 말한다.", {
    productId,
    size: { type: "string", description: "손님이 콕 집어 물은 사이즈. 예: M" },
  }),
  define("read_product", "상품 정보에 적힌 것을 읽는다. 상품에 대한 질문에는 짐작하지 말고 꼭 쓴다. 적혀 있지 않으면 판매자에게 묻는 단추를 보여 주고 끝낸다.", {
    productId,
    field: { type: "string", enum: readable, description: "material 소재, thickness 두께, stretch 신축성, lining 안감, waistBanding 허리 밴딩, washing 세탁, reviews 후기, note 상품 설명, sizeChart 사이즈표 치수, other 나머지 모두(배송, 재고, 원산지 등)" },
    about: { type: "string", description: "무엇을 묻는지 낱말 하나. 예: 원산지" },
  }, ["field", "about"]),
];

export const workingWords: Record<string, string> = { find_clothes: "옷을 찾아보고 있어요", measure_size: "사이즈를 재 보고 있어요", read_product: "상품 정보를 읽고 있어요" };

export async function runTool(name: string, raw: Record<string, unknown>, turn: Turn): Promise<Result> {
  if (name === "find_clothes") return findClothes(raw, turn);
  if (name === "measure_size") return measureSize(raw, turn);
  if (name === "read_product") return readProduct(raw, turn);
  return { content: `${name}이라는 도구는 없음` };
}

/** AI에게 알려 주는 옷의 모양. 여기 적힌 값은 AI가 말해도 된다. */
export const brief = ({ id, name, brand, kind, type, price, colorNames, colors: families, material, description, sizes }: Garment) =>
  ({ id, name, brand, kind, type, material, about: description.slice(0, 80), price: `${price.toLocaleString("ko-KR")}원`, colors: colorNames.length > 0 ? colorNames : families, sizes: sizes.map(({ size }) => size) });

/** 화면에 있거나 이 대화에서 보여 준 옷만 고를 수 있다. AI가 번호를 지어내도 엉뚱한 옷을 말하지 않는다. */
async function chosen(raw: unknown, { page, conversation, store }: Turn): Promise<Garment | null> {
  const id = typeof raw === "string" && raw !== "" ? raw : page.productId;
  if (!id || ![page.productId, ...page.visibleProductIds, ...conversation.shownIds].includes(id)) return null;
  return (await store.byIds([id]))[0] ?? null;
}
const unclear: Result = { content: "어느 옷인지 알 수 없음. 손님에게 어떤 옷인지 물어볼 것" };

function learn({ conversation, signal }: Turn, fact: unknown) {
  signal.throwIfAborted();
  conversation.known.push(typeof fact === "string" ? fact : JSON.stringify(fact));
}

/* "그중에"와 "여기 있는 거"를 모델이 놓치면 보여 준 적 없는 옷이 섞인다. 뜻이 분명한 말이라 손님의 말에서도 직접 찾는다. */
const saysPrevious = /그\s?중|이\s?중에/;
const saysVisible = /여기\s?(있는|보이는)|이 화면/;
/** "여기 있는 거 말고", "그중에는 없네요. 다른 거"는 그 옷들을 빼 달라는 말이고, "여기 있는 거랑 어울리는"은 다른 옷을 찾는 말이다. */
const saysOther = /말고|빼고|다른\s?(?:거|것|옷|바지|치마|상의|윗옷|겉옷|신발)|없(?:네|어|었|는데)|어울리|받쳐/;
/** "치마는 싫고", "바지는 안 입어요", "바지랑 같이 입을"에 나온 종류는 찾는 옷이 아니다. 넓게 걸려도 종류를 채우지 않을 뿐이다. */
const refusesKind = /싫|별로|제외|아닌|아니고|안\s?(?:입|좋아|어울)|(?:같이|함께)\s?입/;
const saysLimit = /[만천]\s*원?\s*(대|이하|미만|안쪽|안으로|까지|밑|아래|이상|넘는|부터|정도|쯤|내외)/;
/** "4만원 넘는 건 빼고", "4만원 이상은 부담스러워요"는 규칙으로 읽으면 뜻이 뒤집힌다. */
const refusesPrice = /(?:이상|넘는)[^.!?]{0,15}(?:빼|말고|부담|싫)/;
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
function amongOf(raw: unknown, { text, page, conversation }: Turn): string[] | undefined {
  const isClear = !saysOther.test(text);
  if (raw === "visible" && page.visibleProductIds.length > 0) return page.visibleProductIds;
  const isPrevious = raw === "previous" || (isClear && saysPrevious.test(text));
  if (isPrevious && conversation.shownIds.length > 0) return conversation.shownIds;
  // 가리키는 옷이 하나도 없으면 "없어요"라고 하기보다 모든 옷에서 찾는다.
  return (isPrevious || (isClear && saysVisible.test(text))) && page.visibleProductIds.length > 0 ? page.visibleProductIds : undefined;
}

async function findClothes(raw: Record<string, unknown>, turn: Turn): Promise<Result> {
  const { store, shopper, page, conversation, signal, send } = turn;
  const query = readConditions(raw);
  const base = raw.goesWith ? await chosen(raw.goesWith, turn) : null;
  if (raw.goesWith && !base) return unclear;
  const said = readQuery(turn.text).conditions;
  if (base && !query.conditions.kinds && !query.conditions.types) query.conditions.kinds = said.kinds ?? partners[base.kind];
  // "후리스"를 겉옷으로 좁히면 바지나 윗옷인 후리스가 빠진다. 손님의 말, 보던 옷, 앞의 대화, 사진 어디에도 없는 종류는 모델이 짐작한 것이다.
  if (query.rest && !said.kinds && !said.types && !base && !page.productId && !turn.hasPhoto && conversation.turns.length === 0) delete query.conditions.kinds;
  // "바지"라고 했는데 모델이 종류를 빠뜨리면 윗옷도 나온다.
  if (said.kinds && !query.conditions.kinds && !query.conditions.types && !saysOther.test(turn.text) && !refusesKind.test(turn.text)) query.conditions.kinds = said.kinds;
  if (base?.target === "키즈") query.conditions.target = "키즈";
  keepPrice(query.conditions, said, turn.text);

  // 맞춤 추천을 끈 손님의 치수는 추천에 쓰지 않는다.
  const profile = raw.fitsMe === true && shopper.kind === "member" && shopper.personalized ? shopper.bodyProfile : null;
  const options = {
    count: SHOWN,
    among: amongOf(raw.among, turn),
    except: base ? [base.id] : undefined,
    keep: profile ? (garment: Garment) => bestOf(fitSizes(profile.body, garment, profile.preference))?.wearable === true : undefined,
    cheapestFirst: raw.cheapestFirst === true,
    signal,
  };
  let found = await store.find(query, options);
  // 손님이 말하지 않은 대상(성별)은 모델이 짐작한 것이다. 그것 때문에 하나도 없으면 풀고 다시 찾는다.
  const { target, ...rest } = query.conditions;
  const isRelaxed = found.length === 0 && target !== undefined && target !== "키즈" && !said.target;
  if (isRelaxed) found = await store.find({ ...query, conditions: rest }, options);
  const notes = [
    raw.fitsMe === true && !profile && "손님의 치수를 쓸 수 없어 몸에 맞는지는 거르지 못했음. 그렇다고 말할 것",
    isRelaxed && found.length > 0 && `${target} 옷 가운데는 없어서 대상을 가리지 않고 찾았음. 그렇다고 말할 것`,
  ].filter(Boolean);
  const note = notes.length > 0 ? { note: notes.join(". ") } : {};
  if (found.length === 0) return { content: { found: [], ...note } };
  // 끊긴 답이면 send가 멈추므로, 손님이 본 옷만 "그중에"의 대상이 된다.
  const productIds = found.map(({ id }) => id);
  send({ type: "products", productIds });
  conversation.shownIds = productIds;
  const content = { found: found.map(brief), ...note };
  learn(turn, content);
  return { content };
}

/** 모델이 옮긴 사이즈, 손님의 말에 나온 사이즈, 화면에서 고른 사이즈 순서로 본다. */
function askedSize(raw: unknown, garment: Garment, { text, page }: Turn): string | undefined {
  if (typeof raw === "string" && raw.trim()) return raw;
  const said = text.split(/[^0-9A-Za-z()]+/).find((word) => findSize(garment, word.toUpperCase()) && word === word.toUpperCase());
  return said ?? (page.productId === garment.id ? page.size : undefined);
}

/** isNamed면 보고 있는 옷이라도 어떤 옷을 쟀는지 말한다. 손님이 다른 옷을 물었을 수도 있을 때 쓴다. */
export async function measureSize(raw: Record<string, unknown>, turn: Turn, isNamed = false): Promise<Result> {
  const { shopper, page, send } = turn;
  const garment = await chosen(raw.productId, turn);
  if (!garment) return unclear;
  const stop = (text: string, offers: ClerkOffer[] = []): Result => {
    send({ type: "say", text });
    if (offers.length > 0) send({ type: "offer", offers });
    return { content: text, ends: true };
  };
  if (shopper.kind === "unknown") return stop("지금은 손님 치수를 불러오지 못했어요. 잠시 뒤에 다시 물어봐 주세요.");
  if (shopper.kind === "guest") return stop("맞는 사이즈를 재려면 손님 치수가 필요해요. 로그인해 주시면 바로 재 드릴게요.", [{ kind: "open", label: "로그인", path: "/login" }]);
  if (!shopper.bodyProfile) return stop("맞는 사이즈를 재려면 손님 치수가 필요해요. 키와 몸무게만 적어도 돼요.", [{ kind: "open", label: "체형 입력", path: "/join" }]);

  const { text: measured, basis, size, hemCutCm, second } = sizeAnswer(shopper.bodyProfile, garment, askedSize(raw.size, garment, turn));
  const text = `${page.productId === garment.id && !isNamed ? "" : `${garment.name} 치수로 재 봤어요. `}${measured}${garment.soldOut ? " 지금은 품절이라 담을 수 없어요." : ""}`;
  if (size && page.productId === garment.id) send({ type: "point", target: { kind: "size", size } });
  send({ type: "say", text, ...(basis ? { basis } : {}) });
  learn(turn, text);
  if (size) send({ type: "offer", offers: cartOffers(garment, [{ size, hemCutCm }, ...(second ? [second] : [])], turn) });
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

function cartOffers(garment: Garment, picks: { size: string; hemCutCm: number }[], turn: Turn): ClerkOffer[] {
  const { page } = turn;
  const path = `/products/${encodeURIComponent(garment.id)}`;
  const colors = garment.soldOut ? [] : colorsToOffer(garment, turn).slice(0, picks.length > 1 ? COLOR_BUTTONS_FOR_TWO : COLOR_BUTTONS);
  // 품절이거나, 남은 색이 없거나, 색 이름을 모르면 담을 수 없다. 다른 옷을 찾거나 상품 화면에서 직접 고르게 한다.
  if (colors.length === 0) return page.productId === garment.id ? [{ kind: "say", label: "비슷한 옷 보여 줘" }] : [{ kind: "open", label: "상품 보기", path }];
  const productId = garment.id;
  // 밑단을 줄이면 교환과 반품이 안 되므로 줄이지 않고 담는다. 줄일지는 장바구니에서 손님이 고른다.
  return [
    ...picks.flatMap(({ size }) => colors.map((colorName): ClerkOffer => ({ kind: "addToCart", label: `${colorName} ${size} 담기`, item: { productId, size, colorName, hemCutCm: 0 } }))),
    ...picks.map(({ size, hemCutCm }): ClerkOffer => ({ kind: "wear", label: `${colors[0]} ${size} 입어 보기`, item: { productId, size, colorName: colors[0]!, hemCutCm } })),
  ];
}

async function readProduct(raw: Record<string, unknown>, turn: Turn): Promise<Result> {
  const garment = await chosen(raw.productId, turn);
  if (!garment) return unclear;
  const field = readable.find((one) => one === raw.field) ?? "other";
  const about = typeof raw.about === "string" && raw.about.trim() ? raw.about.trim().slice(0, 20) : factNames.other;
  const value = field === "sizeChart" ? sizeChart(garment) : garment.facts[field];
  if (!value) return notStated(garment, field, about, turn);

  if (field === "sizeChart" && turn.page.productId === garment.id) turn.send({ type: "point", target: { kind: "sizeTable" } });
  const label = field === "sizeChart" ? "사이즈표" : factNames[field];
  turn.basis = { label, value: value.length > 120 ? `${value.slice(0, 120)}…` : value };
  learn(turn, `${label}: ${value}`);
  return { content: { product: garment.name, field: label, value, rule: "여기 적힌 것만 말하고 짐작은 더하지 말 것" } };
}

/* 화면은 topic이 같은 질문을 한 묶음으로 센다. 화면(answer-question.ts)이 쓰는 이름에 맞춘다. */
const topicNames: Partial<Record<(typeof readable)[number], string>> = { material: "fabric", thickness: "thick", washing: "wash", sizeChart: "size" };
const otherTopics: [RegExp, string][] = [[/배송|도착/, "delivery"], [/교환|환불|반품/, "return"], [/비침|비치/, "sheer"], [/밑단|수선/, "hem"]];
const topicOf = (field: (typeof readable)[number], about: string) =>
  field === "other" ? otherTopics.find(([words]) => words.test(about))?.[1] ?? `other:${about}` : topicNames[field] ?? field;

/** 없는 정보는 AI가 짐작해서 답하지 않도록 여기서 답을 끝낸다. */
export function notStated(garment: Garment, field: (typeof readable)[number], about: string, turn: Turn): Result {
  const name = field === "sizeChart" ? "사이즈표" : field === "other" ? about : factNames[field];
  const text = `${turn.page.productId === garment.id ? "" : `${garment.name}의 `}${name}${hasFinal(name) ? "은" : "는"} 상품 정보에 적혀 있지 않아요. 판매자에게 물어볼까요?`;
  turn.send({ type: "say", text });
  turn.send({ type: "offer", offers: [{ kind: "askSeller", label: "판매자에게 묻기", productId: garment.id, topic: topicOf(field, about), title: `${name} 문의`, question: turn.text.slice(0, 200) }] });
  return { content: text, ends: true };
}

function sizeChart({ sizes }: Garment): string {
  return sizes.map((row) => {
    const stated = sizeParts.filter((part) => row[part] !== null).map((part) => `${partNames[part]} ${(part === "inseamCm" && row.inseamIsEstimate) || row.guessed?.includes(part) ? "약 " : ""}${row[part]}cm`);
    return stated.length > 0 ? `${row.size}: ${stated.join(", ")}` : "";
  }).filter(Boolean).join(" / ");
}

const hasFinal = (word: string) => { const at = word.charCodeAt(word.length - 1) - 0xac00; return at >= 0 && at < 11_172 && at % 28 > 0; };
