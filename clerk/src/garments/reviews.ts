import { isRecord } from "../contract.js";
import type { Db } from "../db.js";
import { type Opinion, opinionsIn } from "../search/opinions.js";

/** 옷 하나에 달린 후기를 간추린 것. 별점과 의견의 수는 여기서 세고, AI에게 세게 하지 않는다. */
export type ReviewDigest = { count: number; stars: number; fits: Record<Fit, number>; /** 최근 것부터. "M, 170cm: 길어요" */ lines: string[]; opinions: Partial<Record<Opinion, number>> };
type Fit = "small" | "right" | "large";
type Review = { size: string; heightCm: number | null; stars: number; fit: Fit; text: string };

const WAIT_MS = 10_000;

/** 옷에 달린 후기를 모두 읽는다. 그사이 그만 파는 옷이면 null이고, 한 쪽이라도 못 받으면 오류를 낸다. 답의 모양은 docs/api.md 5번에 있다. */
export async function findReviews(shopApiUrl: string, productId: string, signal: AbortSignal): Promise<Review[] | null> {
  const reviews: Review[] = [];
  let cursor: string | null = null;
  // shortcut: 옷마다 후기를 모두 받는다. 한 옷에 수천 개가 되면 쇼핑몰 서버가 세어 주게 바꾼다.
  do {
    const query = new URLSearchParams({ limit: "50", ...(cursor && { cursor }) });
    const response = await fetch(`${shopApiUrl}/products/${encodeURIComponent(productId)}/reviews?${query}`, { redirect: "error", signal: AbortSignal.any([signal, AbortSignal.timeout(WAIT_MS)]) });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`GET /products/:id/reviews가 ${response.status}를 답함`);
    // JSON 오류의 글에는 받은 내용이 들어 있을 수 있어서 옮기지 않는다.
    const page: unknown = await response.json().catch(() => null);
    if (!isRecord(page) || !Array.isArray(page.items) || !(page.nextCursor === null || typeof page.nextCursor === "string")) throw new Error("GET /products/:id/reviews의 모양이 약속과 다름");
    if (page.nextCursor !== null && page.nextCursor === cursor) throw new Error("GET /products/:id/reviews가 같은 쪽을 되풀이함");
    reviews.push(...page.items.map(readReview));
    cursor = page.nextCursor;
  } while (cursor !== null);
  return reviews;
}

const isFit = (value: unknown): value is Fit => value === "small" || value === "right" || value === "large";
function readReview(item: unknown): Review {
  if (!isRecord(item)) throw new Error("GET /products/:id/reviews의 후기가 약속과 다름");
  const { size, heightCm, stars, fit, text } = item;
  if (typeof size !== "string" || typeof text !== "string" || typeof stars !== "number" || !(stars >= 1 && stars <= 5) || !isFit(fit) || !(heightCm === null || (typeof heightCm === "number" && Number.isFinite(heightCm)))) throw new Error("GET /products/:id/reviews의 후기가 약속과 다름");
  return { size, heightCm, stars, fit, text };
}

/** 후기가 하나도 없으면 null */
export function digest(reviews: Review[]): ReviewDigest | null {
  if (reviews.length === 0) return null;
  const fits = { small: 0, right: 0, large: 0 };
  const opinions: ReviewDigest["opinions"] = {};
  for (const { fit, text } of reviews) {
    fits[fit]++;
    for (const opinion of opinionsIn(text)) opinions[opinion] = (opinions[opinion] ?? 0) + 1;
  }
  return {
    count: reviews.length, stars: reviews.reduce((sum, { stars }) => sum + stars, 0) / reviews.length, fits, opinions,
    // 한 후기가 한 줄이어야 물은 이야기가 적힌 줄만 골라 보여 준다.
    lines: reviews.map(({ size, heightCm, text }) => `${size}${heightCm === null ? "" : `, ${heightCm}cm`}: ${text.replace(/\s+/g, " ").trim()}`),
  };
}

/** sql/schema.sql에도 있다. 옷을 다시 넣지 않은 서버에서도 쓸 수 있게 여기서도 만든다. */
export const createDigests = "create table if not exists review_digests (product_id text primary key, count integer not null, stars real not null, fits jsonb not null, lines text[] not null, opinions jsonb not null)";

export async function putDigest(db: Db, productId: string, found: ReviewDigest | null): Promise<void> {
  if (!found) { await db.query("delete from review_digests where product_id = $1", [productId]); return; }
  await db.query(
    `insert into review_digests (product_id, count, stars, fits, lines, opinions) values ($1, $2, $3, $4::text::jsonb, $5::text[], $6::text::jsonb)
     on conflict (product_id) do update set count = excluded.count, stars = excluded.stars, fits = excluded.fits, lines = excluded.lines, opinions = excluded.opinions`,
    [productId, found.count, found.stars, JSON.stringify(found.fits), found.lines, JSON.stringify(found.opinions)]);
}
