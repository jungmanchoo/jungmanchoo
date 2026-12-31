import type { Garment } from "../garment.js";
import type { Hit } from "./search.js";
import { garmentWords, longestFirst, sameWords } from "./words.js";

/*
 * 손님이 말한 것이 상품의 이름, 소재, 설명에 적혀 있으면 그런 옷만 남긴다.
 * "헨리넥"을 찾는데 헨리넥이 두 벌이면, 나머지 네 자리를 비슷하기만 한 옷으로 채우지 않는다.
 */

const named = new Set(sameWords.flat());
/** 옷 종류는 조건이 이미 걸러서, 남은 말에 있어도 무엇을 찾는지 가르지 못한다. "패딩바지"의 패딩처럼 표에 있는 말은 남긴다. */
const kindNouns = new RegExp(longestFirst([...garmentWords, "팬츠", "자켓", "재킷", "점퍼", "잠바", "겉옷", "옷", "pants", "jacket", "shirt", "coat"]).filter((word) => !named.has(word)).join("|"), "g");
/** 이것만으로는 무엇을 찾는지 알 수 없는 말 */
const vague = new Set(["달린", "들어간", "섞인", "있는", "없는", "되는", "느낌", "느낌의", "스타일", "디자인", "소재", "같은", "입을", "입는", "입기", "좋은", "편한", "예쁜", "추천", "종류", "fit", "style"]);
const plain = (text: string) => text.toLowerCase().replace(/[^0-9a-z가-힣 ]+/g, " ").replace(/\s+/g, " ").trim();

/** 같은 뜻의 다른 말까지. "골덴"이면 코듀로이와 corduroy도 */
const alike = (word: string) => [...new Set([word, ...sameWords.filter((group) => group.some((one) => plain(one).replaceAll(" ", "") === word)).flat().map(plain)])];

/** 쉼표마다 이름 하나로 본다. 낱말마다 같은 뜻의 말을 함께 둔다. */
function namesIn(rest: string): string[][][] {
  return rest.split(",").flatMap((part) => {
    const whole = plain(part).replaceAll(" ", "");
    // "반집업", "하이넥"처럼 표에 통째로 있는 이름은 자르지 않는다.
    if (alike(whole).length > 1) return [[alike(whole)]];
    const words = plain(plain(part).replace(kindNouns, " ")).split(" ").filter((word) => (word.length >= 2 || alike(word).length > 1) && !vague.has(word));
    return words.length > 0 ? [words.map(alike)] : [];
  });
}

/** "겨울"과 "어울림"의 "울"을 울 소재로 읽지 않게, 한 글자와 영어는 낱말의 첫머리에서만 찾는다. */
const isIn = (word: string, spaced: string, joined: string) =>
  /^[0-9a-z]/.test(word) ? new RegExp(`(?<![a-z])${word}`).test(spaced) : word.length === 1 ? new RegExp(`(?<![가-힣])${word}(?![가-힣])`).test(spaced) : joined.includes(word.replaceAll(" ", ""));

/**
 * rest는 AI가 고른 말이고 said는 손님이 한 말이다. garments 가운데 손님의 말이 적힌 옷과, 뜻이 그만큼 가까운 옷을 받은 순서대로 돌려준다. 말이 적힌 옷이 하나도 없으면 null이고, 그때는 가까운 옷을 모두 보여 준다.
 */
export function closeTo(rest: string, garments: Garment[], near: Hit[], said: string): string[] | null {
  // "뽀글이"에 AI가 덧붙인 fleece만 보고 자르면, 안감이 fleece인 패딩만 남고 뽀글이 재킷이 빠진다.
  const own = plain(said).replaceAll(" ", "");
  const names = namesIn(rest).filter((words) => words.every((same) => same.some((word) => own.includes(word.replaceAll(" ", "")))));
  if (names.length === 0) return null;
  const written = garments.filter(({ name, type, material, description }) => {
    const spaced = plain(`${name} ${type} ${material} ${description}`);
    const joined = spaced.replaceAll(" ", "");
    return names.some((words) => words.every((same) => same.some((word) => isIn(word, spaced, joined))));
  }).map(({ id }) => id);
  if (written.length === 0) return null;
  const scores = new Map(near.map(({ id, score }) => [id, score]));
  const line = Math.max(...written.map((id) => scores.get(id) ?? 0)) || Infinity;
  return garments.map(({ id }) => id).filter((id) => written.includes(id) || (scores.get(id) ?? 0) >= line);
}

/** 낱말로 찾을 때 같은 뜻의 말도 함께 찾는다. */
export const widen = (rest: string) => [rest, ...namesIn(rest).flatMap((words) => words.flatMap((same) => same.slice(1)))].join(" ");
