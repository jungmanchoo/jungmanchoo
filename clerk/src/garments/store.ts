import { Logger } from "@nestjs/common";
import type { Db } from "../db.js";
import type { Garment, ReadQuery } from "../garment.js";
import type { Embed } from "../llm.js";
import type { Counted } from "../search/review-wish.js";
import { closeTo, widen } from "../search/close.js";
import { byConditions, byMeaning, byWords, mix, type Filter } from "../search/search.js";
import type { ReviewDigest } from "./reviews.js";

const CANDIDATES = 40;
const MAX_MEANINGS = 200;
export type FindOptions = { count: number; /** 손님이 한 말. 이 말이 적힌 옷이 있으면 상관없는 옷으로 자리를 채우지 않는다. */ onlyClose?: string; among?: string[]; except?: string[]; keep?: (garment: Garment) => boolean; /** 이 옷을 앞에 놓는다. 빼지는 않는다. 값 순서에서는 쓰지 않는다. */ first?: (garment: Garment) => boolean; /** 보여 줄 만큼 자르기 전에 순서를 다시 정한다. first 다음에 하고, 값 순서에서는 쓰지 않는다. */ arrange?: (found: Garment[]) => Garment[]; /** first와 arrange로 옮길 옷을 찾을 가까운 옷의 수. 없으면 조건에 맞는 옷을 모두 본다. */ reach?: number; cheapestFirst?: boolean; signal?: AbortSignal; /** 이미 아는 뜻. null이면 낱말로만 찾고, 없으면 rest의 뜻을 AI에게 묻는다. */ meaning?: number[] | null };

export class GarmentStore {
  private readonly logger = new Logger(GarmentStore.name);
  /** 이번 답에서 뜻을 읽지 못한 말. 조건을 풀어 다시 찾을 때 멈춘 AI를 또 기다리지 않는다. */
  private readonly failed = new WeakMap<AbortSignal, string>();
  /** 손님의 말을 바꾼 뜻. 같은 말은 늘 같은 뜻이라, 최근에 쓴 것부터 MAX_MEANINGS개를 둔다. */
  private readonly meanings = new Map<string, number[]>();
  constructor(private readonly db: Db, private readonly embed: Embed | null) {}

  /** 조건으로 거르고, 낱말과 뜻의 순위를 합친다. (12/24 소망 결정) 모자라면 조건만 맞는 옷으로 채운다. */
  async find({ conditions, rest }: ReadQuery, { count, among, except, keep, first, arrange, reach, cheapestFirst, signal, meaning: known, onlyClose }: FindOptions): Promise<Garment[]> {
    signal?.throwIfAborted();
    const filter: Filter = { ...conditions, among, except };
    const meaning = known === undefined ? await this.meaningOf(rest, signal) : known;
    const [words, near] = await Promise.all([byWords(this.db, widen(rest), filter, CANDIDATES), meaning ? byMeaning(this.db, meaning, filter, CANDIDATES) : []]);
    const mixed = mix([{ hits: words, weight: 1 }, { hits: near, weight: 1 }], CANDIDATES * 2).map(({ id }) => id);
    const close = onlyClose === undefined ? null : closeTo(rest, await this.byIds(mixed), near, onlyClose);
    const ranked = close ?? mixed;

    // keep, 값 순서, reach 없는 first와 arrange는 자르기 전에 조건에 맞는 옷을 모두 봐야 한다.
    // shortcut: 치수를 넣은 회원의 조건 검색마다 맞는 옷을 모두 읽는다. 수천 벌이 되어 느리면 치수에 맞는지를 SQL로 거른다.
    const moves = first !== undefined || arrange !== undefined;
    const whole = keep !== undefined || cheapestFirst === true || (moves && reach === undefined);
    const others = !close && (whole || ranked.length < count) ? (await byConditions(this.db, filter, whole ? null : count * 2)).map(({ id }) => id) : [];
    const ids = [...new Set([...ranked, ...others])];
    let found = await this.byIds(whole ? ids : ids.slice(0, (moves && reach) || count));
    if (keep) found = found.filter(keep);
    if (first && !cheapestFirst) found = [...found.filter(first), ...found.filter((garment) => !first(garment))];
    if (arrange && !cheapestFirst) found = arrange(found);
    if (cheapestFirst) {
      // among 안에서는 모두를, 아니면 말에 맞는 옷을 먼저 값 순서로 놓는다. 나머지는 모자랄 때만 뒤에 붙는다.
      const candidates = new Set(among || ranked.length === 0 ? ids : ranked);
      found.sort((a, b) => Number(candidates.has(b.id)) - Number(candidates.has(a.id)) || a.price - b.price || a.id.localeCompare(b.id));
    }
    signal?.throwIfAborted();
    return found.slice(0, count);
  }

