import type { ColorFamily, NewMemory } from "@/api/contract";
import type { GarmentKind, Product } from "@/features/catalog/catalog-types";
import { kindNames } from "@/features/catalog/listing";
import { won } from "@/features/catalog/sample-products";
import { bestFit } from "@/features/fit/fit-rules";
import type { Member } from "@/features/shell/shop-store";
import type { Wish } from "./clerk-types";

/* AI를 연결하기 전까지 쓰는 규칙이다. AI를 연결하면 readWish만 언어 모델로 바꾸고, 조건에 맞는 옷은 계속 여기서 거른다. */

const kinds: { words: RegExp; kind: GarmentKind; detail?: Wish["detail"] }[] = [
  { words: /청바지|데님/, kind: "pants", detail: { label: "청바지", value: "denim" } },
  { words: /슬랙스/, kind: "pants", detail: { label: "슬랙스", value: "crease" } },
  { words: /바지|팬츠/, kind: "pants" },
  { words: /치마|스커트/, kind: "skirt" },
  { words: /코트/, kind: "outer", detail: { label: "코트", value: "coat" } },
  { words: /겉옷|재킷|자켓|아우터/, kind: "outer" },
  { words: /니트|스웨터/, kind: "top", detail: { label: "니트", value: "knit" } },
  { words: /(^|[^티])셔츠/, kind: "top", detail: { label: "셔츠", value: "shirt" } },
  { words: /티셔츠|반팔/, kind: "top", detail: { label: "티셔츠", value: "plain" } },
  { words: /상의|윗옷/, kind: "top" },
];
const colors: { words: RegExp; label: string; names: string[]; family: ColorFamily }[] = [
  { words: /검정|검은|까만|블랙/, label: "검정", names: ["검정", "블랙"], family: "black" },
  { words: /흰|하얀|화이트|아이보리|크림/, label: "밝은 색", names: ["크림", "아이보리", "화이트"], family: "white" },
  { words: /베이지/, label: "베이지", names: ["베이지"], family: "beige" },
  { words: /남색|네이비/, label: "남색", names: ["남색", "네이비"], family: "navy" },
  { words: /회색|그레이|차콜/, label: "회색", names: ["회색", "차콜", "그레이"], family: "gray" },
  { words: /갈색|브라운|카멜/, label: "갈색", names: ["갈색", "브라운", "카멜"], family: "brown" },
  { words: /빨간|빨강|레드|와인|버건디/, label: "빨간색", names: ["빨강", "레드", "와인", "버건디"], family: "red" },
  { words: /분홍|핑크/, label: "분홍색", names: ["분홍", "핑크"], family: "pink" },
  { words: /카키|올리브/, label: "카키", names: ["카키", "올리브"], family: "khaki" },
  { words: /파란|파랑|하늘색|블루/, label: "파란색", names: ["파랑", "하늘", "블루"], family: "blue" },
  { words: /노란|노랑|옐로/, label: "노란색", names: ["노랑", "옐로"], family: "yellow" },
  { words: /초록|녹색|그린/, label: "초록색", names: ["초록", "그린"], family: "green" },
  { words: /보라|퍼플/, label: "보라색", names: ["보라", "퍼플"], family: "purple" },
];
const moods: { words: RegExp; style: "neat" | "easy" }[] = [
  { words: /소개팅|면접|출근|회사|결혼식|하객|상견례|단정|깔끔/, style: "neat" },
  { words: /편하|편한|여행|산책|집에서|동네/, style: "easy" },
];
const fitsMood: Record<"neat" | "easy", Product["detail"][]> = { neat: ["crease", "shirt", "coat", "jacket", "pleats"], easy: ["plain", "knit", "denim"] };

export const namesClothes = (text: string) => /옷(?!감)/.test(text) || kinds.some(({ words }) => words.test(text));

const isKind = (product: Product, { kind, detail }: Wish) => (!kind || product.kind === kind) && (!detail || product.detail === detail.value);

