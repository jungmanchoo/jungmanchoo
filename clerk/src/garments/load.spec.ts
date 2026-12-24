import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import { describe, expect, it } from "vitest";
import type { Db } from "../db.js";
import type { Garment, SizeRow } from "../garment.js";
import { load, problemOf } from "./load.js";

const size = (over: Partial<SizeRow>): SizeRow => ({
  size: "S", inseamIsEstimate: false, waistFlatCm: 40, hipFlatCm: null, hemFlatCm: null, inseamCm: 80, shoulderCm: null, chestFlatCm: null, lengthCm: null, sleeveCm: null, ...over,
});
const garment = (id: string, over: Partial<Garment> = {}): Garment => ({
  id, name: "바지", brand: "가게", target: "유니섹스", price: 30000, kind: "pants", type: "", colors: [], colorNames: [],
  material: "", description: "", soldOut: false, facts: {}, sizes: [size({})], ...over,
});

describe("problemOf", () => {
  it.each([
    [garment(""), "번호가 비어 있음"],
    [garment("x", { name: " " }), "이름이 비어 있음"],
    [garment("x", { price: 0 }), "가격 0"],
    [garment("x", { price: 100.5 }), "가격 100.5"],
    [garment("x", { price: 3_000_000_000 }), "가격 3000000000"],
    [garment("x", { kind: "" as Garment["kind"] }), "종류를 알 수 없음"],
    [garment("x", { sizes: [size({ waistFlatCm: 390 })] }), "S 허리 단면 390cm"],
    [garment("x", { sizes: [size({ hipFlatCm: 4 })] }), "S 엉덩이 단면 4cm"],
    [garment("x", { sizes: [size({ inseamCm: 181 })] }), "S 안쪽 길이 181cm"],
    [garment("x", { sizes: [size({ sleeveCm: Number.NaN })] }), "S 소매 길이 NaNcm"],
    [garment("x", { sizes: [size({ waistFlatCm: 5, inseamCm: 180 })] }), null],
  ])("%#", (one, reason) => {
    expect(problemOf(one)).toBe(reason);
  });
});

describe("load", () => {
  it("틀린 옷은 까닭과 함께 빼고 나머지를 넣으며, 실패하면 앞의 옷이 남는다", async () => {
    const db = await PGlite.create({ extensions: { vector } });
    const count = async () => (await db.query<{ id: string }>("select id from search_products order by id")).rows.map(({ id }) => id);

    expect(await load(db, null, [garment("a"), garment("a"), garment("b", { price: 0 })]))
      .toEqual({ loaded: 1, rejected: [{ id: "a", reason: "번호가 겹침" }, { id: "b", reason: "가격 0" }] });
    expect(await count()).toEqual(["a"]);

    // 모두 틀리면 지우지 않는다.
    expect((await load(db, null, [garment("c", { price: 0 })])).loaded).toBe(0);
    expect(await count()).toEqual(["a"]);

    // 표를 새로 만든 뒤 두 번째 옷에서 실패
    let inserts = 0;
    const breaking: Db = { query: async (sql, values) => { if (sql.startsWith("insert") && ++inserts === 2) throw new Error("끊김"); return db.query(sql, values); } };
    await expect(load(breaking, null, [garment("c"), garment("d")])).rejects.toThrow("끊김");
    expect(await count()).toEqual(["a"]);

    await expect(load(db, async () => { throw new Error("임베딩 실패"); }, [garment("c")])).rejects.toThrow("임베딩 실패");
    expect(await count()).toEqual(["a"]);
    await db.close();
  });

  it("32개씩 나눠 뜻 숫자를 만든다", async () => {
    const db = await PGlite.create({ extensions: { vector } });
    const sent: number[] = [];
    await load(db, async (texts) => { sent.push(texts.length); return texts.map(() => new Array<number>(1024).fill(1)); }, Array.from({ length: 40 }, (_, at) => garment(`g${at}`)));
    expect(sent).toEqual([32, 8]);
    await db.close();
  });
});
