// 추구미를 나누는 낱말 규칙과 한 벌 맞추기를 본다. 옷 이름은 지어낸 것이다.
import assert from "node:assert/strict";
import test from "node:test";
import { makeLooks, mostPicked, tastesOf } from "../src/features/today/looks.ts";

const of = (name, family = "black", detail = "plain") => tastesOf({ name, detail }, family);
let count = 0;
const piece = (slot, name, { family = "black", gender = "unisex", canDress = false, detail = "plain" } = {}) => ({ product: { id: `${++count}`, name, gender, detail }, color: { name: "", hex: "" }, family, slot, canDress });
const names = (look) => look && Object.fromEntries(Object.entries(look).map(([slot, { product }]) => [slot, product.name]));

test("옷 이름으로 추구미를 나눈다", () => {
  assert.deepEqual(of("일자 슬랙스"), ["neat"]);
  assert.deepEqual(of("wool pea coat"), ["neat"]);
  assert.deepEqual(of("기모 후드 집업"), ["easy"]);
  assert.deepEqual(of("LEOPARD PANTS IN BROWN", "brown"), ["bold"]);
  // 니트는 두 쪽에 다 어울린다.
  assert.deepEqual(of("라운드 니트"), ["neat", "easy"]);
});

test("다른 낱말 속의 글자는 읽지 않는다", () => {
  assert.deepEqual(of("반팔 티셔츠"), ["easy"]);
  assert.deepEqual(of("스웻셔츠"), ["easy"]);
  // 점퍼의 "퍼"는 털이 아니다.
  assert.deepEqual(of("다운 점퍼"), ["easy"]);
  assert.deepEqual(of("숏 퍼 자켓"), ["bold"]);
  assert.deepEqual(of("겨울 후드 집업"), ["easy"]);
  assert.deepEqual(of("서울 후드 집업"), ["easy"]);
  for (const name of ["울 자켓", "램스울 자켓", "캐시미어울 자켓", "메리노울 자켓", "버진울 자켓"]) assert.deepEqual(of(name), ["neat"], name);
  for (const name of ["멀티 셔츠", "시티 셔츠"]) assert.deepEqual(of(name), ["neat"], name);
  for (const name of ["티 셔츠", "로고 티 셔츠", "반팔티셔츠"]) assert.deepEqual(of(name), ["easy"], name);
  for (const name of ["LOGO T-SHIRT", "LOGO T SHIRT", "로고 T셔츠", "SWEAT SHIRT"]) assert.deepEqual(of(name), ["easy"], name);
  for (const name of ["버튼다운 셔츠", "버튼 다운 셔츠", "BUTTON DOWN SHIRT", "BUTTON-DOWN SHIRT"]) assert.deepEqual(of(name), ["neat"], name);
});

test("다른 추구미의 옷을 한 벌에 섞지 않는다", () => {
  const rule = (taste) => ({ taste, slots: ["bottom", "top"], wants: { top: /니트/ } });
  const leopard = piece("top", "레오파드 니트", { family: "brown" });
  const [slacks, velvet, shirt] = [piece("bottom", "일자 슬랙스"), piece("bottom", "벨벳 팬츠"), piece("top", "옥스퍼드 셔츠")];
  assert.equal(names(makeLooks([leopard, shirt, slacks], [rule("neat")])[0]).top, "옥스퍼드 셔츠");
  assert.equal(makeLooks([leopard, slacks], [rule("neat")])[0], null);
  // 눈에 띄는 한 벌은 한 점만 눈에 띄어도 된다.
  assert.deepEqual(names(makeLooks([shirt, velvet], [rule("bold")])[0]), { bottom: "벨벳 팬츠", top: "옥스퍼드 셔츠" });
  assert.equal(makeLooks([shirt, slacks], [rule("bold")])[0], null);
});

test("읽을 말이 없으면 추구미를 붙이지 않는다", () => assert.deepEqual(of("방수재킷"), []));

test("추구미에 맞는 상의와 하의로 한 벌을 맞춘다", () => {
  const pieces = [piece("top", "기모 후디"), piece("top", "옥스퍼드 셔츠"), piece("bottom", "카고 팬츠"), piece("bottom", "치노 팬츠"), piece("outer", "다운 점퍼")];
  const [neat, easy] = makeLooks(pieces, ["neat", "easy"].map((taste) => ({ taste, slots: ["bottom", "top", "outer"] })));
  // 차분한 아우터는 없으므로 걸치지 않는다.
  assert.deepEqual(names(neat), { bottom: "치노 팬츠", top: "옥스퍼드 셔츠" });
  assert.deepEqual(names(easy), { bottom: "카고 팬츠", top: "기모 후디", outer: "다운 점퍼" });
});

test("여자 옷과 남자 옷, 눈에 띄는 색 두 개를 한 벌에 섞지 않는다", () => {
  const rule = [{ taste: "easy", slots: ["bottom", "top"] }];
  const pants = piece("bottom", "카고 팬츠", { gender: "male", family: "green" });
  assert.equal(makeLooks([pants, piece("top", "후디", { gender: "female" })], rule)[0], null);
  assert.equal(makeLooks([pants, piece("top", "후디", { family: "red" })], rule)[0], null);
  assert.ok(makeLooks([pants, piece("top", "후디", { gender: "male" })], rule)[0]);
});

test("쓰지 않은 옷과 3D로 입을 수 있는 옷을 먼저 고른다", () => {
  const rule = { taste: "easy", slots: ["bottom", "top"] };
  const pieces = [piece("top", "후디 하나"), piece("top", "후디 둘", { canDress: true }), piece("bottom", "카고 하나"), piece("bottom", "카고 둘")];
  const looks = makeLooks(pieces, [rule, rule]).map(names);
  assert.equal(looks[0].top, "후디 둘");
  assert.equal(looks[1].top, "후디 하나");
  assert.notEqual(looks[0].bottom, looks[1].bottom);
});

test("옷이 모자라도 똑같은 한 벌을 두 번 맞추지 않는다", () => {
  const rule = { taste: "neat", slots: ["bottom", "top"] };
  const pieces = [piece("bottom", "치노 팬츠"), piece("top", "셔츠 하나"), piece("top", "셔츠 둘")];
  const looks = makeLooks(pieces, [rule, rule, rule]).map(names);
  assert.deepEqual(looks.map((look) => look?.top), ["셔츠 하나", "셔츠 둘", undefined]);
});

test("가장 많이 고른 추구미를 찾고, 같으면 나중에 고른 쪽이다", () => {
  assert.equal(mostPicked(["neat", "bold", "neat", "easy", "easy"]), "easy");
  assert.equal(mostPicked(["neat", "neat", "bold", "neat", "easy"]), "neat");
});
