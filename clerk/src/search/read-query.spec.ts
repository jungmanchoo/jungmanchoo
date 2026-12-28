import { describe, expect, it } from "vitest";
import { readConditions, types } from "./conditions.js";
import { readQuery } from "./read-query.js";

describe("readQuery", () => {
  it.each([
    ["3만원대 바지", { minPrice: 30000, maxPrice: 39999, kinds: ["pants"] }],
    ["5만 원 이하 니트", { maxPrice: 50000, types: ["니트"] }],
    ["10만원대 코트", { minPrice: 100_000, maxPrice: 199_999, types: ["코트"] }],
    ["15만원대 코트", { minPrice: 150_000, maxPrice: 159_999, types: ["코트"] }],
    ["3천원대 바지", { minPrice: 3_000, maxPrice: 3_999, kinds: ["pants"] }],
    ["3만원 이상 5만원 이하 바지", { minPrice: 30_000, maxPrice: 50_000, kinds: ["pants"] }],
    ["이거 5만원인데 3만원 이하로 바지 없어요?", { maxPrice: 30_000, kinds: ["pants"] }],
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
    })).toEqual({ conditions: { types: ["슬랙스"], notColors: ["black"], maxPrice: 50000, season: "winter" }, rest: "가".repeat(200) });
  });

  it("하나만 고르는 칸은 하나짜리 목록으로 적어도 받는다", () => {
    expect(readConditions({ target: ["키즈"], season: ["winter"] }).conditions).toEqual({ target: "키즈", season: "winter" });
    // 둘을 적으면 어느 쪽인지 알 수 없다.
    expect(readConditions({ target: ["남성", "여성"], season: [] }).conditions).toEqual({});
  });

  it("아래 가격이 위 가격보다 크면 둘 다 뺀다", () => {
    expect(readConditions({ minPrice: 50000, maxPrice: 30000 })).toEqual({ conditions: {}, rest: "" });
  });

  it("옷에 붙지 않거나 뜻이 넓은 종류는 고를 수 없다", () => {
    for (const type of ["플리츠스커트", "바지", "재킷", "스커트"]) expect(types).not.toContain(type);
    expect(readConditions({ kinds: ["outer"], types: ["재킷"] }).conditions).toEqual({ kinds: ["outer"] });
    expect(readConditions({ types: ["스커트"] }).conditions).toEqual({ kinds: ["skirt"] });
    expect(readConditions({ types: ["블레이저"] }).conditions).toEqual({ kinds: ["outer"] });
  });

  it("종류 목록", () => {
    expect(types).toContain("슬랙스");
    expect(types.filter((type) => type === "티셔츠")).toEqual([]);
  });
});
