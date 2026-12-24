import type { Db } from "../db.js";
import type { Conditions } from "../garment.js";
import { tokens } from "./tokens.js";

export type Hit = { id: string; score: number };
export type Filter = Conditions & { among?: string[]; except?: string[] };

export const outOfSeason = { summer: ["패딩", "무스탕", "코트"], winter: ["반팔티", "반바지"] };

/** price 칸(integer)에 들어가는 가장 큰 수. "100억 이하"처럼 넘는 값이 오면 DB가 오류를 낸다. */
const MAX_PRICE = 2_147_483_647;

/** 조건을 SQL로 바꾼다. 값은 모두 $1, $2로 넘겨서 손님의 말이 SQL로 실행되지 않게 한다. */
function where(filter: Filter, values: unknown[]): string {
  const add = (value: unknown) => `$${values.push(value)}`;
  const { kinds, types, colors, notColors, minPrice, maxPrice, target, season, among, except } = filter;
  return [
    "not sold_out",
    ...(kinds ? [`kind = any(${add(kinds)})`] : []),
    ...(types ? [`type = any(${add(types)})`] : []),
    ...(colors ? [`colors && ${add(colors)}::text[]`] : []),
    ...(notColors ? [`not (colors && ${add(notColors)}::text[])`] : []),
    ...(minPrice !== undefined ? [`price >= ${add(Math.min(minPrice, MAX_PRICE))}`] : []),
    ...(maxPrice !== undefined ? [`price <= ${add(Math.min(maxPrice, MAX_PRICE))}`] : []),
    ...(target === "키즈" ? ["target = '키즈'"] : target ? [`target = any(${add([target, "유니섹스"])})`]
      // 아이 옷은 아이 옷을 찾을 때만 보여 준다. 정해 준 옷 가운데서 고를 때는 빼지 않는다.
      : among ? [] : ["target <> '키즈'"]),
    ...(season ? [`not (type = any(${add(outOfSeason[season])}))`] : []),
    ...(among ? [`id = any(${add(among)})`] : []),
    ...(except ? [`not (id = any(${add(except)}))`] : []),
  ].join(" and ");
}

/** 옷을 찾는 말에 흔히 붙지만 무엇을 찾는지는 알려 주지 않는 말. 그냥 두면 "면접 때"가 "운동할 때"와 겹친다. */
const fillers = /(^|\s)(때|할|갈|옷|거|것|걸로|좀|너무|그냥|입을|입고|입기|입는|좋은|가서|하는|다닐|추천|추천해줘|찾아줘|보여줘)(?=\s|$)/g;
const withoutFillers = (text: string) => text.replace(fillers, " ").replace(fillers, " ");

/** 낱말이 겹치는 순서 */
export async function byWords(db: Db, text: string, filter: Filter, limit: number): Promise<Hit[]> {
  const words = [...new Set(tokens(withoutFillers(text)))];
  if (words.length === 0) return [];
  const values: unknown[] = [words.map((word) => `'${word}'`).join(" | ")];
  const { rows } = await db.query(
    `select id, ts_rank(words, $1::tsquery, 1) as score from search_products
     where words @@ $1::tsquery and ${where(filter, values)} order by score desc, id limit ${limit}`, values);
  return rows;
}

/** 뜻이 가까운 순서. 뜻 숫자 없이 넣은 옷은 견줄 수 없어 뺀다. */
export async function byMeaning(db: Db, meaning: number[], filter: Filter, limit: number): Promise<Hit[]> {
  const values: unknown[] = [`[${meaning.join(",")}]`];
  const { rows } = await db.query(
    `select id, 1 - (meaning <=> $1::vector) as score from search_products
     where meaning is not null and ${where(filter, values)} order by meaning <=> $1::vector limit ${limit}`, values);
  return rows;
}

/** 조건만 맞는 옷. 조건을 빼고 남은 말이 없거나 결과가 모자랄 때 채운다. limit이 null이면 모두 준다. */
export async function byConditions(db: Db, filter: Filter, limit: number | null): Promise<Hit[]> {
  const values: unknown[] = [];
  const { rows } = await db.query(`select id, 0 as score from search_products where ${where(filter, values)} order by id limit ${limit ?? "all"}`, values);
  return rows;
}

/**
 * 두 순위를 합친다(Reciprocal Rank Fusion). 낱말 점수와 뜻 점수는 단위가 달라 그대로 더할 수 없어서
 * 점수 대신 등수를 쓴다. 60은 이 방법에서 널리 쓰는 값으로, 1등과 2등의 차이가 너무 커지지 않게 한다.
 */
export function mix(lists: { hits: Hit[]; weight: number }[], limit: number): Hit[] {
  const scores = new Map<string, number>();
  for (const { hits, weight } of lists) hits.forEach(({ id }, rank) => scores.set(id, (scores.get(id) ?? 0) + weight / (60 + rank + 1)));
  return [...scores].map(([id, score]) => ({ id, score })).sort((a, b) => b.score - a.score || a.id.localeCompare(b.id)).slice(0, limit);
}
