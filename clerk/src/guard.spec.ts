import { expect, test } from "vitest";
import { checkWords } from "./guard.js";

const known = ['{"name":"일자 슬랙스","price":"39,000원","material":"폴리에스터 68%"}', "M이 맞아요. 허리가 딱 맞고, L은 6cm 남아요."];

test("도구가 알려 준 가격, 치수, 사이즈는 말할 수 있다", () => {
  for (const words of ["39,000원이라 부담 없어요.", "39000원이에요.", "L은 6cm 남아요.", "아까 말씀드린 대로 M이 맞아요."]) {
    expect(checkWords(words, known, [])).toEqual({ text: words, dropped: null });
  }
});

test("도구가 알려 준 적 없는 치수, 가격, 사이즈가 든 문장만 뺀다", () => {
  expect(checkWords("깔끔한 바지예요. 허리가 3cm 남아요.", known, [])).toEqual({ text: "깔끔한 바지예요.", dropped: "number" });
  expect(checkWords("29,000원이에요.", known, [])).toEqual({ text: "", dropped: "number" });
  expect(checkWords("손님께는 S를 추천해요.", known, [])).toEqual({ text: "", dropped: "number" });
  expect(checkWords("100 사이즈가 잘 맞을 거예요.", known, [])).toEqual({ text: "", dropped: "number" });
});

test("손님이 말한 금액은 되풀이할 수 있다", () => {
  expect(checkWords("50,000원 아래로 찾았어요.", known, ["50000원 아래 바지"])).toEqual({ text: "50,000원 아래로 찾았어요.", dropped: null });
});

test("읽은 적 없는 세탁, 후기, 배송 이야기는 손님이 물었어도 뺀다", () => {
  expect(checkWords("네, 세탁기에 돌려도 돼요.", known, ["세탁기에 돌려도 돼요?"])).toMatchObject({ text: "", dropped: { field: "washing" } });
  expect(checkWords("후기가 아주 좋아요. 앞주름이 멋져요.", known, [])).toMatchObject({ text: "앞주름이 멋져요.", dropped: { field: "reviews" } });
  expect(checkWords("내일 도착해요.", known, ["내일 와요?"])).toMatchObject({ text: "", dropped: { field: "other", about: "배송" } });
  expect(checkWords("찬물에 세탁하면 돼요.", [...known, "찬물에 단독 세탁"], [])).toEqual({ text: "찬물에 세탁하면 돼요.", dropped: null });
});
