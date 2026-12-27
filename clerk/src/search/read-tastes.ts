import type { NewMemory } from "../contract.js";
import type { Color, Kind } from "../garment.js";
import { textOf } from "../memories.js";
import { types } from "./conditions.js";
import { bandOf } from "./read-query.js";
import { colorWords, kindWords, typeWords } from "./words.js";

/*
 * 손님의 말에서 늘 좋아하거나 피하는 옷 종류, 색, 가격을 읽는다. AI는 취향을 말했다고 알려 주기만 하고, 무엇을 기억할지는 여기서 정한다.
 * 말을 절로 나누고, 절의 낱말을 모두 알 때만 기억한다. 모르는 낱말을 넘기면 "통 넓은 바지는 안 입어요"가 바지 전부로 넓어진다.
 * 놓치면 손님이 다시 말하면 되지만, 잘못 기억하면 찾는 옷이 계속 뒤로 간다.
 */

/** 쇼핑몰 서버가 받는 문장의 길이 */
const MAX_TEXT = 100;

type Named = { kinds: Kind[]; types: string[]; colors: Color[] };
/** 옷에 이 종류가 따로 붙어 있지 않아, 기억하면 아우터나 패딩 전부로 넓어지는 말 */
const tooNarrow = ["재킷", "자켓", "잠바", "점퍼"];
const known = new Map<string, Named>();
function learn(words: string[], { kinds = [], types: typeList = [], colors = [] }: Partial<Named>) {
  for (const word of words.filter((one) => !tooNarrow.includes(one))) {
    const before = known.get(word) ?? { kinds: [], types: [], colors: [] };
    known.set(word, { kinds: [...before.kinds, ...kinds], types: [...before.types, ...typeList], colors: [...before.colors, ...colors] });
  }
}
for (const { type, words } of typeWords) if (types.includes(type)) learn(words, { types: [type] });
for (const { kind, words } of kindWords) learn(words, { kinds: [kind] });
for (const [color, words] of Object.entries(colorWords) as [Color, string[]][]) learn(words, { colors: [color] });
/** 긴 말부터 봐야 "청바지"에서 "바지"만 읽지 않는다. */
const knownWords = new RegExp([...known.keys()].sort((a, b) => b.length - a.length).join("|"), "g");
/** 옷, 색, 금액이 들어 있는 낱말 */
const isAbout = (token: string) => token.search(knownWords) >= 0 || /\d/.test(token);

const amountWords = /(?:(\d+(?:\.\d+)?)\s?(만|천)(?:\s?(\d)\s?천)?|(\d{1,3}(?:,\d{3})+|\d{4,}))\s?원?\s?(이상|넘|초과|부터|에서|이하|미만|아래|밑|안쪽|안으로|이내|까지|사이|대)?/g;

/* 절에 남아도 뜻이 달라지지 않는 말. particle은 옷, 색, 금액 바로 뒤에 붙은 말, 나머지는 따로 선 낱말이다. */
const endings = "은|는|이|가|을|를|도|만|랑|이랑|하고|와|과|이나|나|로|으로|로만|으로만";
const only = "밖에|말고는|말곤|외에는|외엔|빼고는";
const particle = new RegExp(`^(?:색|옷|계열|컬러|톤)*(?:${endings}|까지만|으면|어가면|${only}|아니면)?,?$`);
const filler = new RegExp(`^(?:(?:색|옷|계열|컬러|톤|종류)(?:${endings})?|${only}|저|저는|전|나|나는|난|제가|저도|원래|평소|평소에|평소에는|사실|그냥|보통|주로|요즘|요즘은|항상|늘|절대|절대로|특히|거의|잘|너무|정말|진짜|제일|가장|많이|자주|즐겨|일단|그리고|근데|아예|전혀|무조건|웬만하면|되도록|같은|거|건|게|걸|것|것은|것만|거만|네|음|아),?$`);
/** "안 입으세요"는 남의 이야기이고, "안 입어 봤어요"와 "안 입었는데"는 지금의 취향이 아니다. */
const verb = /^(?!.*(?:으세|으시|으셔|하세|하시|하셔|었|았|했|봤))(?:안|안?(?:입(?:어|는|고|지|기|습|음|으니)|사(?:요|는|고|지|기|서|니)|삽니다|신(?:어|는|고|지|기|습|으니)|찾(?:아|는|고|습)|봐|봅|좋아|싫|선호)\S{0,6}|(?:피하|피해|피합|부담|별로|않|편이|아니)\S{0,6}|아닌)$/;

