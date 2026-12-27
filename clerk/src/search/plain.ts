import type { Prepared } from "../fixed.js";
import type { Garment } from "../garment.js";
import { type Shopper, wearerOf } from "../shopper.js";
import { readQuery } from "./read-query.js";
import { kindWords, targetWords, typeWords } from "./words.js";

/*
 * 규칙만으로도 뜻이 분명한 말을 고른다. 대화의 첫 말이면 바로, 이어지는 말이면 AI가 멈추거나 늦을 때 규칙으로 답한다. 모르는 낱말이 하나라도 남으면 고르지 않는다.
 * "셔츠 환불하고 싶어요"에 셔츠를 보여 주느니 답하기 어렵다고 하는 편이 낫다. plain.spec.ts에 고르면 안 되는 말을 모아 두었다.
 */

/** 긴 말부터 잘라야 "청바지"에서 "바지"만 잘리지 않는다. */
const longestFirst = (words: string[]) => [...new Set(words)].sort((a, b) => b.length - a.length);
const garmentWords = longestFirst([...typeWords, ...kindWords].flatMap(({ words }) => words));
const wearerWords = longestFirst(Object.values(targetWords).flat());
const filler = /^(?:옷|좀|추천|추천해|추천해줘|추천해주세요|찾아줘|찾아주세요|보여|보여줘|보여주세요|줘|주세요|있어|있어요|있나요|골라|골라줘|골라주세요)$/;

function cut(text: string, words: string[]): { left: string; count: number } {
  let [left, count] = [text, 0];
  for (const word of words) {
    const parts = left.split(word);
    count += parts.length - 1;
    left = parts.join(" ");
  }
  return { left, count };
}

/** 옷 종류 하나에 색, 값, 입을 사람만 붙은 말. "니트 바지"나 "여자아이"처럼 겹치면 규칙이 잘못 읽을 수 있다. */
export function isPlainSearch(text: string): boolean {
  const { conditions, rest } = readQuery(text);
  const garments = cut(rest, garmentWords);
  const wearers = cut(garments.left, wearerWords);
  const colors = (conditions.colors?.length ?? 0) + (conditions.notColors?.length ?? 0);
  const isKnown = (word: string) => !word || filler.test(word) || (word === "색" && colors === 1);
  return garments.count === 1 && wearers.count <= 1 && colors <= 1 && wearers.left.split(/[\s?.!~,]+/).every(isKnown);
}

const plainFit = [
  /^(?:(?:이거|이건|이 옷) ?)?(?:저한테|나한테|저에게|나에게|제 몸에|내 몸에) ?(?:잘 ?)?(?:맞아요?|맞나요?|맞을까요?|클까요?|커요?|작을까요?|작아요?)$/,
  /^(?:저 ?)?(?:이거 ?)?(?:무슨|어떤) 사이즈(?:를|로)? ?(?:사야|입어야|골라야|사면|입으면) ?(?:돼요?|되나요?|될까요?|하나요?|할까요?|해요?)$/,
];
export function isPlainFit(text: string): boolean {
  const said = text.replace(/\s+/g, " ").replace(/[?.!~ ]+$/, "").trim();
  return plainFit.some((words) => words.test(said));
}

/** 상품 화면에서는 "바지"가 보고 있는 바지일 수도 있어서 옷을 찾는 말로 여기지 않는다. */
export function plainCall(text: string, productId: string | undefined, looking: Garment | undefined, shopper: Shopper): Prepared | null {
  if (looking && isPlainFit(text)) return { name: "measure_size", args: {}, byRules: true };
  if (productId || !isPlainSearch(text)) return null;
  const { conditions, rest } = readQuery(text);
  return { name: "find_clothes", args: { target: wearerOf(shopper), ...conditions, rest }, byRules: true };
}
