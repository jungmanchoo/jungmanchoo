import type { ColorFamily } from "../generated/prisma/enums.js";

/** 판매자가 적은 색을 가장 가까운 묶음에 넣을 때 견주는 색. web의 catalog/color-family.ts와 같은 값이다. */
const nearby: [string, ColorFamily][] = [
  ["#1b1b1e", "black"], ["#3a3a3e", "black"], ["#6c6e74", "gray"], ["#c4c6ca", "gray"], ["#f4f4f1", "white"], ["#efe7d6", "white"], ["#cdb797", "beige"], ["#a87b51", "brown"], ["#79573f", "brown"],
  ["#6f2f3a", "red"], ["#94383f", "red"], ["#c8323c", "red"], ["#b7707a", "pink"], ["#efb6c2", "pink"], ["#7e8260", "khaki"], ["#4f5a3c", "khaki"], ["#b5cbe2", "blue"], ["#5a7699", "blue"], ["#33415f", "navy"], ["#36455f", "navy"], ["#e8c84a", "yellow"], ["#3f7d55", "green"], ["#7d5fa0", "purple"],
];
const parts = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
const distance = (a: string, b: string) => {
  const other = parts(b);
  return parts(a).reduce((sum, part, index) => sum + (part - other[index]) ** 2, 0);
};
export const familyOf = (hex: string) => nearby.reduce((best, item) => (distance(hex, item[0]) < distance(hex, best[0]) ? item : best))[1];
