import { readFile } from "node:fs/promises";
import { expect, test } from "vitest";
import { familyOfColor } from "./color-family.js";

test("색 이름을 먼저 보고, 모르는 이름이면 색 값으로 정한다", () => {
  expect(familyOfColor({ name: "그레이", hex: "#7e8260" })).toBe("gray");
  expect(familyOfColor({ name: "올리브", hex: "#1b1b1e" })).toBe("khaki");
  expect(familyOfColor({ name: "이끼", hex: "#7e8260" })).toBe("khaki");
});
test("화면과 서버가 같은 표와 식을 쓴다", async () => {
  // 첫 줄은 ColorFamily를 가져오는 곳이 서로 달라서 뺀다.
  const [api, web] = await Promise.all(["./color-family.ts", "../../../web/src/features/catalog/color-family.ts"].map(async (path) => (await readFile(new URL(path, import.meta.url), "utf8")).split("\n").slice(1).join("\n")));
  expect(api).toBe(web);
});
