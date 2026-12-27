import { readFile } from "node:fs/promises";
import { expect, test } from "vitest";
import { findOddCells } from "./odd-values.js";

const rows = (...values: (number | null)[]) => values.map((waist, index) => ({ size: ["S", "M", "L", "XL"][index], values: { waist } }));

test("소수점을 빠뜨린 값에는 고칠 값을 권한다", () => {
  expect(findOddCells(rows(35, 37, 390), ["waist"], [])).toEqual([{ size: "L", key: "waist", value: 390, nearSize: "M", nearValue: 37, fix: 39 }]);
});
test("견줄 사이즈가 없거나 조금씩 커지는 치수는 묻지 않는다", () => {
  expect(findOddCells(rows(35), ["waist"], [])).toEqual([]);
  expect(findOddCells(rows(35, null), ["waist"], [])).toEqual([]);
  expect(findOddCells(rows(30, 34, 39, 45), ["waist"], [])).toEqual([]);
});
test("맞다고 한 값과는 견주지 않아서 나머지를 다시 묻지 않는다", () => {
  expect(findOddCells(rows(35, 60), ["waist"], []).map(({ size }) => size)).toEqual(["S", "M"]);
  expect(findOddCells(rows(35, 60), ["waist"], ["M.waist"])).toEqual([]);
});
test("화면과 서버가 같은 식을 쓴다", async () => {
  // 첫 줄에는 서로의 위치가 적혀 있어서 뺀다.
  const [api, web] = await Promise.all(["./odd-values.ts", "../../../web/src/features/seller/odd-values.ts"].map(async (path) => (await readFile(new URL(path, import.meta.url), "utf8")).split("\n").slice(1).join("\n")));
  expect(api).toBe(web);
});
