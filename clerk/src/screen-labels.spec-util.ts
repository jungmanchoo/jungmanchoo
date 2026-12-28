import { fileURLToPath } from "node:url";
import type { Kind } from "./garment.js";

type Screen = {
  screenQuestions(path: string, kind: Kind | null, canFit: boolean, hasCart?: boolean): string[];
  productQuestions(kind: Kind): string[];
};

export const productKinds: Kind[] = ["pants", "skirt", "top", "outer", "dress"];

/** 화면이 보여 줄 수 있는 모든 질문. 경로를 글자 그대로 쓰면 tsc가 rootDir 밖의 파일이라고 막는다. */
export async function screenLabels() {
  const file = fileURLToPath(new URL("../../web/src/features/clerk/screen-questions.ts", import.meta.url));
  const { screenQuestions, productQuestions } = (await import(file)) as Screen;
  const onLists = ["/", "/list", "/products/slacks"].flatMap((path) =>
    [null, ...productKinds].flatMap((kind) => [true, false].flatMap((canFit) => screenQuestions(path, kind, canFit)))).concat(screenQuestions("/cart", null, true, true));
  const onProducts = productKinds.flatMap(productQuestions);
  return { labels: new Set([...onLists, ...onProducts]), onLists: new Set(onLists), productQuestions };
}
