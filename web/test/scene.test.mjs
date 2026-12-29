// 옷에 어울리는 장소와 동작을 고르는 규칙을 본다. 상품은 지어낸 것이다.
import assert from "node:assert/strict";
import test from "node:test";
import { pickScene } from "../src/features/fit/scene.ts";

const item = (name) => ({ brand: "연습", name });

test("어울리는 곳을 못 찾은 옷은 야외에서 걷지만 추천은 아니다", () => {
  assert.deepEqual(pickScene([item("와이드 청바지")], []), { room: "out", act: "walk", isDefault: true });
});
test("어울리는 곳을 찾은 옷은 추천이다", () => {
  assert.deepEqual(pickScene([item("골프 팬츠")], []), { room: "golf", act: "golf" });
  assert.deepEqual(pickScene([item("와이드 청바지")], [item("테니스 스커트")]), { room: "tennis", act: "tennis" });
});
