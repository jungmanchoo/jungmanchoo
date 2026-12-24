import type { Color, Conditions, ReadQuery, Target } from "../garment.js";
import { colorWords, kindWords, targetWords, typeWords } from "./words.js";

type Found = { start: number; end: number };
const escape = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** "3만원대"는 39,999원까지, "10만원대"는 199,999원까지다. */
export const bandOf = (amount: number) => (amount % 100_000 === 0 ? 99_999 : amount % 10_000 === 0 ? 9_999 : 999);

/** "3만원대", "5만 원 이하", "3만원 이상 5만원 이하"처럼 적은 금액을 읽는다. 나중에 한 말이 앞의 말보다 먼저다. */
function readPrice(text: string): { min?: number; max?: number; at: Found[] } {
  const all = [...text.matchAll(/(\d+(?:\.\d+)?)\s*(만|천)\s*(?:(\d)\s*천)?\s*원?\s*(대|이하|미만|안쪽|안으로|까지|밑|아래|이상|넘는|부터|정도|쯤|내외)?/g)];
  // "이거 5만원인데 3만원 이하로 없어요?"에서 조건은 3만원이다.
  const limits = all.filter((match) => match[4]);
  let min: number | undefined, max: number | undefined;
  const at: Found[] = [];
  for (const match of limits.length > 0 ? limits : all.slice(0, 1)) {
    const amount = Math.round(Number(match[1]) * (match[2] === "만" ? 10_000 : 1_000) + Number(match[3] ?? 0) * 1_000);
    at.push({ start: match.index, end: match.index + match[0].length });
    const how = match[4];
    if (how === "대") [min, max] = [amount, amount + bandOf(amount)];
    else if (how === "이상" || how === "넘는" || how === "부터") min = amount;
    else if (how === "정도" || how === "쯤" || how === "내외") [min, max] = [Math.round(amount * 0.8), Math.round(amount * 1.2)];
    else max = amount;
  }
  return { min, max, at };
}

/** 규칙으로 읽는 방법. 언어 모델로 바꿔도 돌려주는 모양은 같다. */
export function readQuery(text: string): ReadQuery {
  const conditions: Conditions = {};
  let rest = text;
  const cut = ({ start, end }: Found) => { rest = `${rest.slice(0, start)}${" ".repeat(end - start)}${rest.slice(end)}`; };

  const price = readPrice(rest);
  if (price.min !== undefined) conditions.minPrice = price.min;
  if (price.max !== undefined) conditions.maxPrice = price.max;
  price.at.forEach(cut);

  for (const [color, words] of Object.entries(colorWords) as [Color, string[]][]) {
    for (const word of words) {
      const match = rest.match(new RegExp(`${escape(word)}(?:색)?\\s*(말고|빼고|제외|아닌)?`));
      if (!match || match.index === undefined) continue;
      const key = match[1] ? "notColors" : "colors";
      conditions[key] = [...(conditions[key] ?? []), color];
      cut({ start: match.index, end: match.index + match[0].length });
      break;
    }
  }

  // "정장 재킷에 어울리는 바지"에서 찾는 것은 바지다. "~에 어울리는", "~에 입을" 앞의 옷은 조건에서 뺀다.
  const pairedUntil = rest.search(/(이랑|랑|에|와|과|하고)\s*(어울리|잘 맞는|받쳐|입을|매치|걸칠)/);
  const wanted = (at: number) => pairedUntil < 0 || at > pairedUntil;
  const typeHits = typeWords.flatMap(({ type, kind, words }) => words.map((word) => ({ type, kind, word, at: rest.lastIndexOf(word) })))
    .filter(({ at }) => at >= 0 && wanted(at)).sort((a, b) => b.word.length - a.word.length);
  if (typeHits.length > 0) {
    const taken: Found[] = [];
    for (const { type, word, at } of typeHits) {
      // "티셔츠"처럼 두 종류를 함께 가리키는 말은 같은 자리에서 둘 다 받는다.
      if (taken.some(({ start, end }) => at < end && at + word.length > start && !(start === at && end === at + word.length))) continue;
      taken.push({ start: at, end: at + word.length });
      conditions.types = [...new Set([...(conditions.types ?? []), type])];
    }
  } else {
    const kinds = kindWords.filter(({ words }) => words.some((word) => wanted(rest.lastIndexOf(word)) && rest.includes(word))).map(({ kind }) => kind);
    if (kinds.length > 0) conditions.kinds = kinds;
  }

  for (const [target, words] of Object.entries(targetWords) as [Target, string[]][]) {
    if (words.some((word) => new RegExp(`(^|\\s)${word}`).test(rest))) { conditions.target = target; break; }
  }
  return { conditions, rest: rest.replace(/\s+/g, " ").trim() };
}
