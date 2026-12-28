import type { NewMemory } from "../contract.js";
import type { Color, Conditions, Kind } from "../garment.js";
import { textOf } from "../memories.js";
import { types } from "./conditions.js";
import { colorWords, kindWords, typeWords } from "./words.js";

/*
 * 손님의 말에서 늘 좋아하거나 피하는 옷 종류, 색, 가격을 읽는다. AI는 취향을 말했다고 알려 주기만 하고, 무엇을 기억할지는 여기서 정한다.
 * 문장을 절로 나누고, 모든 절이 취향이거나 옷을 찾아 달라는 말일 때만 기억한다. 모르는 절이나 낱말이 하나라도 있으면 그 문장은 버린다.
 * 넘겨 버리면 "겨울에는 치마 안 입어요"가 늘 안 입는 것이 되고, "치마 좋아하지만 잘 안 입어요"가 좋아하는 것이 된다.
 * 놓치면 손님이 다시 말하면 되지만, 잘못 기억하면 찾는 옷이 계속 뒤로 간다.
 */

/** 쇼핑몰 서버가 받는 문장의 길이 */
const MAX_TEXT = 100;

// ---------- 아는 말 ----------

type Named = { kinds: Kind[]; types: string[]; colors: Color[] };
/** 옷을 찾을 때는 넓게 받지만, 취향으로 기억하면 손님이 말하지 않은 옷까지 넓어지는 말. "와인색은 싫어요"로 빨간 옷을 모두 뒤로 보내지 않는다. */
const inexact = new Set([
  "재킷", "자켓", "잠바", "점퍼", "하의", "와이셔츠", "남방",
  "하늘색", "중청", "연청", "진청", "와인색", "와인", "버건디", "머스타드", "라벤더", "차콜", "먹색", "아이보리", "크림색", "크림", "카멜", "밤색", "모래색", "올리브", "국방색", "연두",
]);
const known = new Map<string, Named>();
function learn(words: string[], { kinds = [], types: typeList = [], colors = [] }: Partial<Named>) {
  for (const word of words.filter((one) => !inexact.has(one))) {
    const before = known.get(word) ?? { kinds: [], types: [], colors: [] };
    known.set(word, { kinds: [...before.kinds, ...kinds], types: [...before.types, ...typeList], colors: [...before.colors, ...colors] });
  }
}
for (const { type, words } of typeWords) if (types.includes(type)) learn(words, { types: [type] });
for (const { kind, words } of kindWords) learn(words, { kinds: [kind] });
for (const [color, words] of Object.entries(colorWords) as [Color, string[]][]) learn(words, { colors: [color] });
/** 긴 말부터 봐야 "청바지"에서 "바지"만 읽지 않는다. */
const knownWords = new RegExp([...known.keys()].sort((a, b) => b.length - a.length).join("|"), "g");
const kindsOfTypes = (typeList: readonly string[]) => typeWords.flatMap(({ type, kind }) => (typeList.includes(type) ? [kind] : []));

/** "3만 원대"처럼 아래쪽도 정한 말은 여기 없으므로 모르는 말이 된다. */
const amountWords = /(?:(\d+(?:\.\d+)?)\s?(만|천)(?:\s?(\d)\s?천)?|(\d{1,3}(?:,\d{3})+|\d{4,}))\s?원?\s?(이상|넘|초과|부터|에서|이하|미만|아래|밑|안쪽|안으로|이내|까지|사이)?/g;