const refuses = /안\s?(?:입|사|신|봐|찾)|싫|부담|않|피하|피해|피합/;
const dislikes = /안\s?(?:입|사|신)|(?:입|사|신)지\S?\s?않|싫|별로|피하|피해|피합|부담/;
const likes = /좋아|선호|즐겨|자주|주로|만\s?(?:입|사|신|봐|봅|찾)/;
/** "바지밖에 안 입어요"는 바지를 좋아한다는 말이다. */
const saysOnly = new RegExp(`${only}|아니면`);
const saysNotLiking = /안\s?(?:좋아|선호)|(?:좋아|선호)하[가-힣\s]{0,8}(?:않|아니)/;
/** "싫어하지 않아요"와 "안 입지는 않아요"는 좋아한다는 말도 아니다. */
const saysNotDisliking = /안\s?싫|(?:싫|안\s?(?:입|사|신))[가-힣\s]{0,8}(?:않|아니)/;
/** "저 치마 안 입어요"의 "저"는 손님이지만, "저 바지 별로예요"의 "저"는 보고 있는 옷이다. */
const pointsAt = /^저\s.*별로/;

/** 이 말로 절이 끝난다. "치마하고 바지는"의 "하고"에서는 끝나지 않는다. */
const endsClause = /(?:(?:입|사|신|말|않|싫|좋아하|싫어하|선호하|피하)고|는데|은데|지만|니까|으며|(?:입어|신어|좋아해|싫어|싫어해|않아)서|요),?$/;
/** 말을 절로 나눈다. 묻는 절은 물음표로 끝난다. */
export function clausesOf(text: string): string[] {
  return text.split(/(?<=[.!?])(?!\d)|\n/).flatMap((sentence) => {
    const clauses: string[][] = [[]];
    for (const token of sentence.split(/\s+/).map((one) => one.replace(/[.!~…ㄱ-ㅎㅏ-ㅣ]+$/, "")).filter(Boolean)) {
      clauses.at(-1)!.push(token);
      if (endsClause.test(token)) clauses.push([]);
    }
    return clauses.filter((clause) => clause.length > 0).map((clause) => clause.join(" "));
  });
}

/** "다리가 굵어서 치마는", "패딩은 부해 보여서 안"의 까닭은 취향이 아니라서 뺀다. "집에서는"은 까닭이 아니라 때와 곳이다. */
function withoutReason(clause: string): string {
  const tokens = clause.split(" ");
  const end = tokens.findIndex((token) => /(?:(?<!에)서|때문에)$/.test(token) && !isAbout(token) && !endsClause.test(token));
  if (end < 0) return clause;
  const after = tokens.slice(end + 1);
  // "바지가 편해서 치마는 안 입어요"에서 바지는 까닭에 든 말이다.
  if (after.some(isAbout)) return after.join(" ");
  let start = end;
  while (start > 0 && !isAbout(tokens[start - 1]!) && !/[은는도]$/.test(tokens[start - 1]!)) start--;
  return [...tokens.slice(0, start), ...after].join(" ");
}

/** 이 값 아래만 산다고 한 금액. 금액을 말했는데 그런 뜻이 아니거나 둘 이상이면 null, 금액이 없으면 undefined */
function limitIn(clause: string): number | null | undefined {
  const all = [...clause.matchAll(amountWords)].map(([, number, unit, thousands, plain, how]) => {
    const amount = plain ? Number(plain.replaceAll(",", "")) : Math.round(Number(number) * (unit === "만" ? 10_000 : 1_000) + Number(thousands ?? 0) * 1_000);
    return { amount: how === "대" ? amount + bandOf(amount) : amount, how };
  });
  if (all.length === 0) return undefined;
  // "10만 원 넘는 건 안 사요"는 10만 원 아래라는 말이고, "5만 원 아래는 안 사요"는 아니다.
  const isRefused = refuses.test(clause);
  const limits = all.filter(({ how }) => how !== undefined && how !== "에서" && /이상|넘|초과|부터/.test(how) === isRefused);
  const amount = limits.length === 1 ? limits[0]!.amount : 0;
  return Number.isSafeInteger(amount) && amount > 0 ? amount : null;
}

/** 좋아하면 true, 피하면 false, 모르면 null. isTricky는 낱말만 보면 거꾸로 읽기 쉬운 말 */
function verdictOf(clause: string): { likes: boolean | null; isTricky: boolean } {
  if (saysNotDisliking.test(clause) || pointsAt.test(clause)) return { likes: null, isTricky: true };
  if (saysNotLiking.test(clause)) return { likes: false, isTricky: true };
  const [hates, loves] = [dislikes.test(clause), likes.test(clause)];
  if (saysOnly.test(clause)) return { likes: hates ? true : null, isTricky: true };
  return { likes: hates === loves ? null : loves, isTricky: false };
}

