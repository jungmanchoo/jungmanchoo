import { readFile } from "node:fs/promises";
import { expect, test } from "vitest";

test("화면과 서버가 같은 검색어 표를 쓴다", async () => {
  const [api, web] = await Promise.all(["./search-words.ts", "../../../web/src/features/catalog/search-words.ts"].map((path) => readFile(new URL(path, import.meta.url), "utf8")));
  expect(api).toBe(web);
});