/** 옷, 색, 금액 바로 뒤에 붙는 말 */
const endings = "은|는|이|가|을|를|도|만|랑|이랑|하고|와|과|이나|나|로|으로|로만|으로만";
const only = "밖에|말고는|말곤|외에는|외엔|빼고는|아니면";
const particle = new RegExp(`^(?:색|옷|계열|컬러|톤)*(?:${endings}|으면|어가면|${only})?,?$`);
/** 있어도 뜻이 달라지지 않는 말 */
const filler = new RegExp(`^(?:(?:색|옷|계열|컬러|톤|종류)(?:${endings})?|${only}|저|저는|전|나|나는|난|제가|저도|원래|평소|평소에|평소에는|사실|그냥|보통|주로|요즘|요즘은|이제|항상|늘|절대|절대로|특히|거의|잘|너무|정말|진짜|제일|가장|많이|자주|즐겨|일단|그리고|근데|아예|전혀|무조건|웬만하면|되도록|같은|거|건|게|걸|것|것은|것만|거만),?$`);
/** 좋고 싫음을 말하는 꼴. 여기 없는 꼴은 모르는 말이다. "안 입으세요"는 남의 이야기, "안 입어 봤어요"는 지난 일, "별로일까요"는 묻는 말이다. */
const wear = "(?:입|신)(?:어|어요|어서|는|는데|는데요|는다|고|고요|지|지는|지도|진|지만|으니까|으니까요|거든요|습니다|음)";
const buy = "사(?:요|는|는데|고|지|지는|지만|니까|거든요)|삽니다|봐|봐요|봅니다";
const like = "좋아(?:요|하는|하는데|하는데요|하고|하고요|하지|하지는|하지도|하진|하지만|하니까|하거든요|해|해요|해서|합니다|함)?|좋(?:고|은데|지만|습니다)|선호(?:하는|하는데|하고|하지|하지만|해요|합니다)";
const hate = "싫(?:어|어요|어서|고|은데|지만|습니다|음|어하는|어하는데|어하고|어하지만|어하니까|어해|어해요|어해서|어합니다)|피(?:하는|하는데|하고|하지만|하니까|해요|해서|합니다)|부담(?:돼요|돼서|됩니다|스러워|스러워요|스러워서|스럽고|스러운데|스럽습니다)|별로(?:예요|에요|고|인데|입니다|지만|다|라서)?";
const not = "않(?:아요|아|고|는|는데|아서|지만|습니다|으니까|음)|편(?:이|은|이에요|이고|이라|인데|입니다|이지만)|아니(?:에요|예요|고|라|지만)|아닙니다";
const verb = new RegExp(`^(?:안|안?(?:${wear}|${buy}|${like}|${hate})|${not}),?$`);

/** 취향을 말할 때 드는 까닭. 여기 없는 까닭은 모르는 말이다. 몸 이야기는 이렇게 빼고, 남기지 않는다. */
const body = "(?:다리|허벅지|종아리|발목|배|뱃살|엉덩이|허리|어깨|팔|키|몸|체형|골반)(?:이|가)?\\s?";
const reason = new RegExp(`(?<=^|\\s)(?:${body}(?:(?:좀|너무|많이)\\s)?(?:굵어|두꺼워|얇아|길어|짧아|넓어|좁아|커|작아|나와|말라|부각돼|드러나)서|${body}때문에|(?:(?:좀|너무)\\s)?(?:안\\s?어울려|불편해|편해|추워|더워|답답해|까슬거려|까끌거려|간지러워|따가워|비싸|무거워|튀어|칙칙해|뚱뚱해|부해|(?:부해|칙칙해|뚱뚱해|짧아|작아)\\s보여)서),?(?=\\s)`, "g");

/** 옷을 찾아 달라는 말 */
export const asks = /추천|보여|골라|찾아|볼래|있나|있을까|있어요?\?/;
const request = /^(?:다른|좀|한번|추천|추천해|보여|골라|찾아|줘|줘요|주세요|줄래요|볼래요|있어|있어요|있나요|있을까요|여기|있는|중에|중에서|어울리는|편한|예쁜|따뜻한|시원한|옷들?|것도|걸로)$/;

// ---------- 문장과 절 ----------