/** "치마는 안 입어요"처럼 취향을 알려 주는 말. 옷을 찾거나 묻는 말이면 null */
export function readTaste(text: string): NewMemory | null {
  // "이 바지 별로예요"는 취향이 아니라 보고 있는 옷 이야기다.
  if (/추천|찾아|골라|보여|있어|있나|말고|\?|(^|\s)(이|그) |이거|이건/.test(text)) return null;
  // "싫어하지 않아요"는 좋아한다는 말도 아니다.
  if (/싫어하(지|진|질|지는|지도) ?않|싫(지|진|지는) ?않|안 ?싫어/.test(text)) return null;
  // "작아서 못 입어요"나 "별로 안 비싸네요"는 취향이 아니라서, 싫다는 뜻이 분명한 말만 받는다. 잘못 들으면 원하는 옷이 뒤로 밀린다.
  const dislikes = /안 ?(입어(?!도| ?[봐봤보])|입는|입습|좋아)|(입|좋아하)(지|진|질|지는|지도) ?않|싫어(?!하는(?!데))|별로(예요|에요|이에요|야|다|네요|입니다)?[\s.!~ㅠㅜ]*$/.test(text);
  const likes = /(?<!안 ?)좋아하(?!(지|진|질|지는|지도) ?않)|(?<!안 ?)좋아(해|합)|자주 입어|즐겨 입어/.test(text);
  // 좋은 것과 싫은 것, 두 가지 종류를 한꺼번에 말하면 낱말 규칙으로는 짝을 못 맞춘다.
  if (dislikes === likes || new Set(kinds.filter(({ words }) => words.test(text)).map(({ kind }) => kind)).size > 1) return null;
  const kind = kinds.find(({ words }) => words.test(text));
  const color = colors.find(({ words }) => words.test(text));
  if (!kind && !color) return null;
  return { text: text.trim(), likes: !dislikes, conditions: { ...(kind && (kind.detail ? { types: [kind.detail.label] } : { kinds: [kind.kind] })), ...(color && { colors: [color.family] }) } };
}

/** 손님이 알려 준 취향에 맞으면 1, 피하는 옷이면 -1. 피하는 옷은 빼지 않고 뒤로 보낸다. 같은 것을 두 번 말했으면 나중에 한 말을 따른다. */
function tasteFor(product: Product, wish: Wish, memories: NewMemory[]): number {
  const about = memories.find(({ conditions: { kinds: kindList, types, colors: families } }) => {
    if (!kindList && !types && !families) return false;
    const shownColor = colorOf(product, wish)?.name ?? "";
    return (!kindList || kindList.includes(product.kind)) && (!types || kinds.some(({ detail }) => detail && types.includes(detail.label) && detail.value === product.detail))
      && (!families || colors.some(({ names, family }) => families.includes(family) && names.includes(shownColor)));
  });
  // 손님이 지금 콕 집어 찾는 종류와 색은 피한다고 했어도 보여 준다.
  if (!about || (!about.likes && ((wish.kind && !about.conditions.colors) || (wish.color && about.conditions.colors)))) return 0;
  return about.likes ? 1 : -1;
}

