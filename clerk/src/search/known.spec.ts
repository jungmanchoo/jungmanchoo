import { expect, test } from "vitest";
import { calling, saying } from "../app.spec-util.js";
import type { Conversation } from "../conversations.js";
import { slacks } from "../fit/fixtures.spec-util.js";
import type { Garment } from "../garment.js";
import type { Message } from "../llm.js";
import { judgedByPeople, notStatedQuestions, notTastes, outfitQuestions, searchQuestions, sizeQuestions, tasteQuestions, twoWishes } from "../score/questions.js";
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
    ["이 바지 소재 알려 주세요", "material", "소재"], ["이 슬랙스는 두께가 어느 정도", "thickness", "두께"], ["이 옷은 소재가 뭐예요", "material", "소재"], ["혹시 두께는요?", "thickness", "두께"],
  ];
  for (const [text, field, about] of cases) expect(questionCall(text, pants, talked()), text).toEqual({ name: "read_product", args: { field, about }, byRules: true });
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
    ["떡볶이 코트", { types: ["코트"], rest: "더플 duffle" }],
    ["골덴 바지 보여 주세요", { kinds: ["pants"], rest: "코듀로이 corduroy" }],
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
    // AI가 더 잘 찾는 말
    "면 바지 남자", "뽀글이 자켓", "비 오는 날 입을 겉옷",
  ];
  expect(unclear.filter((text) => hintedSearch(text, guest))).toEqual([]);
});

test("쓸 곳은 뒤에 붙는 말까지 함께 읽어 상품 설명에 나올 말로 바꾼다", () => {
  const cases: [text: string, args: object][] = [
    ["면접 때 입을 바지", { kinds: ["pants"], rest: "단정하고 격식 있는 무늬 없는" }],
    ["소개팅 때 입을 바지, 5만 원 안쪽", { kinds: ["pants"], maxPrice: 50_000, rest: "단정하고 깔끔한" }],
    ["운동할 때 입을 상의 여자", { kinds: ["top"], target: "여성", rest: "트랙 트레이닝 운동" }],
    ["등산 바지", { kinds: ["pants"], rest: "클라이밍 소프트쉘 등산" }],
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
    // 니트 화면의 "니트 세탁"은 보고 있는 옷을 묻는 말이다.
    expect(refused.filter((text) => questionCall(text, looking, talked()))).toEqual(looking === knit ? ["니트 세탁 어떻게 해요?"] : []);
  }
  expect(refused.filter((text) => hintedSearch(text, guest))).toEqual([]);
});

test("가장 긴 말(1,000자)에도 바로 답한다", () => {
  const long = ["가", "이거 ", "이 바지 ", "소재 ", "면 ", "후리스 ", "밑단 ", "두꺼운 ", "사이즈 ", "맞", "M", "1 ", " ", "?"].map((unit) => `${unit.repeat(1_000).slice(0, 990)} 사면 돼요`);
  const started = performance.now();
  for (const text of long) {
    fitCall(text, pants, talked());
    questionCall(text, pants, talked());
    hintedSearch(text, guest);
  }
  expect(performance.now() - started).toBeLessThan(1_000);
});

