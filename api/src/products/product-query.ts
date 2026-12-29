import { z } from "zod";
import { Prisma } from "../generated/prisma/client.js";
import { ColorFamily, GarmentGender, GarmentKind } from "../generated/prisma/enums.js";
import { limitSchema, readCursor, textSchema } from "../page.js";
import { counts } from "./product.js";
import { joinedPattern, splitWord, synonymsOf, unfinishedPattern } from "./search-words.js";

export const kindNames: Record<GarmentKind, string> = { top: "상의", outer: "아우터", pants: "바지", skirt: "스커트", dress: "원피스" };
/** 검색할 때 찾는 말. 메뉴와 다르게 부르는 이름도 알아듣는다. 화면의 표(web/src/features/catalog/listing.ts)와 같게 둔다. */
const kindWords: Record<GarmentKind, string> = { ...kindNames, outer: "아우터 겉옷", skirt: "스커트 치마" };

/** 옷마다 늘 같은, 0보다 크거나 같고 1보다 작은 값. 올린 때와 상관없이 순서를 섞을 때 쓴다. */
const shuffled = Prisma.sql`('x' || left(md5(p.id::text), 6))::bit(24)::int / 16777216.0`;

/** 순서마다 견줄 값. 큰 것이 먼저 나오고, 값이 같으면 나중에 올린 옷이 먼저 나온다. */
const sortKeys = {
  // 입어 본 수를 세는 표가 생기면 그 수도 더한다. 화면은 한 벌 팔린 것을 네 번 입어 본 것만큼 친다.
  // 팔린 수가 같은 옷은 섞는다. 그대로 두면 아직 안 팔린 옷들이 신상품과 같은 순서로 나온다.
  popular: Prisma.sql`${counts.sold} + ${shuffled}`,
  sold: counts.sold,
  // 뒤에 더한 값은 앞의 값이 같을 때만 순서를 가른다.
  review: Prisma.sql`${counts.reviews} * 1e6 + ${counts.sold}`,
  star: Prisma.sql`coalesce(${counts.stars}, 0) * 1e6 + ${counts.reviews}`,
  new: Prisma.sql`extract(epoch FROM p.listed_at)`,
  cheap: Prisma.sql`-p.sale_price`,
  expensive: Prisma.sql`p.sale_price`,
  sale: Prisma.sql`(p.price - p.sale_price) / greatest(p.price, 1)::float8`,
};
type Sort = keyof typeof sortKeys;

const text = textSchema().transform((value) => value.normalize("NFC"));
/** 낱말마다 모든 옷의 글을 한 번씩 더 찾으므로 수를 막는다. */
const MAX_WORDS = 10;
const wordsOf = (q: string) => q.split(/\s+/).filter(Boolean);
const won = z.string().regex(/^\d{1,9}$/, "0부터 999999999까지의 정수로 적어 주세요.").transform(Number);
/** brand=가&brand=나처럼 여러 번 온 값. 한 번만 오면 글자 하나로 들어온다. */
const many = <T extends z.ZodType>(each: T) => z.preprocess((value) => (typeof value === "string" ? [value] : value), z.array(each).max(50, "50개까지 고를 수 있어요."));
const notYet = z.undefined("아직 만들지 않은 조건이에요.").optional();

const cursorSchema = z.tuple([z.enum(Object.keys(sortKeys) as Sort[]), z.number(), z.uuid()]);
export type ProductCursor = z.infer<typeof cursorSchema>;

/** 검색어 */
export const searchSchema = text.refine((q) => wordsOf(q).length <= MAX_WORDS, `낱말은 ${MAX_WORDS}개까지 찾을 수 있어요.`);

/** GET /products의 조건. docs/api.md 3번 */
export const productQuerySchema = z
  .object({
    q: searchSchema,
    kind: z.enum(GarmentKind),
    gender: z.enum(GarmentGender),
    brand: many(text),
    color: many(z.enum(ColorFamily)),
    minPrice: won,
    maxPrice: won,
    onSale: z.enum(["true", "false"]),
    // 손님의 체형, 입어 본 기록, 함께 산 기록이 있어야 계산할 수 있다. 조용히 무시하면 틀린 목록이 맞는 것처럼 보여서 거절한다.
    fit: notYet,
    similarTo: notYet,
    boughtWith: notYet,
    cursor: z.string(),
  })
  .partial()
  .extend({
    sort: z.enum(Object.keys(sortKeys) as Sort[], { error: ({ input }) => (input === "fitting" ? "아직 만들지 않은 순서예요." : undefined) }).default("popular"),
    limit: limitSchema,
  })
  .transform(({ cursor, ...query }, context) => {
    if (cursor === undefined) return { ...query, after: undefined };
    const after = readCursor(cursorSchema, cursor);
    if (after?.[0] === query.sort) return { ...query, after };
    context.addIssue({ code: "custom", path: ["cursor"], message: "같은 조건으로 받은 nextCursor를 그대로 보내 주세요." });
    return z.NEVER;
  });
export type ProductQuery = z.output<typeof productQuerySchema>;

/** text(소문자로 바꾼 글)에 그 낱말이나 뜻이 같은 말(search-words.ts)이 있는지. 적은 말은 LIKE와 달리 %와 _도 글자 그대로 찾는다. */
function hasWord(text: Prisma.Sql, word: string): Prisma.Sql {
  const same = synonymsOf(word).map(({ find, kind }) => (kind ? Prisma.sql`(p.kind = ${kind}::garment_kind AND ${text} ~ ${find})` : Prisma.sql`${text} ~ ${find}`));
  const parts = splitWord(word);
  if (parts) same.push(Prisma.sql`(${Prisma.join(parts.map((part) => hasWord(text, part)), " AND ")})`);
  return Prisma.sql`(${Prisma.join([Prisma.sql`strpos(${text}, lower(${word})) > 0`, ...same], " OR ")})`;
}