const MARK = "\u0001";
/** 옷, 색, 금액을 뺀 나머지가 모두 아는 말인지 */
function isPlain(clause: string): boolean {
  const marked = clause.replace(amountWords, (match) => (match.endsWith(" ") ? `${MARK} ` : MARK)).replace(knownWords, MARK);
  return marked.split(/\s+/).filter(Boolean).every((token) => {
    const [before, ...after] = token.split(MARK);
    return after.length > 0 ? before === "" && after.every((one) => particle.test(one)) : filler.test(token) || verb.test(token);
  });
}

const given = (value: unknown, mine: readonly string[]) => Array.isArray(value) && mine.some((one) => value.includes(one));
const unique = <T>(values: T[]) => [...new Set(values)];

/** raw는 AI가 remember_taste에 적은 값. AI가 취향으로 알아들은 것만 기억하되, 내용은 손님의 말대로 적는다. */
export function readTastes(raw: Record<string, unknown>, text: string): NewMemory[] {
  const tastes = clausesOf(text).filter((clause) => !clause.endsWith("?")).map(withoutReason).flatMap((clause) => tastesIn(clause, raw));
  return tastes.filter((taste, at) => taste.text.length <= MAX_TEXT && tastes.findIndex((one) => one.text === taste.text) === at);
}

function tastesIn(clause: string, raw: Record<string, unknown>): NewMemory[] {
  const maxPrice = limitIn(clause);
  if (maxPrice === null || !isPlain(clause)) return [];
  const words = clause.replace(amountWords, " ");
  const found = [...words.matchAll(knownWords)].map((match) => ({ ...known.get(match[0])!, start: match.index, end: match.index + match[0].length }));
  const kinds = unique(found.flatMap((one) => one.kinds));
  const typeList = unique(found.flatMap((one) => one.types));
  const colors = unique(found.flatMap((one) => one.colors));
  const heardGarment = given(raw.kinds, [...kinds, ...typeWords.flatMap(({ type, kind }) => (typeList.includes(type) ? [kind] : []))]) || given(raw.types, typeList);
  const heardColor = given(raw.colors, colors);

  // "검은색 바지"는 검은 바지 이야기이고, "치마랑 빨간색"은 따로다. "슬랙스 바지"와 "치마랑 빨간 바지"는 나눌 수 없어 기억하지 않는다.
  const pairs = found.slice(1).map((next, at) => {
    const last = found[at]!;
    return { isMixed: last.colors.length > 0 !== next.colors.length > 0, isGarments: last.colors.length === 0 && next.colors.length === 0, isApart: /(?:이랑|랑|하고|와|과|이나|나|도|,)\s*$/.test(words.slice(last.end, next.start)) };
  });
  const mixed = pairs.filter(({ isMixed }) => isMixed);
  const isApart = mixed.length > 0 && mixed.every((one) => one.isApart);
  if (pairs.some((one) => one.isGarments && !one.isApart) || (!isApart && mixed.some((one) => one.isApart))) return [];

  const color = colors.length > 0 ? { colors } : {};
  const garments: NewMemory["conditions"][] = [...(kinds.length > 0 ? [{ kinds }] : []), ...(typeList.length > 0 ? [{ types: typeList }] : [])];
  const remember = (isLiked: boolean, all: NewMemory["conditions"][]) => all.map((conditions) => ({ text: textOf(isLiked, conditions), likes: isLiked, conditions }));
  if (maxPrice !== undefined) {
    if (raw.maxPrice === undefined || isApart || !(refuses.test(clause) || likes.test(clause))) return [];
    return remember(true, (garments.length > 0 ? garments : [{}]).map((one) => ({ ...one, ...color, maxPrice })));
  }
  const verdict = verdictOf(clause);
  // 거꾸로 읽기 쉬운 말은 AI도 같은 뜻으로 알아들었을 때만 기억한다.
  if (verdict.likes === null || (verdict.isTricky && raw.likes !== verdict.likes)) return [];
  if (mixed.length > 0 && !isApart) return heardGarment || heardColor ? remember(verdict.likes, garments.map((one) => ({ ...one, ...color }))) : [];
  return remember(verdict.likes, [...(heardGarment ? garments : []), ...(heardColor ? [color] : [])]);
}
