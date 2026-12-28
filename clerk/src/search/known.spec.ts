import { expect, test } from "vitest";
import { calling, saying } from "../app.spec-util.js";
import type { Conversation } from "../conversations.js";
import { slacks } from "../fit/fixtures.spec-util.js";
import type { Garment } from "../garment.js";
import type { Message } from "../llm.js";
import { notTastes, tasteQuestions } from "../score/questions.js";
import type { Shopper } from "../shopper.js";
import { fitCall, hintedSearch, questionCall } from "./known.js";

const pants: Garment = { ...slacks(), id: "slacks", type: "슬랙스", facts: { material: "면 100%" } };
const knit: Garment = { ...pants, id: "knit", kind: "top", type: "니트" };
const guest: Shopper = { kind: "guest" };
const talked = (...turns: Message[][]): Conversation => ({ turns, shownIds: [], known: [] });
const asked = (text: string): Message[] => [{ role: "user", content: text }, saying("네.")];
const called = (...calls: Parameters<typeof calling>): Message[] => [{ role: "user", content: "음" }, calling(...calls), saying("네.")];

test("상품 질문은 주제마다 읽을 칸을 고른다", () => {
  const cases: [text: string, field: string, about: string][] = [
    ["소재가 뭐예요?", "material", "소재"], ["원단 궁금해요", "material", "소재"], ["두께 어떻게 돼요?", "thickness", "두께"], ["이거 얇아요?", "thickness", "두께"],
    ["안감 있어요?", "lining", "안감"], ["허리 밴딩 있나요?", "waistBanding", "허리 밴딩"], ["세탁기에 돌려도 돼요?", "washing", "세탁"], ["다림질해도 돼요?", "washing", "세탁"],
    ["물 빠짐 있어요?", "washing", "세탁"], ["비치나요?", "other", "비침"], ["언제 도착해요?", "other", "배송"], ["환불 돼요?", "other", "교환과 환불"],
    ["재입고 언제 돼요?", "other", "재입고"], ["원산지가 어디예요?", "other", "원산지"], ["모델 키가 몇이에요?", "other", "모델 키"], ["무게가 몇 그램이에요?", "other", "무게"],
    ["이 바지 소재 알려 주세요", "material", "소재"], ["이 슬랙스는 두께가 어느 정도", "", ""], ["이 옷은 소재가 뭐예요", "material", "소재"], ["혹시 두께는요?", "thickness", "두께"],
  ];
  for (const [text, field, about] of cases) expect(questionCall(text, pants, talked()), text).toEqual(field ? { name: "read_product", args: { field, about }, byRules: true } : null);
  // 신축성 칸이 비어 있으면 소재를 읽는다.
  expect(questionCall("스판 있어요?", pants, talked())?.args).toEqual({ field: "material", about: "신축성" });
  expect(questionCall("늘어나요?", { ...pants, facts: { stretch: "좋음", material: "면" } }, talked())?.args).toEqual({ field: "stretch", about: "신축성" });
  expect(questionCall("이 니트 소재 뭐예요?", knit, talked())).not.toBeNull();
});

test("다른 옷이나 주문한 것을 묻는 말, 모르는 말이 섞인 말은 상품 질문으로 읽지 않는다", () => {
  const unclear = [
    "두꺼운 거 있어요?", "얇은 거 없어요?", "안감 있는 거 보여 줘", "스판 옷 있어요?", "세탁 되는 것 추천해 주세요", "그거 소재 뭐예요?", "저거 얇아요?", "첫 번째 소재 뭐예요?",
    "이 셔츠 소재 뭐예요?", "이 니트 두께 어때요?", "이 옷걸이 소재 뭐예요?",
    "환불 언제 돼요?", "환불 어떻게 해요?", "배송 어디예요?", "교환 어떻게 해요?", "반품 언제 돼요?", "도착 어디예요?", "환불해 주세요", "반품해야 해요", "주문한 거 배송 언제 와요?", "샀는데 환불 돼요?", "받았는데 교환 돼요?",
    "소재랑 두께 알려 줘", "세탁하고 배송 알려 줘", "세탁 방법 말고 소재", "안 늘어나요?", "어떻게 해요?", "이거 뭐예요?", "",
  ];
  expect(unclear.filter((text) => questionCall(text, pants, talked()))).toEqual([]);
});

test("사이즈 질문: 있는 사이즈만 재고, 담아 달라는 말도 잰다", () => {
  const fit = (text: string) => fitCall(text, pants, talked());
  expect(fit("이거 저한테 맞아요?")).toEqual({ name: "measure_size", args: {}, byRules: true });
  expect(fit("이 바지는 저한테 맞아요?")).not.toBeNull();
  expect(fit("M 사면 돼요?")?.args).toEqual({ size: "M" });
  expect(fit("이거 l 사이즈 사면 될까요?")?.args).toEqual({ size: "l" });
  expect(fit("나한테 맞는 걸로 담아 줘")?.args).toEqual({});
  for (const text of ["XXL 사면 돼요?", "100 사면 돼요?", "M 말고 L 사면 돼요?", "이 셔츠 저한테 맞아요?", "그거 저한테 맞아요?", "나한테 맞는 바지 담아 줘", "아빠한테 맞는 걸로 담아 줘", "M 담아 줘"]) expect(fit(text), text).toBeNull();
});

