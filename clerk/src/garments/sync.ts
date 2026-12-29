import { Logger } from "@nestjs/common";
import type { Db } from "../db.js";
import type { Env } from "../env.js";
import type { Embed } from "../llm.js";
import { textOf } from "../search/tokens.js";
import { findChanges, type ShopChange } from "../shop-changes.js";
import { fillLengths, readGarment, readSale, Refused } from "./from-shop.js";
import { BATCH, problemOf, put, sizeProblemOf } from "./load.js";
import { createDigests, digest, findReviews, putDigest } from "./reviews.js";

const POLL_MS = 60_000;
/** 동시에 바뀐 옷을 놓치지 않게 겹쳐서 받는다. docs/api.md 10번 */
const OVERLAP_MS = 60_000;
/** 놓친 것이 있어도 스스로 고쳐지게, 이만큼 지나면 파는 옷을 처음부터 다시 받는다. */
const FULL_MS = 60 * 60_000;
/** 후기를 한 번에 받는 시간. 넘으면 다음 번에 이어서 받는다. */
const REVIEWS_WAIT_MS = 30_000;
const MEANING_WAIT_MS = 30_000;

/** 이 옷의 값이 잘못돼 생긴 오류면 까닭을, DB가 멈춘 것 같은 다른 오류면 null을 준다. 22와 23은 PostgreSQL이 값이나 제약에 어긋날 때 주는 번호다. */
function refusalOf(error: unknown): string | null {
  if (error instanceof Refused) return error.message;
  const code = error instanceof Error && "code" in error ? String(error.code) : "";
  return /^2[23]...$/.test(code) ? `DB 오류 ${code}` : null;
}

/** 쇼핑몰 서버 없이 켰으면(예시 손님) 따라갈 상품이 없다. */
export function startSync(source: Env["shopper"], db: Db, embed: Embed | null): void {
  if ("shopApiUrl" in source) new ShopSync(db, embed, source.shopApiUrl).start();
}

/**
 * 쇼핑몰에서 바뀐 옷을 1분마다 받아 옷 표에 옮긴다. 실패하면 있던 옷으로 계속 답하고, 다음 번에 같은 것을 다시 받는다.
 * 그만 파는 옷은 지우지 않고 품절로 두어 찾기에서 뺀다. 다시 팔면 그대로 돌아온다.
 * 배포할 때 서버 두 대가 잠깐 함께 돌 수 있어서, 같은 것을 두 번 해도 결과가 같게 쓴다.
 */
export class ShopSync {
  private readonly logger = new Logger(ShopSync.name);
  /** 마지막에 본 표의 번호. 사람이 옷을 다시 넣으면 표가 새로 생겨 번호가 바뀐다. */
  private table: string | null = null;
  private since: Date | undefined;
  private fullAt = 0;
  /** 후기를 모두 받기 시작한 때와, 아직 받지 못한 옷 */
  private reviewsAt = 0;
  private unread: string[] = [];
  /** 이미 로그에 남긴 까닭. 같은 말을 1분마다 되풀이하지 않는다. */
  private readonly told = new Map<string, string>();

  constructor(private readonly db: Db, private readonly embed: Embed | null, private readonly shopApiUrl: string) {}

  /** 앞의 것이 끝난 뒤부터 1분을 세므로 겹치지 않는다. */
  start(): void {
    void this.poll().finally(() => setTimeout(() => this.start(), POLL_MS).unref());
  }

  async poll(): Promise<void> {
    try {
      await this.follow();
    } catch (error) {
      this.logger.error(`바뀐 상품을 반영하지 못함: ${error instanceof Error ? error.message : "알 수 없는 오류"}`);
      return;
    }
    // 뜻을 읽는 AI는 느릴 때가 있다. 옷을 다 옮긴 뒤에 불러야 새 옷을 낱말로라도 바로 찾는다.
    try {
      await this.addMeanings();
    } catch (error) {
      // AI 오류의 글에는 보낸 글이 들어 있을 수 있어서 이름만 남긴다.
      this.logger.error(`새 옷의 뜻을 읽지 못함: ${error instanceof Error ? error.name : "알 수 없는 오류"}`);
    }
    try {
      await this.addReviews();
    } catch (error) {
      this.logger.error(`후기를 받지 못함: ${error instanceof Error ? error.message : "알 수 없는 오류"}`);
    }
  }

