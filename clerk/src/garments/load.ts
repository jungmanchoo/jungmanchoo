import { readFileSync } from "node:fs";
import type { Db } from "../db.js";
import { sizeParts, type Garment, type SizePart, type SizeRow } from "../garment.js";
import type { Embed } from "../llm.js";
import { kinds } from "../search/conditions.js";
import { textOf, tokens } from "../search/tokens.js";

export const BATCH = 32;
const partNames: Record<SizePart, string> = {
  waistFlatCm: "허리 단면", hipFlatCm: "엉덩이 단면", hemFlatCm: "밑단 단면", inseamCm: "안쪽 길이",
  shoulderCm: "어깨 너비", chestFlatCm: "가슴 단면", lengthCm: "총장", sleeveCm: "소매 길이",
};
const lengths: SizePart[] = ["inseamCm", "lengthCm", "sleeveCm"];

/** 옷 하나를 넣을 수 없는 까닭. 겹치는 번호는 load가 본다. */
export function problemOf(garment: Garment): string | null {
  if (!garment.id?.trim()) return "번호가 비어 있음";
  if (!garment.name?.trim()) return "이름이 비어 있음";
  if (!Number.isInteger(garment.price) || garment.price <= 0 || garment.price > 2_147_483_647) return `가격 ${garment.price}`;
  if (!kinds.includes(garment.kind)) return "종류를 알 수 없음";
  return sizeProblemOf(garment.sizes);
}

/** 말이 안 되는 치수. 없으면 null */
export function sizeProblemOf(sizes: SizeRow[]): string | null {
  for (const row of sizes) {
    for (const part of sizeParts) {
      const value = row[part];
      const max = lengths.includes(part) ? 180 : 100;
      if (value !== null && !(value >= 5 && value <= max)) return `${row.size} ${partNames[part]} ${value}cm`;
    }
  }
  return null;
}

/**
 * 옷 한 벌을 넣거나, 이미 있으면 바뀐 때만 고친다. 고쳤으면 true. 글이 그대로면 있던 뜻을 그대로 쓴다.
 * 사람이 넣은 옷은 고치지 않는다. 바뀐 상품을 옮기는 사이에 사람이 같은 옷을 넣을 수 있어서, 고칠 때 한 번에 본다.
 */
export async function put(db: Db, g: Garment, meaning: number[] | null, fromShop: boolean): Promise<boolean> {
  const { rows } = await db.query(
    `insert into search_products as old (id, name, brand, target, price, material, kind, type, colors, description, sold_out, color_names, facts, sizes, words, meaning, from_shop)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9::text[], $10, $11, $12::text[], $13::text::jsonb, $14::text::jsonb, array_to_tsvector(string_to_array($15, ' ')), $16::vector, $17)
     on conflict (id) do update set name = excluded.name, brand = excluded.brand, target = excluded.target, price = excluded.price, material = excluded.material, kind = excluded.kind, type = excluded.type, colors = excluded.colors, description = excluded.description, sold_out = excluded.sold_out, color_names = excluded.color_names, facts = excluded.facts, sizes = excluded.sizes, words = excluded.words,
       meaning = coalesce(excluded.meaning, case when (old.name, old.type, old.target, old.description, old.material, old.brand) is not distinct from (excluded.name, excluded.type, excluded.target, excluded.description, excluded.material, excluded.brand) then old.meaning end)
     where old.from_shop and (old.name, old.brand, old.target, old.price, old.material, old.kind, old.type, old.colors, old.description, old.sold_out, old.color_names, old.facts, old.sizes) is distinct from (excluded.name, excluded.brand, excluded.target, excluded.price, excluded.material, excluded.kind, excluded.type, excluded.colors, excluded.description, excluded.sold_out, excluded.color_names, excluded.facts, excluded.sizes)
     returning id`,
    [g.id, g.name, g.brand, g.target, g.price, g.material, g.kind, g.type, g.colors, g.description, g.soldOut, g.colorNames, JSON.stringify(g.facts), JSON.stringify(g.sizes),
      [...new Set(tokens(textOf(g)))].join(" "), meaning && `[${meaning.join(",")}]`, fromShop]);
  return rows.length > 0;
}

/** 표를 새로 만들고 옷을 넣는다. 한 트랜잭션이라 db는 연결 하나여야 하고, 실패하면 앞의 옷이 남는다. */
export async function load(db: Db, embed: Embed | null, garments: Garment[]): Promise<{ loaded: number; rejected: { id: string; reason: string }[] }> {
  const accepted: Garment[] = [];
  const rejected: { id: string; reason: string }[] = [];
  const ids = new Set<string>();
  for (const garment of garments) {
    const reason = problemOf(garment) ?? (ids.has(garment.id) ? "번호가 겹침" : null);
    if (reason) rejected.push({ id: garment.id, reason });
    else { accepted.push(garment); ids.add(garment.id); }
  }
  // 넣을 옷이 하나도 없으면 있던 옷을 지우지 않는다.
  if (accepted.length === 0) return { loaded: 0, rejected };

  const meanings: number[][] = [];
  if (embed) for (let at = 0; at < accepted.length; at += BATCH) meanings.push(...(await embed(accepted.slice(at, at + BATCH).map(textOf))));

  // PGlite의 query는 한 번에 한 문장만 받는다.
  const schema = readFileSync(new URL("../../sql/schema.sql", import.meta.url), "utf8").replace(/--.*$/gm, "").split(";").filter((one) => one.trim());
  await db.query("begin");
  try {
    for (const statement of schema) await db.query(statement);
    // shortcut: 한 벌씩 넣는다. 수만 벌이 되어 느리면 묶어서 넣는다.
    for (const [at, garment] of accepted.entries()) await put(db, garment, meanings[at] ?? null, false);
    await db.query("analyze search_products");
    await db.query("commit");
  } catch (error) {
    await db.query("rollback");
    throw error;
  }
  return { loaded: accepted.length, rejected };
}