/** 이 말로 절이 끝난다. "치마하고 바지는"의 "하고"와 "바지만"의 "지만"에서는 끝나지 않는다. */
const endsClause = /(?:(?:입|신|사|말|않|싫|좋|좋아하|싫어하|선호하|피하|별로|편이|부담스럽)(?:고|지만)|는데|은데|인데|니까|(?:입어|신어|좋아해|싫어|싫어해|않아)서|요|줘),?$/;
/** 문장마다 절로 나눈다. 묻는 절은 물음표로 끝난다. */
function sentencesOf(text: string): string[][] {
  return text.replace(/[\s.!…~]*\?[\s?!.]*/g, "?\n").split(/(?<=[.!])(?!\d)|\n/).map((sentence) => {
    const clauses: string[][] = [[]];
    for (const token of sentence.split(/\s+/).map((one) => one.replace(/[.!~…^ㄱ-ㅎㅏ-ㅣ]+$/, "")).filter(Boolean)) {
      clauses.at(-1)!.push(token);
      if (endsClause.test(token)) clauses.push([]);
    }
    return clauses.filter((clause) => clause.length > 0).map((clause) => clause.join(" "));
  });
}
export const clausesOf = (text: string) => sentencesOf(text).flat();

/** 글에 나온 옷 종류와 색. 취향으로 기억하지 않는 말도 센다. */
const kindsIn = (text: string) => [...typeWords, ...kindWords].filter(({ words }) => words.some((word) => text.includes(word))).map(({ kind }) => kind);
const colorsIn = (text: string) => (Object.keys(colorWords) as Color[]).filter((color) => colorWords[color].some((word) => text.includes(word)));

// ---------- 취향 읽기 ----------

/** 좋아하면 true, 피하면 false. isTricky는 낱말만 보면 거꾸로 읽기 쉬운 말. 아는 꼴을 하나씩 지우고도 "안"이나 "아니"가 남으면 뜻을 모르는 것이다. */
function verdictOf(marked: string, isPrice: boolean): { likes: boolean; isTricky: boolean } | null {
  // "저 치마 안 입어요"의 "저"는 손님이지만, "저 바지 별로예요"의 "저"는 보고 있는 옷이다.
  if (/^저\s.*(?:별로|싫|부담)/.test(marked)) return null;
  // "치마만 입지는 않아요"는 치마도 입는다는 말이다.
  if (/만\s?(?:입|신|사)지/.test(marked)) return null;
  let rest = marked.replace(/별로\s+(?=안|좋아)/g, "");
  const take = (pattern: RegExp) => { const before = rest; rest = rest.replace(pattern, " "); return rest !== before; };
  const saysOnly = take(new RegExp(only, "g"));
  const saysNotLiking = take(/안\s?(?:좋|선호)\S*|(?:좋아|선호)하\S*(?:\s(?:편이|편은|건))?\s?(?:않|아니|아닙)\S*/g);
  // "이미 있어서 안 사요"가 있어서, "안 사요"는 가격에만 피한다는 말로 본다.
  const saysNotWearing = take(isPrice ? /안\s?(?:입|신|사|봐)\S*|(?:입|신|사)지\S?\s?않\S*/g : /안\s?(?:입|신)\S*|(?:입|신)지\S?\s?않\S*/g);
  const saysDislike = take(/(?:싫|피하|피해|피합|부담|별로)\S*/g);
  // "일단 바지만 봐요"는 이번에 볼 옷이고, "5만 원 아래로만 봐요"는 늘 보는 값이다.
  const loves = take(isPrice ? /(?:좋아|선호)\S*|즐겨|자주|주로|만\s?(?:입|신|사|봐|봅)\S*/g : /(?:좋아|선호)\S*|즐겨|자주|주로|만\s?(?:입|신|사)\S*/g);
  if (/안|않|아니|아닙/.test(rest)) return null;
  // "바지밖에 안 입어요"는 바지를 좋아한다는 말이다.
  if (saysOnly) return saysNotWearing && !saysNotLiking && !saysDislike && !loves ? { likes: true, isTricky: true } : null;
  const hates = saysNotLiking || saysNotWearing || saysDislike;
  return hates === loves ? null : { likes: loves, isTricky: saysNotLiking };
}

type Read = Named & { maxPrice?: number; likes: boolean; isTricky: boolean; /** "검은색 바지"처럼 색이 그 옷의 색이면 true, "치마랑 빨간색"처럼 따로면 false */ isOne: boolean };
const unique = <T>(values: T[]) => [...new Set(values)];

