import type { Conditions, Kind } from "../garment.js";
import { kindsOf } from "./conditions.js";
import { readQuery } from "./read-query.js";
import { clausesOf } from "./read-tastes.js";
import { kindWords, typeWords } from "./words.js";

/*
 * 한 번에 두 가지 옷을 부탁했을 때, 손님의 말에서 한 옷의 이야기만 골라낸다.
 * "10만원 이하 상의랑 5만원 이하 바지"의 5만원을 상의에도 걸면 손님이 말하지 않은 조건이 된다.
 */

/** 검색 하나가 찾는 옷의 종류 */
export type Wanted = { kinds: Kind[]; types: string[] };
export const wantedOf = ({ kinds, types }: Conditions): Wanted => ({ kinds: kinds ?? kindsOf(types) ?? [], types: types ?? [] });

/** 둘 다 자세한 종류를 말했으면 그것으로 견준다. "패딩이랑 무스탕"은 넓게 보면 같은 아우터다. */
const overlaps = (a: Wanted, b: Wanted) =>
  a.types.length > 0 && b.types.length > 0 ? a.types.some((type) => b.types.includes(type)) : a.kinds.some((kind) => b.kinds.includes(kind));

/** 찾는 옷의 종류가 하나뿐일 때 그 종류. "패딩바지"와 "니트 원피스"처럼 붙여 말하면 뒤의 것이 찾는 옷이다. */
export function onlyKind(text: string): Kind[] | undefined {
  const words = [...typeWords, ...kindWords].flatMap(({ kind, words }) => words.map((word) => ({ kind, at: text.indexOf(word), end: text.indexOf(word) + word.length }))).filter(({ at }) => at >= 0);
  const heads = words.filter(({ end }) => !words.some((next) => next.end > end && next.at <= end + 1));
  const kinds = [...new Set(heads.map(({ kind }) => kind))];
  return kinds.length === 1 ? kinds : undefined;
}
/** 비슷한 색도 함께 찾아 달라는 말 */
const nearColor = /비슷|어두운|밝은|이나|또는|같은|톤|무채색/;
/** "하늘색"이라고 했는데 AI가 남색까지 넣었으면 손님이 말한 색만 남긴다. */
export function keepColors(conditions: Conditions, { colors }: Conditions, words: string) {
  if (colors && conditions.colors && colors.every((color) => conditions.colors!.includes(color)) && !nearColor.test(words)) conditions.colors = colors;
}
const namedIn = (words: string) => wantedOf(readQuery(words).conditions);
/** 옷 하나의 이야기가 끝나고 다음 옷으로 넘어가는 말. "니트랑", "이하로,", "보여 주고" */
const joins = /(?:이랑|랑|와|과|고|,)$/;
/** 앞에서 말한 옷 모두의 이야기 */
const aboutAll = /둘\s?다|셋\s?다|모두|전부/;

/** 절을 옷마다 다시 나눈다. 아직 옷이 나오지 않은 말은 뒤에 붙인다. "검정이랑 회색 니트"는 니트 하나의 이야기다. */
function partsOf(text: string): string[] {
  return clausesOf(text).flatMap((clause) => {
    const parts: string[] = [];
    let open = "";
    for (const word of clause.split(" ")) {
      open = open ? `${open} ${word}` : word;
      if (joins.test(word) && namedIn(open).kinds.length > 0) { parts.push(open); open = ""; }
    }
    return open ? [...parts, open] : parts;
  });
}

/**
 * mine을 찾는 이야기만 돌려준다. 다른 검색의 옷과 섞여 가를 수 없으면 빈 글이고, 그때는 AI가 읽은 조건을 그대로 믿는다.
 * AI가 종류를 빠뜨렸으면 다른 검색이 찾지 않는 옷의 이야기를 고른다.
 */
export function ownWords(text: string, mine: Wanted, all: Wanted[]): string {
  const others = all.filter((one) => !overlaps(one, mine));
  const isMine = (named: Wanted) => mine.kinds.length === 0 || overlaps(named, mine);
  return partsOf(text).filter((part) => {
    const named = namedIn(part);
    return named.kinds.length === 0 ? aboutAll.test(part) : isMine(named) && !others.some((one) => overlaps(one, named));
  }).join(" ");
}

/** 찾아 달라고 한 옷이 아닌 말. "니트 보여 줘요. 바지는 많아요" */
const notWanted = /말고|빼고|싫|별로|제외|아니|많|있(?:어서|으니|는데)/;
const asksToFind = /보여|찾|추천|골라|부탁|볼래|보고 ?싶|주세요|줘|줄래/;
const isMatching = /어울리|받쳐|같이|함께|매치|맞춰/;
/**
 * AI가 빠뜨린 옷 찾기. AI가 찾은 옷보다 뒤에서 말한 다른 옷만 본다. 앞의 것은 "셔츠랑 입을 바지"처럼 이미 가진 옷일 수 있다.
 * 잘못 고르면 AI를 한 번 더 부르게 되므로, 찾아 달라는 말이 함께 있을 때만 고른다.
 */
export function missedIn(text: string, searches: Wanted[]): { wanted: Wanted; part: string; isMatch: boolean } | null {
  const parts = partsOf(text).map((part) => ({ part, wanted: namedIn(part) }));
  const isSearched = (wanted: Wanted) => searches.some((one) => overlaps(one, wanted));
  const from = parts.findIndex(({ wanted }) => isSearched(wanted));
  const missed = from < 0 ? undefined : parts.slice(from + 1).find(({ part, wanted }) => wanted.kinds.length > 0 && !isSearched(wanted) && !notWanted.test(part) && asksToFind.test(part));
  return missed ? { wanted: missed.wanted, part: missed.part, isMatch: isMatching.test(missed.part) } : null;
}

/** 찾은 옷의 사이즈도 알려 달라는 말. "사이즈 맞는 바지"는 옷을 고르는 조건이라 뺀다. */
export const asksSize = (text: string) => !/사이즈[^.!?]{0,12}(?:(?<!까)지 ?(?:말|마|않(?!을래|으실))|안 ?(?:봐|재|알려))/.test(text) && /사이즈(?:도|까지|는|를|랑)?\s?(?:좀\s?)?(?:봐|재|알려|추천|골라|말해|확인)/.test(text);

/** 옷을 찾아 달라고 한 뒤에 다른 말이 이어진다. "찾아 주고 세탁법도", "골라 주세요. 그리고". "니트 찾고 있어요"는 아니다. */
const asksThenMore = /(?:찾|보여|골라|추천)[^.!?]{0,6}(?:고|[.!?,])\s+(?!있|싶)\S|(?:주세요|줘요?|줄래요?)[\s.,!?]+\S/;
/** 이번에 찾을 옷을 다른 부탁에서 가리킬 수 있는 말. */
export const asksMany = (text: string) => asksThenMore.test(text) || partsOf(text).filter((part) => namedIn(part).kinds.length > 0).length > 1 || (namedIn(text).kinds.length > 0 && asksSize(text));
