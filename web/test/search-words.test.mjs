// 연습 서버의 검색이 쇼핑몰 서버처럼 뜻이 같은 말도 찾는지 본다
import assert from "node:assert/strict";
import test from "node:test";
import { hasWord, splitWord } from "../src/features/catalog/search-words.ts";

const coat = ["outer", "가게 wool coat 아우터 겉옷 블랙"];
const slacks = ["pants", "가게 tailored pants 바지 블랙"];
const found = (word, [kind, about]) => hasWord(about, kind, word);

test("뜻이 같은 말로 찾는다", () => {
  assert.ok(found("코트", coat));
  assert.ok(found("COAT", coat));
  for (const word of ["재킷", "자켓", "Jacket"]) assert.ok(found(word, ["outer", "트랙 자켓 아우터"]), word);
  for (const word of ["검정", "바지", "black", "BLACK"]) assert.ok(found(word, slacks), word);
});

test("붙여 쓴 말은 표에 있는 두 낱말로 나눠 찾는다", () => {
  for (const word of ["검정바지", "검은색바지", "BLACKPANTS"]) assert.ok(found(word, slacks), word);
  for (const word of ["흰색바지", "검정코트", "검정모자"]) assert.ok(!found(word, slacks), word);
  // 표에 통째로 있는 말은 나누지 않는다.
  assert.equal(splitWord("청바지"), null);
  assert.equal(splitWord("스웨트셔츠"), null);
  assert.deepEqual(splitWord("검은색바지"), ["검은색", "바지"]);
});

test("영어는 낱말 전체만, 종류를 가리키는 말은 그 종류만 찾는다", () => {
  assert.ok(!found("레드", slacks));
  assert.ok(found("청바지", ["pants", "wide denim 바지"]));
  assert.ok(!found("청바지", ["top", "데님 셔츠 상의"]));
  assert.ok(found("패딩", ["outer", "light down jumper 아우터"]));
  assert.ok(!found("패딩", ["outer", "button-down blouson 버튼 다운 아우터"]));
  assert.ok(!found("맨투맨", ["top", "wool sweater 상의"]));
});
