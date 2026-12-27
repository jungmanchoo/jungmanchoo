import { expect, test } from "vitest";
import { familyOfColor } from "./color-family.js";

/** 판매자 화면에서 고르는 색 전부. web의 seller/sample-seller-data.ts와 같은 값이다. */
const sellerColors = [
  ["검정", "#33312e", "black"], ["아이보리", "#f3ead8", "white"], ["베이지", "#d8bd95", "beige"], ["남색", "#34456b", "navy"], ["회색", "#a5a5a3", "gray"],
  ["하늘", "#a9cbe6", "blue"], ["분홍", "#eab6bf", "pink"], ["갈색", "#8a5f42", "brown"], ["초록", "#6d8461", "green"],
] as const;

test.each(sellerColors)("판매자 화면에서 고른 %s은 이름의 색으로 간다", (name, hex, family) => {
  expect(familyOfColor({ name, hex })).toBe(family);
});