const isSelling = Prisma.sql`p.status = 'selling' AND b.status = 'approved'`;

/** 조건에 맞는 상품의 번호와 견줄 값. phrase는 앞뒤가 띄어 있는 채로 옷에 그대로 적혀 있어야 하는 말 */
export function matching({ q, kind, gender, brand, color, minPrice, maxPrice, onSale, sort, phrase }: Omit<ProductQuery, "after" | "limit"> & { phrase?: string }) {
  const where = [isSelling];
  const kindWord = Prisma.sql`CASE p.kind ${Prisma.join(Object.entries(kindWords).map(([kind, words]) => Prisma.sql`WHEN ${kind}::garment_kind THEN ${words}`), " ")} END`;
  const about = Prisma.sql`lower(concat_ws(' ', b.name, p.name, p.note, ${kindWord}, (SELECT string_agg(c.name, ' ') FROM product_colors c WHERE c.product_id = p.id)))`;
  // 추천(suggestedNames)에 나온 옷이 Enter를 눌러도 나오게, 브랜드와 이름은 붙여 쓴 말로도 찾는다.
  const words = wordsOf(q ?? "").map((word) => Prisma.sql`(${hasWord(Prisma.sql`about.text`, word)} OR about.name ~ ${joinedPattern(word)})`);
  if (phrase) words.push(Prisma.sql`strpos(' ' || about.text || ' ', lower(${` ${phrase} `})) > 0`);
  // OFFSET 0은 옷의 글을 낱말마다 다시 만들지 않게 한다.
  if (words.length) where.push(Prisma.sql`EXISTS (SELECT 1 FROM (SELECT ${about} AS text, lower(b.name || ' ' || p.name) AS name OFFSET 0) about WHERE ${Prisma.join(words, " AND ")})`);
  if (kind) where.push(Prisma.sql`p.kind = ${kind}::garment_kind`);
  if (gender === "unisex") where.push(Prisma.sql`p.gender = 'unisex'`);
  else if (gender) where.push(Prisma.sql`(p.gender IS NULL OR p.gender IN (${gender}::garment_gender, 'unisex'))`);
  if (brand) where.push(Prisma.sql`b.name = ANY(${brand}::text[])`);
  if (color) where.push(Prisma.sql`EXISTS (SELECT 1 FROM product_colors c WHERE c.product_id = p.id AND c.family::text = ANY(${color}::text[]))`);
  if (minPrice !== undefined) where.push(Prisma.sql`p.sale_price >= ${minPrice}`);
  if (maxPrice !== undefined) where.push(Prisma.sql`p.sale_price <= ${maxPrice}`);
  if (onSale === "true") where.push(Prisma.sql`p.sale_price < p.price`);
  return Prisma.sql`SELECT p.id, (${sortKeys[sort]})::float8 AS key FROM products p JOIN brands b ON b.id = p.brand_id WHERE ${Prisma.join(where, " AND ")}`;
}

/** 적는 동안 보여 줄 옷 이름. 적은 말로 시작하는 이름, 적은 말이 든 이름, 뜻이 같은 말이 든 이름 순서이고, 같으면 인기순이다. unfinished(unfinishedPattern)가 있으면 그것에 맞거나, 앞 낱말이 모두 있고 마지막 낱말이 이어질 수 있는 이름만 찾는다. */
export function suggestedNames(q: string, count: number, unfinished?: string) {
  const name = Prisma.sql`lower(p.name)`;
  const at = Prisma.sql`least(nullif(strpos(${name}, lower(${q.trim()})), 0), nullif(regexp_instr(${name}, ${joinedPattern(q)}), 0))`;
  const words = wordsOf(q).map((word) => hasWord(name, word));
  if (unfinished) words.splice(-1, 1, Prisma.sql`${name} ~ ${unfinishedPattern(wordsOf(q).at(-1)!)}`);
  const found = Prisma.sql`(${unfinished ? Prisma.sql`${name} ~ ${unfinished}` : Prisma.sql`${at} IS NOT NULL`} OR (${Prisma.join(words, " AND ")}))`;
  // 누르면 이름을 그대로 검색하므로, 검색할 수 없는 탭은 띄어쓰기로 바꾸고 너무 긴 이름은 뺀다.
  const products = Prisma.sql`(SELECT id, brand_id, kind, status, trim(regexp_replace(name, '\\s+', ' ', 'g')) AS name FROM products)`;
  const canSearch = Prisma.sql`length(p.name) <= 100 AND cardinality(string_to_array(p.name, ' ')) <= ${MAX_WORDS}`;
  return Prisma.sql`SELECT p.name FROM ${products} p JOIN brands b ON b.id = p.brand_id WHERE ${isSelling} AND ${canSearch} AND ${found}
    GROUP BY p.name ORDER BY min(CASE WHEN ${at} = 1 THEN 0 WHEN ${at} > 1 THEN 1 ELSE 2 END), max(${sortKeys.popular}) DESC, p.name LIMIT ${count}`;
}

/** 적는 동안 보여 줄, 파는 옷이 있는 브랜드 */
export function suggestedBrands(q: string, count: number, unfinished?: string) {
  const name = Prisma.sql`lower(b.name)`;
  const found = unfinished ? Prisma.sql`${name} ~ ${unfinished}` : Prisma.sql`(strpos(${name}, lower(${q.trim()})) > 0 OR ${name} ~ ${joinedPattern(q)})`;
  return Prisma.sql`SELECT b.name FROM brands b WHERE ${found}
    AND EXISTS (SELECT 1 FROM products p WHERE p.brand_id = b.id AND ${isSelling}) ORDER BY b.name LIMIT ${count}`;
}
