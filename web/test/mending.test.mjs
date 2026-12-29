// 비교 화면의 수선을 손님의 치수로 재고, 고친 치수로 사이즈를 다시 고르는지 본다. 치수는 지어낸 것이다.
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

// mending.ts는 옆 파일을 확장자 없이 부른다. node가 찾게 .ts를 붙인다.
registerHooks({ resolve: (name, context, next) => next(name === "./fit-rules" ? `${name}.ts` : name, context) });
const { bestMended, mendNames, myFit, splitMend } = await import("../src/features/fit/mending.ts");

const body = { heightCm: 170, chestGirthCm: 90, waistGirthCm: 70, hipGirthCm: 100, shoulderCm: 40, inseamCm: 75, thighGirthCm: 55 };
const pants = (size, waist, hip, more) => ({ kind: "pants", size, estimated: [], waistFlatCm: waist / 2, hipFlatCm: hip / 2, inseamCm: 75, ...more });
// 엉덩이는 L이 맞지만 허리가 큰 손님
const product = { kind: "pants", sizes: [pants("M", 72, 101), pants("L", 79, 106)] };
const none = { waistCm: null, isOut: false };
const pick = (mends) => bestMended(body, product, "snug", ({ size }) => mends[size]);

test("허리를 줄이면 엉덩이가 맞는 사이즈를 권한다", () => {
  assert.equal(pick({ M: none, L: none }), "M");
  assert.equal(pick({ M: none, L: { waistCm: 70, isOut: false } }), "L");
});
test("늘려야 하는 사이즈와 고쳐도 못 입는 옷은 권하지 않는다", () => {
  assert.equal(pick({ M: none, L: { waistCm: 70, isOut: true } }), "M");
  assert.equal(pick({}), null);
  assert.equal(bestMended({ ...body, waistGirthCm: 130 }, product, "snug", () => none), null);
});
test("여유와 밑단은 손님의 몸으로 재고, 모르는 부위와 추정한 길이는 뺀다", () => {
  assert.deepEqual(myFit(body, pants("L", 79, 107, { inseamCm: 79 }), "snug"), { fit: { waist: { body: 70, ease: 9 }, hip: { body: 100, ease: 7 } }, hemCm: 4, hemLeftCm: 0 });
  assert.deepEqual(myFit(body, pants("L", 79, 0, { hipFlatCm: null, inseamCm: 79, estimated: ["inseamCm"] }), "snug"), { fit: { waist: { body: 70, ease: 9 } }, hemCm: 0, hemLeftCm: 0 });
});
test("밑단은 6cm까지만 줄이고, 그래도 긴 길이를 따로 알린다", () => {
  const { hemCm, hemLeftCm } = myFit(body, pants("L", 79, 107, { inseamCm: 84 }), "snug");
  assert.deepEqual([hemCm, hemLeftCm], [6, 3]);
  assert.deepEqual(splitMend("허리 줄임 2cm, 바지 기장 줄임 6cm (그래도 3cm 길어요)", "pants"), { hemCutCm: 6, mend: "허리 줄임 2cm" });
});
test("주소에는 줄인 길이를 적지 않는다", () => {
  assert.equal(mendNames("허리 줄임 2.4cm, 바지 기장 줄임 3cm"), "허리 줄임, 바지 기장 줄임");
});