  private async follow(): Promise<void> {
    await this.checkTable();
    const startedAt = Date.now();
    if (startedAt - this.fullAt >= FULL_MS) this.since = undefined;
    const isFull = this.since === undefined;
    const changes = await findChanges(this.shopApiUrl, this.since);
    const ids = changes.map(({ productId }) => productId);
    if (isFull && !(await this.isOurs(ids))) return;

    const { rows } = await this.db.query("select id from search_products where not from_shop and id = any($1)", [ids]);
    const loaded = new Set(rows.map(({ id }) => id));
    let [saved, hidden] = [0, 0];
    // shortcut: 한 벌씩 고친다. 수만 벌이 되어 느리면 묶어서 고친다.
    for (const change of changes) {
      if (change.product === null) { hidden += await this.hide("id = any($1)", [change.productId]); continue; }
      try {
        if (await this.save(change, loaded.has(change.productId))) saved++;
        this.told.delete(change.productId);
      } catch (error) {
        // DB가 멈춘 것이면 여기서 그만두고 다음 번에 모두 다시 한다. 옷의 값이 잘못된 것이면 그 옷만 숨기고 넘어간다.
        const reason = refusalOf(error);
        if (reason === null) throw error;
        this.tell(change.productId, `쇼핑몰의 옷 ${change.productId}을(를) 넣지 않음: ${reason}`);
        hidden += await this.hide("id = any($1)", [change.productId]);
      }
    }
    if (isFull) { hidden += await this.hide("not (id = any($1))", ids); this.fullAt = startedAt; }
    if (changes.length > 0) this.since = new Date(Math.max(...changes.map(({ changedAt }) => changedAt.getTime())) - OVERLAP_MS);
    if (saved + hidden > 0) this.logger.log(`바뀐 상품을 반영함: 고침 ${saved}벌, 숨김 ${hidden}벌`);
  }

  private async checkTable(): Promise<void> {
    const { rows: [found] } = await this.db.query("select to_regclass('search_products')::oid::text as oid");
    if (!found?.oid) throw new Error("옷 표(search_products)가 없음. 옷을 먼저 넣어야 함");
    if (found.oid === this.table) return;
    this.since = undefined;
    // 칸이 이미 있어도 alter table은 표를 잠가 찾기를 멈추게 하므로 없을 때만 부른다.
    const { rows } = await this.db.query("select 1 from pg_attribute where attrelid = $1::oid and attname = 'from_shop' and not attisdropped", [found.oid]);
    // 다른 연결이 표를 쥐고 있으면 기다리는 동안 찾기도 뒤에 줄을 서므로, 2초만 기다리고 다음 번에 다시 한다.
    if (rows.length === 0) await this.db.query("do $$ begin set local lock_timeout = '2s'; alter table search_products add column if not exists from_shop boolean not null default false; end $$");
    this.table = found.oid;
  }

  /** 다른 쇼핑몰 서버를 가리키고 있으면 있던 옷을 모두 숨기게 된다. 사람이 넣은 옷이 하나도 겹치지 않으면 아무것도 고치지 않는다. */
  private async isOurs(ids: string[]): Promise<boolean> {
    const { rows: [{ loaded, known }] } = await this.db.query("select count(*)::int as loaded, (count(*) filter (where id = any($1)))::int as known from search_products where not from_shop", [ids]);
    const problem = ids.length === 0 ? "쇼핑몰 서버가 파는 옷이 없다고 답함" : loaded > 0 && known === 0 ? "넣어 둔 옷이 쇼핑몰에 하나도 없음(예시 옷이거나 다른 쇼핑몰 서버)" : null;
    if (problem) this.tell("shop", `${problem}. 옷을 그대로 둠`);
    else this.told.delete("shop");
    return problem === null;
  }