  /** 준 순서대로 돌려주고, 없는 번호는 뺀다. */
  async byIds(ids: string[]): Promise<Garment[]> {
    if (ids.length === 0) return [];
    const { rows } = await this.db.query(
      `select id, name, brand, target, price, kind, type, colors, color_names as "colorNames", material, description, sold_out as "soldOut", facts, sizes
       from search_products where id = any($1)`, [ids]);
    const byId = new Map((rows as Garment[]).map((garment) => [garment.id, garment]));
    return ids.flatMap((id) => byId.get(id) ?? []);
  }

  /** 옷을 넣을 때 저장한 뜻. 뜻 없이 넣은 옷이면 null */
  async storedMeaning(id: string): Promise<number[] | null> {
    const { rows } = await this.db.query("select meaning::text as meaning from search_products where id = $1", [id]);
    const [row] = rows as { meaning: string | null }[];
    return row?.meaning ? (JSON.parse(row.meaning) as number[]) : null;
  }

  /** 쇼핑몰에 달린 후기. 없으면 null */
  async reviewsOf(id: string): Promise<ReviewDigest | null> {
    return (await this.digests("select count, stars, fits, lines, opinions from review_digests where product_id = $1", [id]))[0] ?? null;
  }

  /** 옷마다 센 후기. 글은 길어서 읽지 않는다. shortcut: 모든 옷을 읽는다. 수만 벌이 되어 느리면 순서를 SQL로 정한다. */
  async reviewed(): Promise<Map<string, Counted>> {
    return new Map((await this.digests('select product_id as id, count, stars, opinions from review_digests', [])).map(({ id, ...counted }) => [id, counted]));
  }

  /** 켜자마자는 표가 아직 없을 수 있다. 그때는 후기가 없는 것으로 본다. 42P01은 PostgreSQL이 없는 표에 주는 번호다. */
  private async digests(sql: string, values: unknown[]) {
    try {
      return (await this.db.query(sql, values)).rows;
    } catch (error) {
      if (error instanceof Error && "code" in error && error.code === "42P01") return [];
      throw error;
    }
  }

  /** 뜻을 읽는 AI가 늦거나 멈춰도 검색은 되어야 하므로, 그때는 낱말 순위만 쓴다. */
  private async meaningOf(rest: string, signal?: AbortSignal): Promise<number[] | null> {
    if (!rest || !this.embed) return null;
    if (signal && this.failed.get(signal) === rest) return null;
    let meaning = this.meanings.get(rest) ?? null;
    try {
      meaning ??= (await this.embed([rest], signal, true))[0] ?? null;
    } catch (error) {
      signal?.throwIfAborted();
      this.logger.error(`뜻 검색을 건너뜀: ${error instanceof Error ? error.message : error}`);
    }
    if (!meaning) { if (signal) this.failed.set(signal, rest); return null; }
    this.meanings.delete(rest);
    this.meanings.set(rest, meaning);
    if (this.meanings.size > MAX_MEANINGS) this.meanings.delete(this.meanings.keys().next().value!);
    return meaning;
  }
}
