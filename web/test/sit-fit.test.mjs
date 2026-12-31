// 앉았을 때를 알려 주는 말과 숫자를 본다
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import test from "node:test";

// sit-fit.ts는 옆 파일을 확장자 없이 부른다. node가 찾게 .ts를 붙인다.
registerHooks({ resolve: (name, context, next) => next(/^\.\/fit-(rules|words)$/.test(name) ? `${name}.ts` : name, context) });
const { SIT_GROWS_CM, sitAdvice, tightestSeat } = await import("../src/features/fit/sit-fit.ts");

const body = { heightCm: 170, chestGirthCm: 90, waistGirthCm: 75, hipGirthCm: 95, shoulderCm: 40, inseamCm: 75 };
const pants = (size, waist, hip, more) => ({ kind: "pants", size, estimated: [], waistFlatCm: (75 + waist) / 2, hipFlatCm: hip === null ? null : (95 + hip) / 2, thighFlatCm: null, hemFlatCm: null, frontRiseCm: null, backRiseCm: null, inseamCm: 75, lengthCm: 100, ...more });
const product = (sizes, more) => ({ name: "슬랙스", fabric: "폴리에스터 100%", note: "", kind: "pants", sizes, ...more });
const say = (sizes, more) => sitAdvice(body, product(sizes, more), sizes[0], "relaxed");

test("3D 화면의 앉기와 같은 숫자를 쓴다", () => {
  const page = readFileSync(new URL("../public/fitting/webcam_tryon.html", import.meta.url), "utf8");
  const [, waist, hip] = page.match(/const SIT=\{waist:\[([\d.]+),[\d.]+\],hip:\[([\d.]+),/);
  assert.deepEqual(SIT_GROWS_CM, { waist: Number(waist), hip: Number(hip) });
});
test("서면 맞고 앉으면 모자라면, 앉아도 맞는 사이즈를 함께 알린다", () => {
  assert.equal(say([pants("M", 3, 2), pants("L", 6, 7)]), "앉으면 엉덩이가 3cm쯤 모자라서 조일 수 있어요. 오래 앉는 날에는 L도 비교해 보세요.");
});
test("서 있을 때 흘러내리는 큰 사이즈는 권하지 않는다", () => {
  assert.equal(say([pants("M", 3, 2), pants("L", 9, 9)]), "앉으면 엉덩이가 3cm쯤 모자라서 조일 수 있어요.");
});
test("앉아도 남으면 조이지 않는다고 한다. 서 있을 때 딱 맞는 옷에도 나오므로 여유가 있다고 하지 않는다", () => assert.equal(say([pants("M", 3, 7)]), "앉아도 허리와 엉덩이가 조이지 않아요."));
test("허리와 엉덩이가 둘 다 모자라면 둘 다 말한다", () => {
  assert.equal(say([pants("M", -0.5, 2)]), "앉으면 허리가 2cm쯤, 엉덩이가 3cm쯤 모자라서 조일 수 있어요.");
});
test("거의 남지 않으면 딱 맞는다고 한다", () => assert.equal(say([pants("M", 4, 5)]), "앉으면 엉덩이가 딱 맞아요."));
test("늘어나는 소재면 덜할 수 있다고 덧붙이고, 신축성이 없다고 적힌 옷에는 붙이지 않는다", () => {
  assert.match(say([pants("M", 3, 2)], { fabric: "면 97%, 폴리우레탄 3%" }), /늘어나는 소재라 덜할 수 있어요/);
  assert.match(say([pants("M", 3, 2)], { note: "안감 없음, 신축성 있음" }), /늘어나는 소재라 덜할 수 있어요/);
  assert.match(say([pants("M", 3, 2)], { note: "신축성 있고 비치지 않는 바지" }), /덜할/);
  for (const note of ["신축성 없음", "신축성이 거의 없음", "비신축성 원단", "신축성: 낮음", "신축성이 좋지 않아요"]) assert.doesNotMatch(say([pants("M", 3, 2)], { note }), /덜할/, note);
  assert.doesNotMatch(say([pants("M", 3, 2)], { fabric: "겉감 면 100%, 안감 폴리에스터 95%, 폴리우레탄 5%" }), /덜할/);
});
test("고무줄 허리는 허리만 모자랄 때 말한다", () => {
  assert.match(say([pants("M", 0, 8)], { name: "밴딩 슬랙스" }), /허리가 2cm쯤 모자라서 조일 수 있어요\. 허리가 고무줄이라 덜할 수 있어요/);
  assert.doesNotMatch(say([pants("M", 3, 2)], { name: "밴딩 슬랙스" }), /덜할/);
  assert.doesNotMatch(say([pants("M", 0, 2)], { name: "밴딩 슬랙스" }), /덜할/);
  for (const note of ["밑단 고무줄", "허리 밴딩 없음"]) assert.doesNotMatch(say([pants("M", 0, 8)], { note }), /덜할/, note);
});
test("모르는 치수가 있거나 하의가 아니면 말하지 않는다", () => {
  assert.equal(say([pants("M", 3, null)]), null);
  assert.equal(tightestSeat(body, { kind: "top", size: "M", estimated: [], chestFlatCm: 50, shoulderCm: null, sleeveCm: null, lengthCm: null }), null);
});
test("서 있을 때부터 못 입는 사이즈에는 말하지 않는다", () => assert.equal(say([pants("S", -3, 0)]), null));
test("추정한 치수면 추정했다고 적는다", () => assert.match(say([pants("M", 4, 8, { estimated: ["hipFlatCm"] })]), /^추정한 치수로는 /));
test("밑위가 짧으면 허리선이 어디에 오는지 말한다", () => {
  assert.equal(say([pants("M", 3, 7, { frontRiseCm: 25 })]), "앉아도 허리와 엉덩이가 조이지 않아요. 밑위가 짧아서 허리선이 허리보다 6cm쯤 아래에 오고, 앉으면 뒤쪽이 더 내려갈 수 있어요.");
  assert.doesNotMatch(say([pants("M", 3, 7, { frontRiseCm: 28 })]), /밑위/);
  assert.doesNotMatch(say([pants("M", 3, 7, { frontRiseCm: 25, estimated: ["frontRiseCm"] })]), /밑위/);
});
test("뒤밑위가 앞밑위보다 조금만 길면 앉을 때 뒤가 내려갈 수 있다고 한다", () => {
  assert.match(say([pants("M", 3, 7, { frontRiseCm: 31, backRiseCm: 37 })]), /뒤밑위가 짧은 편이라/);
  assert.doesNotMatch(say([pants("M", 3, 7, { frontRiseCm: 31, backRiseCm: 41 })]), /뒤밑위/);
});
test("엉덩이 치수가 없어도 밑위는 말하고, 조이는지는 말하지 않는다", () => {
  assert.equal(say([pants("M", 3, 7, { hipFlatCm: null, frontRiseCm: 25 })]), "밑위가 짧아서 허리선이 허리보다 6cm쯤 아래에 오고, 앉으면 뒤쪽이 더 내려갈 수 있어요.");
  assert.equal(say([pants("M", 3, 7, { hipFlatCm: null, frontRiseCm: 31 })]), null);
});