test("첫 말이 아니면 '이거'라고 했거나 바로 앞 답이 이 옷을 재거나 읽은 것뿐이어야 한다", () => {
  const read = ["read_product", { field: "material", about: "소재" }] as [string, unknown];
  const both = (conversation: Conversation) => [questionCall("소재 뭐예요?", pants, conversation), fitCall("무슨 사이즈 사야 돼요?", pants, conversation)];
  for (const turn of [called(read), called(["measure_size", {}]), called(["measure_size", { productId: "slacks" }], read)])
    expect(both(talked(asked("안녕"), turn)).every(Boolean), JSON.stringify(turn)).toBe(true);
  for (const turn of [asked("안녕"), called(["find_clothes", {}]), called(["find_clothes", {}], read), called(["measure_size", { productId: "knit" }]), called(["read_product", "{oops"]), called(["read_product", "[1]"]), called(["remember_taste", {}])])
    expect(both(talked(turn)), JSON.stringify(turn)).toEqual([null, null]);
  // 바로 앞의 답만 본다.
  expect(both(talked(called(read), asked("안녕")))).toEqual([null, null]);
  for (const text of ["이거 소재 뭐예요?", "이 옷 소재 뭐예요?", "이 바지 소재 뭐예요?", "이건 두께가 어떻게 돼요?"]) expect(questionCall(text, pants, talked(asked("안녕"))), text).not.toBeNull();
  expect(fitCall("이거 저한테 맞아요?", pants, talked(asked("안녕")))).not.toBeNull();
});

test("앞의 말 세 마디에 남이나 선물이 나오면 손님 몸에 재지 않는다", () => {
  expect(fitCall("이거 저한테 맞아요?", pants, talked(asked("아빠 드릴 바지예요"), asked("음"), asked("음")))).toBeNull();
  expect(fitCall("이거 저한테 맞아요?", pants, talked(asked("아빠 드릴 바지예요"), asked("음"), asked("음"), asked("음")))).not.toBeNull();
});

test("다른 이름은 상품에 쓰는 말로 바꿔 낱말로 찾는다", () => {
  const cases: [text: string, args: object][] = [
    ["후리스", { rest: "플리스 fleece" }],
    ["검은색 후리스 5만원 이하", { colors: ["black"], maxPrice: 50_000, rest: "플리스 fleece" }],
    ["후리스 바지", { kinds: ["pants"], rest: "플리스 fleece" }],
    ["뽀글이 자켓", { kinds: ["outer"], rest: "쉐르파 shearling 시어링" }],
    ["떡볶이 코트", { types: ["코트"], rest: "더플 duffle" }],
    ["골덴 바지 보여 주세요", { kinds: ["pants"], rest: "코듀로이 corduroy" }],
    ["면 바지 남자", { kinds: ["pants"], target: "남성", rest: "치노 chino 코튼" }],
    ["울 니트", { types: ["니트"], rest: "울 wool" }],
    ["체크 셔츠", { types: ["셔츠"], rest: "체크 check" }],
    ["가죽 자켓", { kinds: ["outer"], rest: "가죽 스웨이드" }],
    ["소매 없는 원피스", { types: ["원피스"], rest: "민소매 슬리브리스 sleeveless" }],
    ["밑단이 넓은 청바지", { types: ["청바지"], rest: "부츠컷 와이드 플레어" }],
  ];
  for (const [text, args] of cases) expect(hintedSearch(text, guest), text).toEqual({ name: "find_clothes", args: { target: undefined, ...args }, byRules: "near" });
});

test("다른 이름을 빼고도 뜻이 분명하지 않으면 찾지 않는다", () => {
  const unclear = [
    "바지", "떡볶이", "떡볶이 먹고 싶어", "후리스 집업", "후리스 세탁 어떻게 해요?", "면바지 말고 치마", "블랙 후리스 말고", "후리스 말고 검은색 바지", "체크 빼고 셔츠", "가죽 아닌 자켓",
    "바지랑 같이 입을 후리스", "엄마 후리스 선물", "뽀글이 머리에 어울리는 자켓", "울 것 같아요", "면 셔츠 바지", "후리스는 있어요?", "체크해 주세요",
  ];
  expect(unclear.filter((text) => hintedSearch(text, guest))).toEqual([]);
});

