// 옷에 어울리는 장소와 동작을 고르는 규칙을 본다. 상품은 지어낸 것이다.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

// scene.ts는 옆 파일을 확장자 없이 부른다. node가 찾게 .ts를 붙인다.
registerHooks({ resolve: (name, context, next) => next(name === "./product-scenes" ? `${name}.ts` : name, context) });
const { productRooms } = await import("../src/features/fit/product-scenes.ts");
const { isFor, pickScene, rooms, sceneOf } = await import("../src/features/fit/scene.ts");

const item = (name) => ({ brand: "연습", name });

test("어울리는 곳을 못 찾은 옷은 야외에서 걷지만 추천은 아니다", () => {
  assert.deepEqual(pickScene([item("와이드 청바지")], []), { room: "out", act: "walk", isDefault: true });
});
test("어울리는 곳을 찾은 옷은 추천이다", () => {
  assert.deepEqual(pickScene([item("골프 팬츠")], []), { room: "golf", act: "golf" });
  assert.deepEqual(pickScene([item("와이드 청바지")], [item("테니스 스커트")]), { room: "tennis", act: "tennis" });
});
test("분류해 둔 상품은 이름보다 분류를 따른다", () => {
  // 이름에는 치노가 있지만 옆줄이 있어서 출근복으로 분류하지 않은 바지
  const striped = { id: "01a2ac12-2ab7-7127-9c4e-085b5c3eea91", brand: "연습", name: "치노 팬츠" };
  assert.equal(sceneOf(striped).room, "out");
  assert.equal(isFor(striped, "office"), false);
  assert.equal(sceneOf({ ...striped, id: "없는 번호" }).room, "office");
});
test("분류에 적은 장소는 모두 있는 장소다", () => {
  for (const own of Object.values(productRooms)) { assert.ok(own.length > 0); for (const room of own) assert.ok(room in rooms, room); }
});
