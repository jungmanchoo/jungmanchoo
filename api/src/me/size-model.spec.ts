import { readFile } from "node:fs/promises";
import { expect, test } from "vitest";
import { guessCm, type GuessedPart } from "./size-model.js";

const read = (path: string) => readFile(new URL(`../../../${path}`, import.meta.url), "utf8");
type Model = { intercept: number; coef: number[] };

test("짐작하는 식이 체형 분석 서버, 화면과 같다", async () => {
  const mine = await read("api/src/me/size-model.ts");
  expect(await read("web/src/features/fit/size-model.ts")).toBe(mine);
  const { models } = JSON.parse(await read("body-3d/size_model.json")) as { models: Record<string, Model> };
  const { info } = JSON.parse(await read("body-3d/shoulder_model.json")) as { info: Model };
  const theirs: Record<GuessedPart, Model> = { shoulderCm: info, chestGirthCm: models.bust, waistGirthCm: models.waist, hipGirthCm: models.hips };
  for (const [part, { intercept, coef }] of Object.entries(theirs)) {
    expect(mine).toContain(`${part}: [${[intercept, ...coef].join(", ")}]`);
  }
});

// body-3d/sizes.py의 size_girths와 shoulder로 계산한 값
test.each([
  [{ sex: "male", heightCm: 176, weightKg: 70, age: 27 } as const, [40.1, 93.4, 79.8, 95.1]],
  [{ sex: "female", heightCm: 162, weightKg: 54, age: 27 } as const, [35.2, 82.6, 71, 92.5]],
])("%j", (info, expected) => {
  const parts: GuessedPart[] = ["shoulderCm", "chestGirthCm", "waistGirthCm", "hipGirthCm"];
  expect(parts.map((part) => Math.round(guessCm(part, info) * 10) / 10)).toEqual(expected);
});