/* 바지 화면의 첫 말. 주제별로 적었다. */
const accepted: Record<string, string[]> = {
  소재: ["소재 뭐예요?", "재질이 어떻게 되나요", "이거 원단 뭐예요?", "옷감 알려주세요", "혼용률 궁금해요", "이거 면이에요?", "면 100%인가요?", "폴리에스터예요?", "이건 무슨 천이에요?", "제질이 뭐에요", "소재 좋아요?"],
  두께: ["두꺼워요?", "이거 많이 얇은가요", "두께감 어때요", "도톰한 편이에요?", "이거 두꺼운 건가요?", "얇은 편인가요?", "얼마나 두꺼워요?", "두께가 어떻게 돼요", "두꺼운거예요?"],
  신축성: ["신축성 좋아요?", "잘 늘어나요?", "스판끼 있어요?", "이거 늘어나는 편이에요?", "쭉쭉 늘어나요?", "신축성은요", "탄력 있나요"],
  안감: ["안감 있어요?", "안감 없나요", "이거 안감 처리 돼 있어요?", "근데 안감은요?"],
  "허리 밴딩": ["허리 밴딩이에요?", "밴딩 처리 돼 있나요", "허리에 고무줄 있어요?", "허리벤딩 있어요?"],
  세탁: ["세탁 어떻게 해야 돼요?", "집에서 빨아도 되나요", "물세탁 가능해요?", "손빨래 해야 하나요", "드라이 맡겨야 돼요?", "건조기 써도 괜찮아요?", "다리미 써도 돼요?", "스팀 다리미 가능한가요", "빨면 물 빠지나요", "색 빠짐 있어요?", "이염 되나요", "세탁기에돌려도돼요", "새탁기 돌려도 돼요?"],
  비침: ["비침 있어요?", "많이 비치나요", "속옷 비쳐요?", "흰 속옷 입으면 비칠까요", "속 보이나요?", "시스루예요?"],
  배송: ["배송 얼마나 걸려요?", "배송은 보통 며칠 걸려요?", "오늘 출고 되나요", "언제 받을 수 있어요?", "이거 언제 와요?", "도착 예정일이 언제예요", "발송은 언제 해요?"],
  "교환과 환불": ["반품 가능한가요?", "교환 돼요?", "환불 받을 수 있나요", "교환은 가능해요?", "반품 되나요?"],
  재입고: ["재입고 예정 있어요?", "다시 들어와요?", "입고 언제 돼요", "재 입고 되나요"],
  원산지: ["어디 제품이에요?", "이거 어디서 만든 거예요?", "어느 나라에서 만드나요", "제조국이 어디예요", "중국산이에요?", "국산인가요"],
  "모델 키": ["모델 키 몇이에요?", "모델분 키가 어떻게 돼요"],
  무게: ["무거워요?", "많이 무겁나요", "가벼운가요"],
  보풀: ["보풀 잘 일어나요?", "보풀 생기나요"],
  구김: ["구김 잘 가요?", "잘 구겨지나요"],
  냄새: ["냄새 나요?"],
  정전기: ["정전기 일어나요?"],
};
/* 위의 말과 가깝지만 AI가 답해야 하는 말 */
const rejected = [
  // 다른 옷을 찾거나 가리킨다.
  "두꺼운 거 있어요?", "더 얇은 거 없어요?", "안 비치는 걸로 추천해 주세요", "신축성 좋은 바지 있어요?", "스판 되는 옷 보여 줘", "안감 있는 것도 있나요", "세탁기 돌릴 수 있는 옷 찾아요", "면 소재 다른 거 있어요?", "두께 비슷한 거 찾아 줘", "따뜻하고 안 얇은 거",
  "그거 소재 뭐예요?", "저 바지 두꺼워요?", "아까 그 옷 세탁 어떻게 해요?", "두 번째 거 비쳐요?", "이 셔츠 비침 있어요?", "청바지 물 빠져요?", "니트 보풀 나요?", "같이 온 벨트 소재 뭐예요?", "양말 두꺼워요?", "위에 입은 티 소재 뭐예요?",
  // 견주거나 두 가지를 말한다.
  "이게 더 두꺼워요?", "여름에 입기엔 두께 어때요? 그리고 색은요", "소재랑 두께 알려 주세요", "세탁하고 건조기 돌리면 줄어요?", "빨면 줄어드나요", "두께 괜찮은데 가격이 얼마예요", "비침 있으면 반품 돼요?", "환불이랑 교환 둘 다 돼요?", "소재 뭐예요? 따뜻해요?", "면이랑 폴리 중에 뭐예요",
  // 주문했거나 받은 것이다.
  "배송 왜 안 와요", "배송 조회 어떻게 해요", "배송지 바꾸고 싶어요", "주문한 거 언제 와요?", "배송이 너무 늦어요", "어제 시켰는데 배송 언제 와요", "교환 신청할게요", "반품 접수해 주세요", "환불 언제 들어와요", "빨았더니 늘어났어요",
  "세탁했는데 물 빠졌어요", "받아 보니 얇아서 반품하려고요", "재입고 알림 신청해 줘", "환불 어떻게 받아요",
  // 손님의 몸이나 남의 이야기다.
  "허벅지가 두꺼운데 괜찮을까요", "제 다리에 두꺼워 보일까요", "허리 늘어나요?", "뱃살 있는데 비쳐요?", "키 160인데 모델 키 몇이에요", "몸무게 늘면 늘어나요?", "남편이 입을 건데 두꺼워요?", "아이가 입어도 안감 괜찮아요?", "선물인데 교환 돼요?",
  // 늘 그렇다는 말, 의견, 불만, 담기와 값
  "두꺼운 옷은 싫어해요", "원래 얇은 것만 입어요", "소재 별로예요", "생각보다 얇네요", "원단이 이상해요", "너무 비쳐요 ㅠㅠ", "두꺼운지 보고 담아 줘", "배송비 무료예요?", "세일하면 언제 와요",
  // 주제가 없거나 적힌 칸이 답하지 않는다.
  "따뜻해요?", "이거 어때요?", "색상 뭐 있어요?", "길이 어때요", "사이즈 교환 돼요?", "M 두꺼워요?", "저한테 두께 맞아요?", "밑단 수선 돼요?", "이거 뭐랑 입어요?", "드라이브 갈 때 입기 좋아요?",
  // 해 달라는 말, 바라는 말, 상황
  "세탁해 줄 수 있어요?", "이거 다림질 해 줘", "배송 빨리 해 주세요", "환불 부탁해요", "반품하러 가요", "교환하고파요", "도착하면 알려 줘", "두꺼워야 해요", "신축성 있어야 하는데", "냄새 나서 못 입겠어요",
  "두께 때문에 망설여져요", "보풀 때문에 속상해요", "저 소재 알레르기 있어요", "무거운 짐 들 때 입어도 돼요?", "드라이 비용 얼마나 들어요", "소재 말곤 다 좋아요",
  "이거 입고 결혼식 가도 돼요?", "기다려 주면 돼요?", "두께는 괜찮은데 길이가 길어요", "냄새가 심해요", "세탁 라벨이 없어요", "배송 기사님 연락처 알려줘", "내일까지 도착해야 해요", "무릎 늘어남 있어요?",
  "밴딩 바지 있어?", "스판 청바지", "기모 안감 바지", "당일 출고 상품만", "원단 샘플 받을 수 있어요?", "재입고 상품 보고 싶어", "이 브랜드 배송 느려요?", "리뷰에 얇다고 하던데 맞아요?", "두꺼워 보여요", "무슨 사이즈 입고 있어",
  "이거 세탁 방법이 궁금한데 혹시 집에서 그냥 돌려도 괜찮은 건지 알 수 있을까요",
  // 주제의 낱말이 다른 말에 들어 있다.
  "비치 타월도 팔아요?", "비치 샌들 신어도 돼요?", "거울에 비친 내 모습 어때요", "드라이기로 말려도 돼요?", "스팀팩 게임 아세요?", "세제 광고 모델 같아요?", "소재거리가 없네요", "두꺼비 그림 있어요?", "늘어난 인기 실감나요?", "탄력 크림 바르고 입어도 돼요?",
  // 꾸미는 말 뒤에 다른 것이 온다.
  "얇은 지갑 들어가요?", "가벼운 데이트에 괜찮아요?", "무거운 색이에요?",
  // 옷의 한 곳, 상자, 가게를 묻는다.
  "단추 소재 뭐예요?", "지퍼 재질이 뭐예요?", "주머니 안감 있어요?", "끈 소재 뭐예요?", "태그 소재가 뭐예요?", "박스는 두꺼워요?", "포장 비닐 소재 뭐예요?", "매장은 어느 나라에 있어요?", "이 회사 중국산이에요?",
  // 묻는 말이 아니다.
  "얇네", "두껍네요", "비치잖아요", "냄새 나네", "소재 대박", "소재 진짜 좋더라", "재질 완전 내 스타일", "환불 각", "배송 총알이네", "구김 장난 아님", "세탁하다 망함", "아 빨래해야지", "세탁 ㅇㅋ", "소재 얘기 그만", "두께 상관없어", "재입고 되면 좋겠다", "두꺼운데", "세탁소 사장인데요", "건조기 없는데",
  // 두 가지를 말하거나 남의 이야기거나 앞의 것을 가리킨다.
  "두껍고 따뜻해요?", "두꺼워요 따뜻해요", "아버님 드리려는데 두꺼워요?", "어르신이 입기에 무겁나요?", "장마철에 빨래 마를까요?", "처음 거 소재",
  // 사이즈처럼 보여도 옷 치수가 아니거나, 재서 만든 문장이 답하지 않는다.
  "M자 탈모인데 괜찮아?", "L자 다리에 잘 맞을까", "S라인 괜찮을까요?", "여름에 잘 맞을까", "내 스타일에 잘 맞을까", "웜톤한테 잘 맞을까", "폰 주머니에 잘 맞을까요?", "M 실측 알려줘 잘 맞게", "M 입으면 총 몇 센치", "M 둘레 맞아?", "사이즈표가 잘 맞나요", "M 주머니 넉넉해?", "어떤 사이즈 사야 잘 팔려요", "몇 사이즈까지 살 수 있어요", "사이즈 추천 믿어도 돼?", "L 괜찮아 보여?",
];

