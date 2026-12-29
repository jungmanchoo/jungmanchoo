import type { Prepared } from "./fixed.js";
import { quoted } from "./fit/words.js";
import type { Garment } from "./garment.js";
import { kindsOf, won } from "./search/conditions.js";
import { asksMany } from "./search/own-words.js";
import { readQuery } from "./search/read-query.js";
import { brief, learn, type Result, type Turn } from "./tools.js";

/*
 * 앞에서 보여 준 목록이나 그 가운데 한 벌을 다시 묻는 말. "아까 셔츠 두 번째 거 브랜드 뭐였어요?", "처음 목록에서 제일 비싼 거 얼마예요?"
 * 몇 번째 목록의 몇 번째 옷인지는 세면 되는 일이라 AI에게 맡기지 않는다. AI는 다른 옷을 고르거나 목록을 통째로 다시 보여 준다.
 * 무엇을 가리키는지 하나로 정해지지 않으면 null을 돌려주고 AI가 답한다.
 */

const numbers = ["첫", "두", "세", "네", "다섯", "여섯"];
/** "두 번째"와 "2번 상품"을 모두 읽는다. */
const nth = `(?:(${numbers.join("|")}) ?번 ?째|(?<![0-9])([1-6]) ?번(?: ?째)?(?! ?더))`;
const placeOf = ([, word, digit]: RegExpExecArray) => (word ? numbers.indexOf(word) : Number(digit) - 1);
const pointsBack = new RegExp(`아까|처음|앞에서|중간에|${nth}|마지막`);
const asksPrice = /얼마|가격|(?<![가-힣])값/;
const asksBrand = /브랜드|상표|메이커/;
const asksAgain = /다시|한 ?번 ?더|돌아가|보여 ?[줘주]|볼 ?(?:수|래)|보고 ?싶|자세히/;
/** 새로 찾거나, 값과 브랜드가 아닌 것을 묻는 말 */
const asksElse = /말고|빼고|비슷|같은|어울|말한|말했|말씀|찾[던았]|예산|가격대|조건|다른|보다|소재|재질|사이즈|치수|맞[는을아]|후기|리뷰|배송|재고|품절|세탁|비교|담[아을]|장바구니|주문|색|추천|입[을고기]|때|번 ?째로 ?(?:싼|비싼|저렴)/;
const listNth = new RegExp(`${nth}(?:에|로)? ?(?:보여|목록|봤|본)`);
/** "두 번째에 본 면바지들"은 두 번째 목록이고, "두 번째로 보여 준 면바지"는 그 목록의 두 번째 옷이다. */
const listNthOfKind = new RegExp(`${nth}에 ?(?:보여|봤|본)`);
const itemNth = new RegExp(nth);
const items: [RegExp, string, (list: Garment[]) => Garment | undefined][] = [
  [/(?:제일|가장|젤) ?(?:싼|쌌|저렴)|최저가/, "제일 싼", (list) => list.toSorted((a, b) => a.price - b.price)[0]],
  [/(?:제일|가장|젤) ?(?:비[싼쌌]|[세센쎈쎘]|높)|최고가/, "제일 비싼", (list) => list.toSorted((a, b) => b.price - a.price)[0]],
  [/마지막(?:에 ?(?:있|나온)| ?(?:거|것|꺼|걸|옷))|맨 ?끝/, "마지막", (list) => list.at(-1)],
];

/** lists는 보여 준 순서대로 놓인 목록들 */
export function recallIn(said: string, lists: Garment[][]): { list: Garment[]; item?: Garment; place?: string } | null {
  let text = said.replace(/\s+/g, " ").trim();
  const asksFact = asksPrice.test(text) || asksBrand.test(text);
  if (!pointsBack.test(text) || asksElse.test(text) || !(asksFact || asksAgain.test(text)) || asksMany(text)) return null;
  const { types, kinds = kindsOf(types), ...others } = readQuery(text).conditions;
  if (Object.values(others).some((one) => one !== undefined)) return null;

  const isNamed = (one: Garment) => (types ? types.includes(one.type) : kinds!.includes(one.kind));
  const isFirst = /처음/.test(text);
  let list: Garment[] | undefined;
  if (types || kinds) {
    // 찾는 옷이 모자라 다른 옷을 섞어 보여 준 목록은 그 옷의 목록이 아니다.
    const named = lists.filter((one) => one.filter(isNamed).length * 2 > one.length);
    const at = listNthOfKind.exec(text);
    if (at) text = text.replace(at[0], " ");
    const told = at && lists[placeOf(at)];
    list = told && named.includes(told) ? told : isFirst ? named[0] : named.at(-1);
  } else {
    const at = listNth.exec(text);
    if (at) text = text.replace(at[0], " ");
    list = at ? lists[placeOf(at)] : isFirst ? lists[0] : undefined;
  }
  if (!list?.length) return null;

  for (const [words, place, pick] of items) if (words.test(text)) return { list, item: pick(place.startsWith("제일") && (types || kinds) ? list.filter(isNamed) : list), place };
  const at = itemNth.exec(text);
  if (at) {
    const item = list[placeOf(at)];
    return item ? { list, item, place: `${numbers[placeOf(at)]} 번째` } : null;
  }
  // "처음 보여 준 니트 브랜드"는 어느 니트인지 알 수 없다.
  return asksFact ? null : { list };
}

export async function recallCall({ text, conversation: { shownLists = [] }, store }: Turn): Promise<Prepared | null> {
  if (shownLists.length === 0 || !pointsBack.test(text) || asksElse.test(text)) return null;
  const byId = new Map((await store.byIds([...new Set(shownLists.flat())])).map((one) => [one.id, one]));
  const found = recallIn(text, shownLists.map((ids) => ids.flatMap((id) => byId.get(id) ?? [])));
  return found && { name: "recall_shown", args: { productIds: (found.item ? [found.item] : found.list).map(({ id }) => id), place: found.place }, byRules: true };
}

export async function recallShown({ productIds, place }: Record<string, unknown>, turn: Turn): Promise<Result> {
  const found = await turn.store.byIds(productIds as string[]);
  const [first] = found;
  if (!first) return { content: "앞에서 보여 준 옷을 지금은 찾을 수 없음", unfinished: true };
  const text = !place ? `앞에서 보여 드린 옷 ${found.length}벌이에요.` : [
    `앞에서 보여 드린 옷 가운데 ${place} 옷은 ${first.name} 제품이에요.`,
    (asksPrice.test(turn.text) || String(place).startsWith("제일")) && `가격은 ${won(first.price)}이에요.`,
    asksBrand.test(turn.text) && (first.brand ? `브랜드는 ${quoted(first.brand)} 적혀 있어요.` : "브랜드는 적혀 있지 않아요."),
  ].filter(Boolean).join(" ");
  turn.send({ type: "say", text });
  turn.send({ type: "products", productIds: found.map(({ id }) => id) });
  const content = { found: found.map(brief) };
  learn(turn, content);
  return { content, ends: true };
}
