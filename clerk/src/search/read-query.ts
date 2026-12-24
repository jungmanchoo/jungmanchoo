import type { Color, Conditions, ReadQuery, Target } from "../garment.js";
import { colorWords, kindWords, targetWords, typeWords } from "./words.js";

type Found = { start: number; end: number };
const escape = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** "3만원대", "5만 원 이하", "10만원 넘는"처럼 적은 금액을 읽는다. */
function readPrice(text: string): { min?: number; max?: number; at?: Found } {
  const match = text.match(/(\d+(?:\.\d+)?)\s*(만|천)\s*(?:(\d)\s*천)?\s*원?\s*(대|이하|미만|안쪽|안으로|까지|밑|아래|이상|넘는|부터|정도|쯤|내외)?/);
  if (!match || match.index === undefined) return {};
  const amount = Number(match[1]) * (match[2] === "만" ? 10_000 : 1_000) + Number(match[3] ?? 0) * 1_000;
  const at = { start: match.index, end: match.index + match[0].length };
  const how = match[4];
  if (how === "대") return { min: amount, max: amount + (amount >= 100_000 ? 99_999 : 9_999), at };
  if (how === "이상" || how === "넘는" || how === "부터") return { min: amount, at };
  if (how === "정도" || how === "쯤" || how === "내외") return { min: Math.round(amount * 0.8), max: Math.round(amount * 1.2), at };
  return { max: amount, at };
}

/** 규칙으로 읽는 방법. 언어 모델로 바꿔도 돌려주는 모양은 같다. */
export function readQuery(text: string): ReadQuery {
  const conditions: Conditions = {};
  let rest = text;
  const cut = ({ start, end }: Found) => { rest = `${rest.slice(0, start)}${" ".repeat(end - start)}${rest.slice(end)}`; };

  const price = readPrice(rest);
  if (price.at) { conditions.minPrice = price.min; conditions.maxPrice = price.max; cut(price.at); }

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
