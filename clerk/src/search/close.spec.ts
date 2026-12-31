import { expect, test } from "vitest";
import { samples } from "../app.spec-util.js";
import type { Garment } from "../garment.js";
import { closeTo, widen } from "./close.js";
import { onlyKind } from "./own-words.js";

const wear = (id: string, given: Partial<Garment>): Garment => ({ ...samples[0]!, id, name: id, type: "니트", material: "면 100%", description: "", ...given });
const near = (...ids: string[]) => ids.map((id, at) => ({ id, score: 0.9 - at / 10 }));

test("말한 것이 적힌 옷이 있으면 비슷하기만 한 옷은 뺀다", () => {
  const rack = [wear("crew", { name: "크루넥 니트" }), wear("henley", { name: "henley neck knit" }), wear("zip", { name: "zip up knit" })];
  expect(closeTo("헨리넥", rack, near("henley", "crew", "zip"), "헨리넥")).toEqual(["henley"]);
  // 이름에 없어도 뜻이 더 가까운 옷은 남긴다.
  expect(closeTo("헨리넥", rack, near("crew", "henley", "zip"), "헨리넥")).toEqual(["crew", "henley"]);
});

test("적힌 옷이 하나도 없거나 옷 종류만 말했으면 거르지 않는다", () => {
  const rack = [wear("a", {}), wear("b", {})];
  expect(closeTo("골덴", rack, near("a", "b"), "골덴")).toBeNull();
  expect(closeTo("니트", rack, near("a", "b"), "니트")).toBeNull();
  expect(closeTo("", rack, near("a", "b"), "")).toBeNull();
});

test("손님이 쓰는 다른 이름도 상품에 쓰는 말로 찾는다", () => {
  const rack = [wear("cord", { name: "corduroy double knee pants", type: "바지" }), wear("denim", { name: "데님 팬츠", type: "청바지" })];
  for (const said of ["골덴", "코듀로이 바지", "고르덴 팬츠"]) expect(closeTo(said, rack, near("denim", "cord"), said), said).toEqual(expect.arrayContaining(["cord"]));
  expect(widen("골덴 바지")).toContain("corduroy");
});

test("AI가 덧붙인 말만 적힌 옷이 있으면 거르지 않는다", () => {
  const rack = [wear("lined", { name: "fleece lined jumper" }), wear("fur", { name: "shaggy fur jumper" })];
  expect(closeTo("뽀글이, fleece", rack, near("fur", "lined"), "뽀글이 자켓")).toBeNull();
  expect(closeTo("뽀글이, fleece", rack, near("fur", "lined"), "후리스 자켓")).toEqual(["lined", "fur"]);
});

test("한 글자와 영어는 낱말의 첫머리에서만 찾는다", () => {
  const rack = [wear("winter", { description: "한겨울에 어울림" }), wear("wool", { material: "울 80%" }), wear("shaped", { name: "stripeless tee" })];
  expect(closeTo("울", rack, [], "울")).toEqual(["wool"]);
  expect(closeTo("check", rack, [], "check")).toBeNull();
});

test("옷 종류를 붙여 말하면 뒤의 것이 찾는 옷이다", () => {
  expect(onlyKind("패딩바지 있나요")).toEqual(["pants"]);
  expect(onlyKind("니트 원피스")).toEqual(["dress"]);
  expect(onlyKind("코트나 바지 보여 줘")).toBeUndefined();
  expect(onlyKind("편한 거 보여 줘")).toBeUndefined();
});
