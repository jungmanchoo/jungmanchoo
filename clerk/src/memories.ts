import { Logger } from "@nestjs/common";
import { isRecord, type NewMemory } from "./contract.js";
import type { Env } from "./env.js";
import { object, topic } from "./fit/words.js";
import type { Color, Conditions, Garment } from "./garment.js";
import { colors, kindNames, kinds, types, won } from "./search/conditions.js";
import { colorWords, kindWords, typeWords } from "./search/words.js";

/*
 * 손님이 늘 좋아하거나 피하는 옷. 이번 대화에서 들은 것과, 손님이 "기억해 줘"를 눌러 쇼핑몰 서버에 저장한 것이 있다.
 * 손님의 말에서 취향을 읽는 일은 search/read-tastes.ts가 하고, 저장할 문장과 옷의 순서는 여기서 만든다.
 */

/** ready는 "기억해 줘"를 눌렀을 때 저장할 곳이 있는지. 로그인하지 않았어도 주소가 있으면 true */
export type SavedMemories = { ready: boolean; saved: NewMemory[] };
export const notReady: SavedMemories = { ready: false, saved: [] };

const WAIT_MS = 1_000;
const logger = new Logger("Memories");

/** 나중에 저장한 것부터 돌려준다. 쿠키는 쇼핑몰 서버에만 넘기고, 취향은 로그에 남기지 않는다. */
export async function findMemories(source: Env["shopper"], cookie: string | undefined, signal: AbortSignal): Promise<SavedMemories> {
  if ("example" in source) return notReady;
  try {
    const response = await fetch(`${source.shopApiUrl}/me/memories`, { headers: cookie ? { cookie } : {}, redirect: "error", signal: AbortSignal.any([signal, AbortSignal.timeout(WAIT_MS)]) });
    if (response.status === 401) return { ready: true, saved: [] };
    // 쇼핑몰 서버에 이 주소가 생기기 전(#306)에는 늘 404라서 오류로 남기지 않는다.
    if (response.status === 404) return notReady;
    if (response.ok) return { ready: true, saved: readSaved(await response.json()) };
    logger.error(`기억한 취향을 읽지 못함: GET /me/memories가 ${response.status}를 답함`);
  } catch (error) {
    signal.throwIfAborted();
    // JSON 오류의 글에는 받은 내용이 들어 있을 수 있어서 이름만 남긴다.
    logger.error(`기억한 취향을 읽지 못함: ${error instanceof Error ? error.name : "알 수 없는 오류"}`);
  }
  return notReady;
}

const isListOf = (value: unknown, allowed: readonly string[]) => value === undefined || (Array.isArray(value) && value.length > 0 && value.every((one) => allowed.includes(one)));

function readSaved(body: unknown): NewMemory[] {
  if (!isRecord(body) || !Array.isArray(body.items)) throw new TypeError("GET /me/memories의 모양이 약속과 다름");
  return body.items.filter((item: unknown): item is NewMemory => {
    if (!isRecord(item) || typeof item.text !== "string" || typeof item.likes !== "boolean" || !isRecord(item.conditions)) return false;
    const { kinds: kindList, types: typeList, colors: colorList, maxPrice } = item.conditions;
    // 모르는 낱말만 빼고 쓰면 "빨간 ○○"가 "빨간색 전부"로 넓어지므로, 하나라도 모르면 그 취향은 쓰지 않는다.
    return isListOf(kindList, kinds) && isListOf(typeList, types) && isListOf(colorList, colors)
      && (maxPrice === undefined || (Number.isSafeInteger(maxPrice) && (maxPrice as number) > 0))
      && [kindList, typeList, colorList, maxPrice].some((one) => one !== undefined);
  });
}

const subjectOf = ({ kinds: kindList, types: typeList, colors: colorList }: NewMemory["conditions"]) =>
  [colorList?.map((color) => colorWords[color][0]).join(", "), (typeList ?? kindList?.map((kind) => kindNames[kind]))?.join(", ")].filter(Boolean).join(" ");
const hasGarment = ({ kinds: kindList, types: typeList }: NewMemory["conditions"]) => kindList !== undefined || typeList !== undefined;

/** 저장하고 마이페이지에 보여 줄 문장. 손님의 말에는 몸이나 사정 이야기가 섞일 수 있어서 옮겨 적지 않는다. */
export function textOf(likes: boolean, conditions: NewMemory["conditions"]): string {
  const subject = subjectOf(conditions);
  if (conditions.maxPrice !== undefined) return `${subject && `${topic(subject)} `}${won(conditions.maxPrice)} 아래로 봐요`;
  return likes ? `${object(subject)} 좋아해요` : `${topic(subject)} ${hasGarment(conditions) ? "안 입어요" : "피해요"}`;
}

