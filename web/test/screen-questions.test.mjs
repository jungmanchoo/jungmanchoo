// 껄룩이가 화면마다 그 화면에 맞는 질문을 보여 주는지 본다
import assert from "node:assert/strict";
import test from "node:test";
import { cartWords, keptOffers, kindOn, productOn, productQuestions, screenQuestions } from "../src/features/clerk/screen-questions.ts";

const common = ["소개팅 때 입을 바지", "5만 원 아래 바지", "검정 아우터 추천해 줘"];

test("목록에서는 보고 있는 종류의 질문을 보여 준다", () => {
  assert.deepEqual(screenQuestions("/list/pants", "pants", true), ["저한테 맞는 바지 보여 줘", "싼 바지부터 보여 줘", "소개팅 때 입을 바지"]);
  assert.deepEqual(screenQuestions("/list/top", "top", true), ["저한테 맞는 상의 보여 줘", "싼 상의부터 보여 줘", "5만 원 아래 상의"]);
  assert.deepEqual(screenQuestions("/list/outer", "outer", true), ["저한테 맞는 아우터 보여 줘", "싼 아우터부터 보여 줘", "검정 아우터 추천해 줘"]);
  assert.deepEqual(screenQuestions("/list/skirt", "skirt", true), ["저한테 맞는 스커트 보여 줘", "싼 스커트부터 보여 줘"]);
  assert.deepEqual(screenQuestions("/search", "dress", true), ["싼 원피스부터 보여 줘"]);
  for (const path of ["/list/all", "/search", "/brand/가게"]) assert.deepEqual(screenQuestions(path, null, true), ["저한테 맞는 옷 보여 줘", "싼 옷부터 보여 줘", "소개팅 때 입을 바지"], path);
});

test("치수로 고를 수 없는 손님에게는 치수로 고르는 질문을 빼고 다른 질문을 채운다", () => {
  assert.deepEqual(screenQuestions("/list/pants", "pants", false), ["싼 바지부터 보여 줘", "소개팅 때 입을 바지", "5만 원 아래 바지"]);
  assert.deepEqual(screenQuestions("/list/top", "top", false), ["싼 상의부터 보여 줘", "5만 원 아래 상의"]);
  assert.deepEqual(screenQuestions("/list/outer", "outer", false), ["싼 아우터부터 보여 줘", "검정 아우터 추천해 줘", "10만 원 아래 아우터"]);
  assert.deepEqual(screenQuestions("/list/skirt", "skirt", false), ["싼 스커트부터 보여 줘"]);
  assert.deepEqual(screenQuestions("/list/sale", null, false), ["싼 옷부터 보여 줘", "소개팅 때 입을 바지", "검정 아우터 추천해 줘"]);
});

test("상품 화면과 그 밖의 화면", () => {
  for (const path of ["/products/slacks", "/products/slacks/fitting"]) assert.deepEqual(screenQuestions(path, null, true), ["저한테 맞아요?", "집에서 빨아도 돼요?", "비슷한 옷 찾아 줘"]);
  for (const path of ["/", "/closet", "/me/orders", "/listing"]) assert.deepEqual(screenQuestions(path, null, true), common, path);
});

test("장바구니에서는 담은 옷이 있을 때만 담은 옷에 대해 묻는다", () => {
  assert.deepEqual(screenQuestions("/cart", null, false, true), ["담은 옷 저한테 다 맞아요?", "곧 품절되는 옷 있어요?", "담은 옷이랑 어울리는 옷 찾아 줘"]);
  assert.deepEqual(screenQuestions("/cart", null, true, false), common);
  assert.deepEqual(screenQuestions("/", null, true, true), common);
});

test("장바구니에서는 맞지 않는 옷이 있을 때만 먼저 말한다", () => {
  const slacks = { name: "와이드 슬랙스", size: "S", problem: "허리가 작아요", isGuessed: false };
  assert.equal(cartWords([]), null);
  assert.equal(cartWords([slacks]), "담으신 와이드 슬랙스 S 사이즈는 허리가 작아요. 담은 옷을 모두 봐 드릴까요?");
  assert.equal(cartWords([slacks, { ...slacks, size: "M" }]), "담은 옷 가운데 2벌이 안 맞아요. 어떤 옷인지 봐 드릴까요?");
  assert.match(cartWords([{ ...slacks, isGuessed: true }]), /^짐작한 치수로 보면 담으신/);
  assert.match(cartWords([slacks, { ...slacks, isGuessed: true }]), /^짐작한 치수로 보면 담은 옷/);
});

test("피팅 화면에서도 보고 있는 상품의 번호만 읽는다", () => {
  for (const path of ["/products/slacks", "/products/slacks/fitting"]) assert.equal(productOn(path), "slacks", path);
  for (const path of ["/products/", "/list/pants", "/"]) assert.equal(productOn(path), undefined, path);
});

test("화면을 옮기면 담기는 남기고, 무엇을 묻는지 알 수 없는 말은 뺀다", () => {
  const add = { kind: "addToCart", label: "블랙 M 담기", item: { productId: "slacks", size: "M", colorName: "블랙", hemCutCm: 0 } };
  const say = { kind: "say", label: "저한테 맞아요?" };
  assert.deepEqual(keptOffers([say, add], true), [add]);
  assert.deepEqual(keptOffers([say, add], false), [say, add]);
});

test("종류는 주소의 이름이 먼저고, 없으면 ?kind=를 본다", () => {
  assert.equal(kindOn("/list/pants", "top"), "pants");
  assert.equal(kindOn("/list/ranking", "top"), "top");
  assert.equal(kindOn("/search", "dress"), "dress");
  // /list/dress는 없는 목록이라 화면이 전체 상품을 보여 준다.
  for (const [path, param] of [["/list/dress", null], ["/list/all", null], ["/search", "hat"], ["/search", "constructor"], ["/list/constructor", null]]) assert.equal(kindOn(path, param), null, `${path} ${param}`);
});

test("상품 본문의 질문은 종류마다 여섯 개이고, 밑단은 바지에만 묻는다", () => {
  for (const kind of ["pants", "skirt", "top", "outer", "dress"]) {
    const questions = productQuestions(kind);
    assert.equal(new Set(questions).size, 6, kind);
    assert.equal(questions.some((question) => question.includes("밑단")), kind === "pants", kind);
  }
  assert.ok(productQuestions("skirt").includes("총장이 몇 cm예요?"));
  assert.ok(productQuestions("top").includes("품이 넉넉해요?"));
  assert.ok(productQuestions("outer").includes("안감 있어요?"));
});