  /** 바뀐 것이 있으면 true. 사람이 넣은 옷은 사진을 보고 채운 설명과 어림한 치수가 쇼핑몰에 없으므로 값과 품절, 빈 총장만 고친다. */
  private async save({ productId, product, stock }: ShopChange, isLoaded: boolean): Promise<boolean> {
    if (isLoaded) {
      const { price, soldOut } = readSale(product, stock);
      const { rows: [old] } = await this.db.query("select sizes from search_products where id = $1", [productId]);
      if (!old) return false;
      const sizes = fillLengths(old.sizes, product);
      const problem = Number.isInteger(price) && price > 0 ? sizeProblemOf(sizes) : "가격이 잘못됨";
      if (problem) throw new Refused(problem);
      // 읽은 뒤로 사람이 옷을 다시 넣었으면 옛 치수를 덮어쓰지 않게 그만둔다. 표가 새로 생겼으므로 다음 번에 모두 다시 받는다.
      const { rows } = await this.db.query(
        `update search_products set price = $2, sold_out = $3, sizes = $4::text::jsonb
         where id = $1 and sizes = $5::text::jsonb and (price, sold_out, sizes) is distinct from ($2::int, $3::boolean, $4::text::jsonb) returning id`,
        [productId, price, soldOut, JSON.stringify(sizes), JSON.stringify(old.sizes)]);
      return rows.length > 0;
    }
    const garment = readGarment(product, stock);
    const problem = garment.id === productId ? problemOf(garment) : "번호가 서로 다름";
    if (problem) throw new Refused(problem);
    return put(this.db, garment, null, true);
  }

  /** 새로 숨긴 옷의 수 */
  private async hide(which: "id = any($1)" | "not (id = any($1))", ids: string[]): Promise<number> {
    const { rows } = await this.db.query(`update search_products set sold_out = true where ${which} and not sold_out returning id`, [ids]);
    return rows.length;
  }

  /** 뜻이 없는 새 옷의 뜻을 채운다. 못 채운 옷은 낱말로 찾아지고, 다음 번에 다시 한다. */
  private async addMeanings(): Promise<void> {
    if (!this.embed) return;
    const { rows } = await this.db.query("select id, xmin::text as version, name, type, target, description, material, brand from search_products where from_shop and not sold_out and meaning is null order by id");
    const signal = AbortSignal.timeout(MEANING_WAIT_MS);
    for (let at = 0; at < rows.length; at += BATCH) {
      const batch = rows.slice(at, at + BATCH);
      const meanings = await this.embed(batch.map(textOf), signal);
      // 그사이 글이 바뀐 옷에 옛 글의 뜻을 넣지 않게, 읽은 뒤로 바뀌지 않은 줄에만 넣는다.
      for (const [index, { id, version }] of batch.entries()) await this.db.query("update search_products set meaning = $2::vector where id = $1 and xmin::text = $3", [id, `[${meanings[index]!.join(",")}]`, version]);
    }
  }

  /**
   * 후기를 1시간마다 모두 다시 받는다. 후기가 달려도 바뀐 옷으로 나오지 않는다. 품절된 옷도 상품 화면은 열려 있어서 함께 받는다.
   * 가격과 재고가 늦지 않게 한 번에 30초까지만 하고, 남은 옷과 받지 못한 옷은 다음 번에 이어서 한다. 그동안은 있던 후기로 답한다.
   */
  private async addReviews(): Promise<void> {
    // 옷을 한 번도 다 받지 못했으면 이 쇼핑몰의 옷인지 모른다.
    if (this.fullAt === 0) return;
    if (Date.now() - this.reviewsAt >= FULL_MS) {
      await this.db.query(createDigests);
      this.unread = (await this.db.query("select id from search_products order by id")).rows.map(({ id }) => id);
      this.reviewsAt = Date.now();
    }
    const signal = AbortSignal.timeout(REVIEWS_WAIT_MS);
    const failed: string[] = [];
    for (let id = this.unread.shift(); id !== undefined; id = this.unread.shift()) {
      try {
        const reviews = await findReviews(this.shopApiUrl, id, signal);
        await putDigest(this.db, id, reviews && digest(reviews));
        this.told.delete(`reviews ${id}`);
      } catch (error) {
        failed.push(id);
        if (signal.aborted) break;
        this.tell(`reviews ${id}`, `후기를 받지 못함: 옷 ${id}, ${error instanceof Error ? error.message : "알 수 없는 오류"}`);
      }
    }
    this.unread.push(...failed);
  }

  private tell(about: string, words: string): void {
    if (this.told.get(about) === words) return;
    this.told.set(about, words);
    this.logger.warn(words);
  }
}