/** 순서를 바꾼 까닭 */
function reasonOf({ likes, conditions }: NewMemory): string {
  const subject = subjectOf(conditions);
  if (conditions.maxPrice !== undefined) return `${subject && `${topic(subject)} `}${won(conditions.maxPrice)} 아래로 보신다고 해서 더 비싼 옷은 뒤에 뒀어요.`;
  return likes ? `${object(subject)} 좋아하신다고 해서 앞에 뒀어요.` : `${topic(subject)} ${hasGarment(conditions) ? "안 입으신다고" : "피하신다고"} 해서 뒤에 뒀어요.`;
}

/**
 * 피한다고 한 것을 지금 콕 집어 찾거나 값을 따로 말했으면, 그 취향은 이번에는 쓰지 않는다. wanted는 찾는 옷을 말한 글, used는 찾을 때 쓰는 조건.
 * readQuery는 "치마나 코트"에서 치마를 버리므로 글에서 직접 찾는다.
 */
export function isAskedNow({ likes, conditions: { kinds: kindList, types: typeList, colors: colorList, maxPrice } }: NewMemory, wanted: string, used: Conditions): boolean {
  if (maxPrice !== undefined) return used.minPrice !== undefined || used.maxPrice !== undefined;
  if (likes) return false;
  const names = (words: string[]) => words.some((word) => wanted.includes(word));
  if (colorList) return colorList.some((color) => used.colors?.includes(color));
  return [...typeWords, ...kindWords].some(({ kind, words }) => kindList?.includes(kind) && names(words)) || typeWords.some(({ type, words }) => typeList?.includes(type) && names(words));
}

type Aspect = "price" | "garment" | "color";
const aspects: Aspect[] = ["price", "garment", "color"];
const aspectOf = ({ conditions }: NewMemory): Aspect => (conditions.maxPrice !== undefined ? "price" : hasGarment(conditions) ? "garment" : "color");
const isAvoiding = (memory: NewMemory) => !memory.likes || aspectOf(memory) === "price";

function covers(memory: NewMemory, { kind, type, colors: families }: Garment): boolean {
  const { kinds: kindList, types: typeList, colors: colorList } = memory.conditions;
  const isOurs = (color: Color) => colorList!.includes(color);
  // 빨간색과 검은색이 다 있는 옷은 빨간색을 피하는 손님도 살 수 있다.
  const hasColor = !colorList || (memory.likes ? families.some(isOurs) : families.length > 0 && families.every(isOurs));
  return hasColor && (!kindList || kindList.includes(kind)) && (!typeList || typeList.includes(type));
}

/**
 * 이 옷의 자리를 정하는 취향. 가격, 종류, 색마다 나중에 한 말을 따르고, 그 가운데 피하는 것이 있으면 그것이 먼저다.
 * 모두 한 줄로 세워 마지막 말만 보면, "치마는 안 입어요" 다음의 "검은색 좋아해요" 때문에 검은 치마가 앞에 온다.
 */
function decidingFor(garment: Garment, memories: NewMemory[]): NewMemory | undefined {
  const deciding = aspects.flatMap((aspect) => {
    const last = memories.find((memory) => aspectOf(memory) === aspect && covers(memory, garment));
    return last && (last.conditions.maxPrice === undefined || garment.price > last.conditions.maxPrice) ? [last] : [];
  });
  return deciding.find(isAvoiding) ?? deciding[0];
}

/**
 * 피하는 옷은 맨 뒤로, 좋아하는 옷은 앞으로 옮긴다. 맞는 옷이 좋아하는 옷보다 먼저다. 빼지는 않는다.
 * memories는 나중에 한 말부터, count는 보여 줄 벌 수. why는 취향 때문에 보여 줄 옷이 달라졌을 때만 까닭을 말한다.
 */
export function arrangeBy(memories: NewMemory[], count: number, fits: (garment: Garment) => boolean = () => true): { arrange: (found: Garment[]) => Garment[]; why: () => string } {
  let reasons = new Set<NewMemory>();
  const arrange = (found: Garment[]) => {
    const ranked = found.map((garment, before) => {
      const memory = decidingFor(garment, memories);
      return { garment, before, memory, rank: (memory && isAvoiding(memory) ? 4 : 0) + (fits(garment) ? 0 : 2) + (memory && !isAvoiding(memory) ? 0 : 1) };
    }).sort((a, b) => a.rank - b.rank || a.before - b.before);
    reasons = new Set(ranked.flatMap(({ memory, before }, after) =>
      (memory && (isAvoiding(memory) ? before < count && after > before : after < count && after < before) ? [memory] : [])));
    return ranked.map(({ garment }) => garment);
  };
  const why = () => (reasons.size === 0 ? "" : reasons.size === 1 ? ` ${reasonOf([...reasons][0]!)}` : " 말씀하신 취향에 맞춰 순서를 바꿨어요.");
  return { arrange, why };
}