test("쓸 곳은 뒤에 붙는 말까지 함께 읽어 상품 설명에 나올 말로 바꾼다", () => {
  const cases: [text: string, args: object][] = [
    ["면접 때 입을 바지", { kinds: ["pants"], rest: "단정하고 격식 있는 무늬 없는" }],
    ["소개팅 때 입을 바지, 5만 원 안쪽", { kinds: ["pants"], maxPrice: 50_000, rest: "단정하고 깔끔한" }],
    ["운동할 때 입을 상의 여자", { kinds: ["top"], target: "여성", rest: "트랙 트레이닝 운동" }],
    ["등산 바지", { kinds: ["pants"], rest: "클라이밍 소프트쉘 등산" }],
    ["비 오는 날 입을 겉옷", { kinds: ["outer"], rest: "방수 발수 나일론" }],
  ];
  for (const [text, args] of cases) expect(hintedSearch(text, guest), text).toEqual({ name: "find_clothes", args: { target: undefined, ...args }, byRules: "near" });
  for (const text of ["면접 때 입을 옷", "면접 때문에 바지", "운동화", "운동할 바지", "등산 다녀온 바지 세탁", "소개팅에 뭐 입을까요", "편한 바지", "입을 만한 바지", "면접 말고 소개팅 바지"]) expect(hintedSearch(text, guest), text).toBeNull();
});

/* plain.spec.ts의 "규칙으로 찾지 않는다"와 "규칙으로만 잰다"에 있는 말을 그대로 옮겼다. */
const notPlain = [
  "바지 말고 치마 보여 줘", "코트는 있으니까 안에 입을 거", "니트 세탁 어떻게 해요?", "청바지 안 어울리는데 뭐 입죠", "장바구니에 담은 바지 어디 있어요", "셔츠 환불하고 싶어요", "패딩 언제 세일해요?", "치마 길이 줄여 주나요", "오만원 아래 바지", "아빠 생신 선물로 니트",
  "치마는 싫고 시원한 거", "바지는 안 입어요. 편한 거 추천해 주세요", "치마 제외하고 시원한 거", "바지랑 같이 입을 후리스", "위에 가볍게 걸칠 거 있어요?", "바지 말고 치마", "바지 빼고 추천해 줘", "바지 없어요", "바지 싫어", "바지 말고", "코트 안", "니트 안 보여요", "바지 줘 봐요 취소",
  "여자아이 원피스", "남자 아이 바지", "여자 아기 패딩", "엄마 아빠 니트", "남자 여자 바지", "니트 바지", "니트 치마", "후드티 바지", "패딩 바지", "니트 원피스", "셔츠 원피스", "청바지 자켓", "검은 바지 흰 셔츠", "흰 바지 검정 줄무늬", "검정 흰색 니트",
  "바지 3벌", "마이 사이즈", "마이크 바지", "코트 색 추천해 줘", "니트 색 있어요?", "", "안녕하세요",
];
const notPlainFit = [
  "사이즈 교환 되나요?", "사이즈표 어디 있어요", "모델은 무슨 사이즈 입었어요?", "이거 말고 저한테 맞는 바지", "L 사이즈 재입고 언제 돼요", "친구한테 선물할 건데 사이즈 뭐가 좋아요", "치수는 어떻게 재요?", "저한테 맞는 색이 뭐예요?", "나한테 작은 아이가 있어요", "저 무슨 사이즈 입었게요",
  "무슨 사이즈가 품절이에요?", "무슨 사이즈 남았어요?", "어떤 사이즈가 재입고돼요?", "어떤 사이즈 교환돼요?", "저한테 맞는옷", "나한테 작은거", "저한테 작았어요", "무슨 사이즈 있어요?", "저한테 맞춰 주세요",
];

test("규칙이 고르면 안 되는 말과 취향을 말하는 말은 어느 것도 고르지 않는다", () => {
  const refused = [...notPlain, ...notPlainFit, ...tasteQuestions.map(({ text }) => text), ...notTastes.map(({ text }) => text)];
  for (const looking of [pants, knit]) {
    expect(refused.filter((text) => fitCall(text, looking, talked()))).toEqual([]);
    expect(refused.filter((text) => questionCall(text, looking, talked()))).toEqual([]);
  }
  expect(refused.filter((text) => hintedSearch(text, guest))).toEqual([]);
});

test("가장 긴 말(1,000자)에도 바로 답한다", () => {
  const long = ["가", "이거 ", "이 바지 ", "소재 ", "면 ", "후리스 ", "밑단 ", "M", "1 ", " ", "?"].map((unit) => `${unit.repeat(1_000).slice(0, 990)} 사면 돼요`);
  const started = performance.now();
  for (const text of long) {
    fitCall(text, pants, talked());
    questionCall(text, pants, talked());
    hintedSearch(text, guest);
  }
  expect(performance.now() - started).toBeLessThan(1_000);
});