test("보고 있는 옷 하나의 정보를 묻는 말은 낱말 끝이 달라도 답한다", () => {
  const wrong = Object.entries(accepted).flatMap(([about, texts]) => texts.filter((text) => questionCall(text, pants, talked())?.args.about !== about));
  expect(wrong).toEqual([]);
  expect(Object.values(accepted).flat().length).toBeGreaterThanOrEqual(80);
});

test("비슷해도 뜻이 다른 말은 답하지 않는다", () => {
  expect(rejected.filter((text) => questionCall(text, pants, talked()) || fitCall(text, pants, talked()))).toEqual([]);
  expect(rejected.length).toBeGreaterThanOrEqual(80);
});

test("맞는지 묻는 말은 재고, 재서 만든 문장이 답하지 않는 것은 AI에게 넘긴다", () => {
  const fit = (text: string, looking = pants) => fitCall(text, looking, talked());
  for (const text of ["저한테 맞을까요?", "이거 잘 맞나요", "나한테 낄까요?", "저한테 헐렁할까요", "제가 입으면 클까요", "허리 맞을까요?", "M 괜찮을까요?", "L 입으면 작을까요", "S 저한테 맞아요?", "사이즈 추천해 주세요", "사이즈 좀 골라 줘", "어떤 사이즈로 해야 해요?", "어떤 사이즈 살까요", "사이즈 뭐 사야 할지 모르겠어요", "몇 사이즈 입어야 돼요"])
    expect(fit(text), text).not.toBeNull();
  expect(fit("가슴 맞을까요?", knit)).not.toBeNull();
  for (const text of [
    "이거 커요?", "M 되나요?", "이거 맞아요?", "라지 사면 돼요?", "M이랑 L 중에 뭐 사요", "M 있어요?", "M 품절이면 뭐 사야 돼요", "XXL 입으면 맞을까요", "30 사면 돼요?", "저한테 길까요?", "저한테 어울릴까요", "허벅지 낄까요?", "가슴 맞을까요?", "안에 니트 입어도 맞을까요",
    "살 찌면 작을까요", "크게 나왔어요?", "저한테 맞는 색 추천해 줘", "저한테 맞는 바지 있어요?", "저번에 산 거 작았어요", "M 사면 돼요? 색은요", "남친한테 맞을까요", "저한테 맞아요? 비쳐요?",
  ]) expect(fit(text), text).toBeNull();
});

/* 점수를 매기는 질문. 상품 화면에서 옷을 찾는 말과 취향을 말하는 말은 고르지 않고, 칸이 없는 것과 사이즈를 묻는 말은 모두 고른다. */
test("score/questions.ts의 말", () => {
  const others = [...searchQuestions, ...outfitQuestions, ...tasteQuestions, ...notTastes].map(({ text }) => text).concat(twoWishes, judgedByPeople);
  for (const looking of [pants, knit, { ...pants, kind: "outer" as const, type: "코트" }, { ...pants, kind: "skirt" as const, type: "미니스커트" }, { ...pants, kind: "dress" as const, type: "원피스" }]) {
    expect(others.filter((text) => questionCall(text, looking, talked())), looking.type).toEqual([]);
    expect(others.filter((text) => fitCall(text, looking, talked())), looking.type).toEqual([]);
  }
  expect(notStatedQuestions.filter((text) => !questionCall(text, pants, talked()))).toEqual([]);
  for (const { text, asked } of sizeQuestions) expect(fitCall(text, pants, talked())?.args, text).toEqual(asked ? { size: asked } : {});
});