/** 절 하나가 취향이면 읽고, 모르는 말이 있거나 뜻이 분명하지 않으면 null */
function readClause(clause: string): Read | null {
  const amounts = [...clause.matchAll(amountWords)];
  const words = clause.replace(amountWords, (match) => (match.endsWith(" ") ? "₩ " : "₩"));
  const marked = words.replace(knownWords, "₩");
  const found = [...words.matchAll(knownWords)].map((match) => ({ ...known.get(match[0])!, start: match.index, end: match.index + match[0].length }));
  if (found.length === 0 && amounts.length === 0) return null;
  const isKnown = (token: string) => {
    const [before, ...after] = token.split("₩");
    return after.length > 0 ? before === "" && after.every((one) => particle.test(one)) : filler.test(token) || verb.test(token);
  };
  if (!marked.split(" ").every(isKnown)) return null;
  const verdict = verdictOf(marked, amounts.length > 0);
  if (!verdict) return null;

  // 옷과 색이 붙어 있으면 하나이고, "~랑"으로 이었으면 따로다. "슬랙스 바지"와 "검은색은 바지만"은 어느 쪽인지 몰라 읽지 않는다.
  let isOne: boolean | undefined;
  for (const [at, next] of found.slice(1).entries()) {
    const last = found[at]!;
    const between = words.slice(last.end, next.start);
    const isApart = /^(?:색|옷)*(?:이랑|랑|하고|와|과|이나|나|도|,)\s*$/.test(between);
    const isMixed = last.colors.length > 0 !== next.colors.length > 0;
    if (!isApart && !(isMixed && /^색?\s*$/.test(between))) return null;
    if (isMixed && isOne !== undefined && isOne !== !isApart) return null;
    if (isMixed) isOne = !isApart;
  }
  const read = { ...verdict, isOne: isOne ?? true, kinds: unique(found.flatMap((one) => one.kinds)), types: unique(found.flatMap((one) => one.types)), colors: unique(found.flatMap((one) => one.colors)) };
  if (amounts.length === 0) return read;

  // "10만 원 넘는 건 안 사요"는 10만 원 아래라는 말이고, "5만 원 아래는 안 사요"는 아니다. 금액이 둘이면 "3만 원에서 5만 원 사이"만 읽는다.
  const limits = amounts.filter((match) => match[5] !== "에서");
  const [, number, unit, thousands, plain, how] = limits[0] ?? [];
  if (limits.length !== 1 || !how || /이상|넘|초과|부터/.test(how) === verdict.likes || !read.isOne) return null;
  const maxPrice = plain ? Number(plain.replaceAll(",", "")) : Math.round(Number(number) * (unit === "만" ? 10_000 : 1_000) + Number(thousands ?? 0) * 1_000);
  return Number.isSafeInteger(maxPrice) && maxPrice > 0 ? { ...read, maxPrice, likes: true, isTricky: false } : null;
}

const isRequest = (clause: string) => asks.test(clause) && clause.replace(/\?$/, "").replace(knownWords, "₩").split(" ").every((token) => {
  const [before, ...after] = token.split("₩");
  return after.length > 0 ? before === "" && after.every((one) => particle.test(one)) : filler.test(token) || request.test(token);
});

/** 문장의 모든 절이 취향이거나 옷을 찾아 달라는 말이면 취향을, 아니면 null */
function readSentence(clauses: string[]): Read[] | null {
  const tastes: Read[] = [];
  for (const clause of clauses) {
    if (isRequest(clause)) continue;
    const read = clause.endsWith("?") ? null : readClause(clause.replace(reason, " ").replace(/\s+/g, " ").trim());
    if (!read) return null;
    tastes.push(read);
  }
  return tastes;
}

