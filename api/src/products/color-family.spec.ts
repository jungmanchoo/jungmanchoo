import { readFile } from "node:fs/promises";
import { expect, test } from "vitest";
import { familyOfColor } from "./color-family.js";

test("색 이름을 먼저 보고, 모르는 이름이면 색 값으로 정한다", () => {
  expect(familyOfColor({ name: "그레이", hex: "#7e8260" })).toBe("gray");
  expect(familyOfColor({ name: "올리브", hex: "#1b1b1e" })).toBe("khaki");
  expect(familyOfColor({ name: "이끼", hex: "#7e8260" })).toBe("khaki");
});
// 판매자 화면의 색 단추와 팀 서버의 옷에 있는 색이다. 색 값만 보면 베이지, 카키, 블랙이 된다.
test.each([["회색", "#a5a5a3", "gray"], ["초록", "#6d8461", "green"], ["차콜", "#161614", "gray"]])("%s은 색 값 %s가 아니라 이름대로 %s에 넣는다", (name, hex, family) => {
  expect(familyOfColor({ name, hex })).toBe(family);
});
test("화면과 서버가 같은 표와 식을 쓴다", async () => {
  // 첫 줄은 ColorFamily를 가져오는 곳이 서로 달라서 뺀다.
  const [api, web] = await Promise.all(["./color-family.ts", "../../../web/src/features/catalog/color-family.ts"].map(async (path) => (await readFile(new URL(path, import.meta.url), "utf8")).split("\n").slice(1).join("\n")));
  expect(api).toBe(web);
});
