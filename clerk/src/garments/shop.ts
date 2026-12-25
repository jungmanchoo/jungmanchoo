import type { Db } from "../db.js";
import type { Garment } from "../garment.js";
import type { Embed } from "../llm.js";
import { load } from "./load.js";

/* 크롤링한 옷을 쇼핑몰의 상품 번호(UUID)로 바꿔 넣는다. */

export type ShopProduct = { id: string; sourceMall: string | null; sourceProductId: string | null; salePrice: number; status: string };
type Left = { id: string; reason: string };

/** 팔고 있는 상품과 짝이 맞는 옷만 남긴다. left는 뺀 옷, missing은 팔고 있는데 크롤링한 옷이 없는 상품이다. */
export function toShop(garments: Garment[], products: ShopProduct[]): { garments: Garment[]; left: Left[]; missing: Left[] } {
  const bySource = new Map<string, ShopProduct>(products.flatMap((p) => (p.sourceMall && p.sourceProductId ? [[`${p.sourceMall}:${p.sourceProductId}`, p] as const] : [])));
  const mapped: Garment[] = [];
  const left: Left[] = [];
  const found = new Set<string>();
  for (const garment of garments) {
    const product = bySource.get(garment.id);
    if (!product) left.push({ id: garment.id, reason: "쇼핑몰에 없는 옷" });
    else if (product.status !== "selling") left.push({ id: garment.id, reason: `쇼핑몰에서 팔지 않음 (${product.status})` });
    else {
      // 품절인지는 크롤링 때의 값이 아니라 쇼핑몰의 상태를 따른다.
      mapped.push({ ...garment, id: product.id, price: product.salePrice, soldOut: false });
      found.add(product.id);
    }
  }
  const missing = products.filter((p) => p.status === "selling" && !found.has(p.id)).map((p) => ({
    id: p.id, reason: p.sourceMall && p.sourceProductId ? `크롤링한 옷이 없음 (${p.sourceMall}:${p.sourceProductId})` : "원래 쇼핑몰과 상품 번호가 없음",
  }));
  return { garments: mapped, left, missing };
}

async function readProducts(db: Db): Promise<ShopProduct[]> {
  try {
    const { rows } = await db.query(`select id, source_mall as "sourceMall", source_product_id as "sourceProductId", sale_price as "salePrice", status from public.products`);
    return rows;
  } catch (error) {
    throw new Error(`쇼핑몰의 상품 표(public.products)를 읽을 수 없어 넣지 않습니다: ${error instanceof Error ? error.message : error}`, { cause: error });
  }
}

/** 옷을 넣어도 되는 DB인지 먼저 보고 넣는다. load는 표를 지우고 새로 만들기 때문에, 막을 때는 그 전에 멈춘다. */
export async function loadInto(db: Db, embed: Embed | null, garments: Garment[], shop: boolean): Promise<Awaited<ReturnType<typeof load>> & { left: Left[]; missing: Left[] }> {
  if (!shop) {
    const { rows } = await db.query("select to_regclass('public.products') is not null as shared");
    if (rows[0].shared) throw new Error("쇼핑몰의 상품 표가 있는 DB입니다. 예시 옷이나 크롤링 번호가 함께 쓰는 옷 표를 덮어쓰지 않게 --shop으로 넣어야 합니다.");
    return { ...(await load(db, embed, garments)), left: [], missing: [] };
  }
  if (!embed) throw new Error("EMBED_API_KEY가 비어 있어 넣지 않습니다. 뜻 숫자 없이 넣으면 뜻으로 찾기가 아무것도 찾지 못합니다.");
  const { garments: mapped, left, missing } = toShop(garments, await readProducts(db));
  return { ...(await load(db, embed, mapped)), left, missing };
}