/** raw는 AI가 remember_taste에 적은 값. AI가 취향으로 알아들은 것만 기억하되, 내용은 손님의 말대로 적는다. */
export function readTastes(raw: Record<string, unknown>, text: string): NewMemory[] {
  const sentences = sentencesOf(text).map((clauses) => ({ clauses, tastes: readSentence(clauses) }));
  // "바지는 안 입어요. 청바지만 빼고요"처럼 같은 옷이나 색을 두고 모르는 말을 했으면, 그 말이 앞의 취향을 바꿨을 수 있다.
  const unread = sentences.flatMap(({ clauses, tastes }) => (tastes ? [] : [clauses.join(" ")])).join("\n");
  const [unreadKinds, unreadColors] = [kindsIn(unread), colorsIn(unread)];
  const isUnclear = ({ kinds, types: typeList, colors, maxPrice }: Read) =>
    [...kinds, ...kindsOfTypes(typeList)].some((kind) => unreadKinds.includes(kind)) || colors.some((color) => unreadColors.includes(color)) || (maxPrice !== undefined && /\d/.test(unread));
  const tastes = sentences.flatMap((sentence) => sentence.tastes ?? []).filter((taste) => !isUnclear(taste)).flatMap((taste) => toMemories(taste, raw));
  return tastes.filter((taste, at) => taste.text.length <= MAX_TEXT && tastes.findIndex((one) => one.text === taste.text) === at);
}

const has = (value: unknown, mine: readonly string[]) => Array.isArray(value) && mine.some((one) => value.includes(one));
function toMemories({ kinds, types: typeList, colors, maxPrice, likes, isTricky, isOne }: Read, raw: Record<string, unknown>): NewMemory[] {
  const heardGarment = has(raw.kinds, [...kinds, ...kindsOfTypes(typeList)]) || has(raw.types, typeList);
  const heardColor = has(raw.colors, colors);
  const garments: NewMemory["conditions"][] = [...(kinds.length > 0 ? [{ kinds }] : []), ...(typeList.length > 0 ? [{ types: typeList }] : [])];
  const color = colors.length > 0 ? { colors } : {};
  const remember = (all: NewMemory["conditions"][]) => all.map((conditions) => ({ text: textOf(likes, conditions), likes, conditions }));
  if (maxPrice !== undefined) return raw.maxPrice === undefined ? [] : remember((garments.length > 0 ? garments : [{}]).map((one) => ({ ...one, ...color, maxPrice })));
  // 거꾸로 읽기 쉬운 말은 AI도 같은 뜻으로 알아들었을 때만 기억한다.
  if (isTricky && raw.likes !== likes) return [];
  if (isOne && garments.length > 0) return heardGarment || heardColor ? remember(garments.map((one) => ({ ...one, ...color }))) : [];
  return remember([...(heardGarment ? garments : []), ...(heardColor ? [color] : [])]);
}

// ---------- 지금 찾는 옷 ----------

/** 피한다고 한 것을 지금 콕 집어 찾거나 값을 따로 말했으면, 그 취향은 이번에는 쓰지 않는다. wanted는 싫다거나 빼 달라는 말이 없는 절, used는 찾을 때 쓰는 조건. */
export function isAskedNow({ likes, conditions: { kinds = [], types: typeList = [], colors, maxPrice } }: NewMemory, wanted: string[], used: Conditions): boolean {
  if (maxPrice !== undefined) return used.minPrice !== undefined || used.maxPrice !== undefined;
  if (likes) return false;
  if (colors) return colors.some((color) => used.colors?.includes(color));
  const usedKinds = [...(used.kinds ?? []), ...kindsOfTypes(used.types ?? [])];
  const isUsed = kinds.some((kind) => usedKinds.includes(kind)) || typeList.some((type) => used.types?.includes(type));
  const names = (clause: string) => typeWords.some(({ type, words }) => typeList.includes(type) && words.some((word) => clause.includes(word))) || kindsIn(clause).some((kind) => kinds.includes(kind));
  // "치마는 추워요. 다른 거 보여 줘"의 치마는 찾는 옷이 아니다. 찾아 달라는 절에 있거나, AI도 그 옷을 찾을 때만 찾는 옷으로 본다.
  return wanted.some((clause) => names(clause) && (asks.test(clause) || isUsed));
}
