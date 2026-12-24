import { describe, expect, it } from "vitest";
import { readConditions, types } from "./conditions.js";
import { readQuery } from "./read-query.js";

describe("readQuery", () => {
  it.each([
    ["3만원대 바지", { minPrice: 30000, maxPrice: 39999, kinds: ["pants"] }],
    ["5만 원 이하 니트", { maxPrice: 50000, types: ["니트"] }],
    ["검은색 말고 슬랙스", { notColors: ["black"], types: ["슬랙스"] }],
  ])("%s", (text, conditions) => {
    expect(readQuery(text).conditions).toEqual(conditions);
  });
});

describe("readConditions", () => {
  it("정해 둔 값만 받는다", () => {
    expect(readConditions({
      kinds: ["pants", "shoes"], types: ["슬랙스", "갑옷"], colors: "black", notColors: ["black", "gold"], minPrice: -1, maxPrice: 49999.6,
      target: "외계인", season: "winter", rest: "가".repeat(300), among: ["x"],
    })).toEqual({ conditions: { kinds: ["pants"], types: ["슬랙스"], notColors: ["black"], maxPrice: 50000, season: "winter" }, rest: "가".repeat(200) });
  });

  it("아래 가격이 위 가격보다 크면 둘 다 뺀다", () => {
    expect(readConditions({ minPrice: 50000, maxPrice: 30000 })).toEqual({ conditions: {}, rest: "" });
  });

  it("종류 목록", () => {
    expect(types).toContain("슬랙스");
    expect(types.filter((type) => type === "티셔츠")).toEqual([]);
  });
});