export function readWish(text: string, before: Wish, shown: Product[]): Wish {
  const next = { ...before };
  const kind = kinds.find(({ words }) => words.test(text));
  if (kind) { next.kind = kind.kind; next.detail = kind.detail; }
  const tenThousands = text.match(/(\d+(?:\.\d+)?)\s*만\s*(?:(\d)\s*천)?/);
  const plain = text.match(/(\d{1,3},?\d{3})\s*원/);
  if (tenThousands) next.maxPrice = Number(tenThousands[1]) * 10000 + Number(tenThousands[2] ?? 0) * 1000;
  else if (plain) next.maxPrice = Number(plain[1].replace(",", ""));
  else if (/(?<!비)싼 |더 ?싼|더 ?저렴|저렴한(?!가)/.test(text)) {
    // "더 싼 거"는 방금 본 옷과 견준 말이고, "저렴한 코트"는 견줄 옷이 없는 말이다. 다른 종류를 찾으면 앞의 옷값과 견주지 않는다.
    const seen = shown.filter((product) => isKind(product, next));
    const compares = /보다|더 ?(싼|저렴)|(싼|저렴한) ?(거|걸|것)/.test(text) && seen.length > 0;
    if (compares) next.maxPrice = Math.min(...seen.map(({ salePrice }) => salePrice)) - 1000;
    else {
      next.cheapFirst = true;
      if (next.kind !== before.kind || next.detail?.value !== before.detail?.value) next.maxPrice = undefined;
    }
  }
  const color = colors.find(({ words }) => words.test(text));
  if (color) next.color = color.label;
  const mood = moods.map(({ words, style }) => ({ found: text.match(words)?.[0], style })).find(({ found }) => found);
  if (mood?.found) next.mood = { label: mood.found, style: mood.style };
  return next;
}

const fillers = /^(색|색깔|옷|좀|때|거|걸|것|갈|입을|입고|입는|이하|아래|안쪽|까지|밑|미만|추천|추천해|추천해줘|추천해주세요|찾아|찾아줘|찾아주세요|보여|보여줘|보여주세요|골라|골라줘|골라주세요|줘|주세요|있어|있어요|있나요|으로|로|은|는|이|을|를|에)+$/;
/** readWish가 알아들은 낱말을 빼고 남는 말이 없는지. 남으면 놓친 조건이 있을 수 있다. */
export const readsWhole = (text: string) => [...kinds, ...colors, ...moods].reduce((left, { words }) => left.replace(words, " "), text)
  .replace(/\d[\d,.]*\s*(만\s*(\d\s*천)?)?\s*원?/, " ").split(/[\s?.!~,]+/).every((word) => !word || fillers.test(word));

export const wishLabels = (wish: Wish): { key: keyof Wish; label: string }[] => [
  ...(wish.mood ? [{ key: "mood" as const, label: wish.mood.label }] : []),
  ...(wish.kind ? [{ key: "kind" as const, label: wish.detail?.label ?? kindNames[wish.kind] }] : []),
  ...(wish.color ? [{ key: "color" as const, label: wish.color }] : []),
  ...(wish.cheapFirst ? [{ key: "cheapFirst" as const, label: "저렴한 순서" }] : []),
  ...(wish.maxPrice ? [{ key: "maxPrice" as const, label: `${won(wish.maxPrice)}까지` }] : []),
];
export const dropWish = (wish: Wish, key: keyof Wish): Wish => ({ ...wish, [key]: undefined, ...(key === "kind" ? { detail: undefined } : {}) });

export const colorOf = (product: Product, wish: Wish) => {
  const names = colors.find(({ label }) => label === wish.color)?.names;
  return names ? product.colors.find(({ name }) => names.includes(name)) : product.colors[0];
};

/** memories는 손님이 알려 준 취향이고, 나중에 한 말이 앞에 온다. */
export function findClothes(products: Product[], wish: Wish, member: Member | null, memories: NewMemory[] = []): Product[] {
  const taste = (product: Product) => tasteFor(product, wish, memories);
  const moodScore = (product: Product) => Number(!!wish.mood && fitsMood[wish.mood.style].includes(product.detail));
  return products
    .filter((product) => isKind(product, wish)
      && (!wish.maxPrice || product.salePrice <= wish.maxPrice) && colorOf(product, wish) && (!member || bestFit(member.body, product, member.preference).wearable))
    .sort((a, b) => Math.min(taste(b), 0) - Math.min(taste(a), 0) || moodScore(b) - moodScore(a) || (wish.cheapFirst ? a.salePrice - b.salePrice : 0) || taste(b) - taste(a) || b.soldCount - a.soldCount)
    .slice(0, 3);
}
