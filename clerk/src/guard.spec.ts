import { expect, test } from "vitest";
import { checkWords } from "./guard.js";

const known = ['{"name":"일자 슬랙스","price":"39,000원","material":"폴리에스터 68%"}', "사이즈표: S: 허리 단면 37cm", "M이 맞아요. 허리가 딱 맞고, L은 6cm 남아요."];

test("도구가 알려 준 가격과 옷 치수는 어떻게 적어도 말할 수 있다", () => {
  for (const words of ["39,000원이라 부담 없어요.", "39000원이에요.", "3만 9천원이에요.", "3만 9000원이에요.", "3만원대라 부담 없어요.", "허리 단면은 37cm예요.", "사이즈는 XS부터 XL까지 있어요.", "M이 맞는지 재 드릴까요?", "사이즈가 맞으실지 재 드릴까요?", "사이즈를 재고 알려 드릴게요.", "3만~4만원대 바지로 골라 봤어요.", "크롭으로 입기 좋아요.", "이 상품이 맞나요?", "손님 몸에 맞는 옷으로 골라 봤어요."]) {
    expect(checkWords(words, known, [])).toEqual({ text: words, dropped: null });
  }
});

test("도구가 알려 준 적 없는 가격이 든 문장만 뺀다", () => {
  expect(checkWords("깔끔한 바지예요. 29,000원이에요.", known, [])).toEqual({ text: "깔끔한 바지예요.", dropped: "price" });
  for (const words of ["이 바지는 2만 9천원이에요.", "2만원대라 부담 없어요.", "1.9만원이에요.", "9천원이에요.", "68원이에요."]) expect(checkWords(words, known, []), words).toEqual({ text: "", dropped: "price" });
});

test("맞는 사이즈와 여유는 AI가 직접 말하지 못한다. 앞에서 잰 옷이 지금 옷과 다를 수 있다", () => {
  for (const words of ["허리가 3cm 남아요.", "손님께는 S를 추천해요.", "100 사이즈가 잘 맞을 거예요.", "이것도 M이 맞아요.", "M 사이즈로 사시면 돼요.", "손님은 XL이 딱이에요.", "XL을 고르시면 돼요.", "M(30)이 맞아요.", "M 사이즈가 손님께 딱 맞아요.", "L 사이즈가 더 잘 맞아요.", "2XL이 잘 맞아요.", "M보다 여유 있게 입으려면 L 추천해요.", "M이 좋을 것 같아요.", "M이면 될 것 같아요.", "M으로 하시면 돼요.", "M 입으면 돼요.", "M이 적당해요.", "M 사이즈가 좋겠어요.", "M으로 담아 드릴게요.", "정사이즈로 사시면 돼요.", "한 사이즈 크게 입으세요.", "M 사이즈예요.", "허리가 딱 맞아요.", "허리가 68cm예요.", "허리가 39000cm 남아요.", "허리가 37cm 남아요."]) {
    expect(checkWords(words, known, ["M 사면 3cm 남아요?"]), words).toEqual({ text: "", dropped: "size" });
  }
});

test("읽은 후기에 적힌 말은 옮길 수 있다", () => {
  const review = [...known, "후기: M, 175cm: 허리는 딱 맞는데 길어서 4cm 줄였어요."];
  for (const words of ["후기를 보면 허리가 딱 맞다고 해요.", "후기에 4cm 줄였다는 분이 있어요."]) expect(checkWords(words, review, [])).toEqual({ text: words, dropped: null });
  for (const words of ["후기를 보면 9cm 줄였대요.", "후기를 보면 L이 잘 맞으니 L을 추천해요.", "후기도 좋으니 XL을 추천해요."]) expect(checkWords(words, review, []), words).toEqual({ text: "", dropped: "size" });
});

test("기억했다는 말은 AI가 하지 못한다. 기억했을 때는 코드가 말한다", () => {
  expect(checkWords("화려한 디자인은 피하시는군요, 기억해 둘게요. 어떤 옷을 찾아 드릴까요?", known, [])).toEqual({ text: "어떤 옷을 찾아 드릴까요?", dropped: "memory" });
  for (const words of ["네, 기억할게요!", "기억해 두겠습니다.", "취향을 기억했어요.", "잘 적어 둘게요.", "메모해 놓을게요."]) expect(checkWords(words, known, []), words).toEqual({ text: "", dropped: "memory" });
  for (const words of ["찾으시는 옷이 기억나시면 말해 주세요.", "상품 이름을 기억하세요?"]) expect(checkWords(words, known, []), words).toEqual({ text: words, dropped: null });
});

test("같은 말을 끝없이 되풀이해도 서버가 멈추지 않는다", () => {
  // 첫 줄은 잘못된 정규식이면 1초쯤 걸려 여기서 실패한다. 둘째 줄부터는 영영 끝나지 않는다.
  for (const words of [`M ${"손님".repeat(24)}.`, `M ${"손님".repeat(5_000)}.`, `M ${"아주 ".repeat(5_000)}.`, "1cm ".repeat(5_000), "9".repeat(20_000), "3만~".repeat(5_000)]) {
    const started = performance.now();
    checkWords(words, known, []);
    expect(performance.now() - started, words.slice(0, 10)).toBeLessThan(200);
  }
});

test("손님이 말한 금액은 되풀이할 수 있다", () => {
  expect(checkWords("50,000원 아래로 찾았어요.", known, ["5만원 이하 바지"])).toEqual({ text: "50,000원 아래로 찾았어요.", dropped: null });
});

test("읽은 적 없는 세탁, 후기, 배송 이야기는 손님이 물었어도 뺀다", () => {
  expect(checkWords("네, 세탁기에 돌려도 돼요.", known, ["세탁기에 돌려도 돼요?"])).toMatchObject({ text: "", dropped: { field: "washing" } });
  expect(checkWords("후기가 아주 좋아요. 앞주름이 멋져요.", known, [])).toMatchObject({ text: "앞주름이 멋져요.", dropped: { field: "reviews" } });
  expect(checkWords("내일 도착해요.", known, ["내일 와요?"])).toMatchObject({ text: "", dropped: { field: "other", about: "배송" } });
  expect(checkWords("건조기에 돌려도 돼요.", known, [])).toMatchObject({ text: "", dropped: { field: "washing" } });
  expect(checkWords("내일이면 받아 보실 수 있어요.", known, [])).toMatchObject({ text: "", dropped: { about: "배송" } });
  expect(checkWords("찬물에 세탁하면 돼요.", [...known, "찬물에 단독 세탁"], [])).toEqual({ text: "찬물에 세탁하면 돼요.", dropped: null });
});
