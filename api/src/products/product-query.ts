import { z } from "zod";
import { Prisma } from "../generated/prisma/client.js";
import { ColorFamily, GarmentGender, GarmentKind } from "../generated/prisma/enums.js";
import { counts } from "./product.js";

const kindNames: Record<GarmentKind, string> = { top: "상의", outer: "겉옷", pants: "바지", skirt: "치마", dress: "원피스" };

/** 순서마다 견줄 값. 큰 것이 먼저 나오고, 값이 같으면 나중에 올린 옷이 먼저 나온다. */
const sortKeys = {
  // 입어 본 수를 세는 표가 생기면 그 수도 더한다. 화면은 한 벌 팔린 것을 네 번 입어 본 것만큼 친다.
  popular: counts.sold,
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

const text = z.string().max(100, "100자까지 적을 수 있어요.").regex(/^\P{Cc}*$/u, "쓸 수 없는 글자가 있어요.").transform((value) => value.normalize("NFC"));
const won = z.string().regex(/^\d{1,9}$/, "0부터 999999999까지의 정수로 적어 주세요.").transform(Number);
/** brand=가&brand=나처럼 여러 번 온 값. 한 번만 오면 글자 하나로 들어온다. */
const many = <T extends z.ZodType>(each: T) => z.preprocess((value) => (typeof value === "string" ? [value] : value), z.array(each).max(50, "50개까지 고를 수 있어요."));
const notYet = z.undefined("아직 만들지 않은 조건이에요.").optional();

const cursorSchema = z.tuple([z.enum(Object.keys(sortKeys) as Sort[]), z.number(), z.uuid()]);
type Cursor = z.infer<typeof cursorSchema>;
export const writeCursor = (cursor: Cursor) => Buffer.from(JSON.stringify(cursor)).toString("base64url");
function readCursor(value: string) {
  try {
    return cursorSchema.safeParse(JSON.parse(Buffer.from(value, "base64url").toString())).data;
  } catch {
    return undefined;
  }
}

/** GET /products의 조건. docs/api.md 3번 */
export const productQuerySchema = z
  .object({
    q: text,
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
    limit: z.string().regex(/^([1-9]|[1-4]\d|50)$/, "1부터 50까지의 정수로 적어 주세요.").default("12").transform(Number),
  })
  .transform(({ cursor, ...query }, context) => {
    if (cursor === undefined) return { ...query, after: undefined };
    const after = readCursor(cursor);
    if (after?.[0] === query.sort) return { ...query, after };
    context.addIssue({ code: "custom", path: ["cursor"], message: "같은 조건으로 받은 nextCursor를 그대로 보내 주세요." });
    return z.NEVER;
  });
export type ProductQuery = z.output<typeof productQuerySchema>;

/** 조건에 맞는 상품의 번호와 견줄 값 */
export function matching({ q, kind, gender, brand, color, minPrice, maxPrice, onSale, sort }: ProductQuery) {
  const where = [Prisma.sql`p.status = 'selling'`];
  // 낱말이 모두 들어 있는 옷을 찾는다. LIKE와 달리 %와 _도 글자 그대로 찾는다.
  const kindName = Prisma.sql`CASE p.kind ${Prisma.join(Object.entries(kindNames).map(([kind, name]) => Prisma.sql`WHEN ${kind}::garment_kind THEN ${name}`), " ")} END`;
  const about = Prisma.sql`lower(concat_ws(' ', b.name, p.name, p.note, ${kindName}, (SELECT string_agg(c.name, ' ') FROM product_colors c WHERE c.product_id = p.id)))`;
  for (const word of (q ?? "").split(/\s+/).filter(Boolean)) where.push(Prisma.sql`strpos(${about}, lower(${word})) > 0`);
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
