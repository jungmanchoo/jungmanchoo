import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import { describe, expect, it } from "vitest";
import type { Garment } from "../garment.js";
import { load } from "./load.js";
import { loadInto, toShop, type ShopProduct } from "./shop.js";

const garment = (id: string, over: Partial<Garment> = {}): Garment => ({
  id, name: "바지", brand: "가게", target: "유니섹스", price: 30000, kind: "pants", type: "", colors: [], colorNames: [],
  material: "", description: "", soldOut: false, facts: {}, sizes: [], ...over,
});
const uuid = (n: number) => `00000000-0000-7000-8000-00000000000${n}`;
const product = (n: number, source: string | null, over: Partial<ShopProduct> = {}): ShopProduct => {
  const [sourceMall = null, sourceProductId = null] = source?.split(":") ?? [];
  return { id: uuid(n), sourceMall, sourceProductId, salePrice: 25000, status: "selling", ...over };
};
const embed = async (texts: string[]) => texts.map(() => new Array<number>(1024).fill(1));

describe("toShop", () => {
  it("파는 상품만 쇼핑몰의 번호, 값, 상태로 바꾸고 나머지는 까닭과 함께 알린다", () => {
    const crawled = [garment("a:1", { soldOut: true }), garment("b:1", { price: 99000 }), garment("a:2"), garment("a:3")];
    const products = [product(1, "a:1"), product(2, "b:1", { salePrice: 12000 }), product(3, "a:2", { status: "review" }), product(4, "a:9"), product(5, null), product(6, null, { status: "fix" })];

    expect(toShop(crawled, products)).toEqual({
      garments: [{ ...crawled[0], id: uuid(1), price: 25000, soldOut: false }, { ...crawled[1], id: uuid(2), price: 12000 }],
      left: [{ id: "a:2", reason: "쇼핑몰에서 팔지 않음 (review)" }, { id: "a:3", reason: "쇼핑몰에 없는 옷" }],
      missing: [{ id: uuid(4), reason: "크롤링한 옷이 없음 (a:9)" }, { id: uuid(5), reason: "원래 쇼핑몰과 상품 번호가 없음" }],
    });
  });
});

describe("loadInto", () => {
  it("막을 때는 있던 표를 그대로 두고, --shop은 쇼핑몰의 번호로 넣는다", async () => {
    const db = await PGlite.create({ extensions: { vector } });
    const ids = async () => (await db.query<{ id: string }>("select id from search_products order by id")).rows.map(({ id }) => id);
    await load(db, null, [garment("before")]);

    // 상품 표가 없으면 읽을 수 없다.
    await expect(loadInto(db, embed, [garment("a:1")], true)).rejects.toThrow("public.products");
    expect(await ids()).toEqual(["before"]);

    await db.query("create table products (id uuid primary key, source_mall text, source_product_id text, sale_price integer not null, status text not null)");
    await db.query("insert into products values ($1, 'a', '1', 12000, 'selling')", [uuid(1)]);
    await expect(loadInto(db, null, [garment("a:1")], false)).rejects.toThrow("--shop");
    await expect(loadInto(db, null, [garment("a:1")], true)).rejects.toThrow("EMBED_API_KEY");
    expect(await ids()).toEqual(["before"]);

    expect(await loadInto(db, embed, [garment("a:1"), garment("a:2")], true))
      .toEqual({ loaded: 1, rejected: [], left: [{ id: "a:2", reason: "쇼핑몰에 없는 옷" }], missing: [] });
    expect(await ids()).toEqual([uuid(1)]);
    await db.close();
  });
});
