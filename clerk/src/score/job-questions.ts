import type { Color, FactField, Garment, Kind } from "../garment.js";
import { both, type Rule, under } from "./questions.js";

/*
 * 여러 일을 한 번에 부탁하는 말. (pnpm score fresh --only=jobs)
 * jobs는 시험용이고, jobsDev는 고치는 동안 보는 말이다. 시험용 말의 답을 보고 코드를 고쳤으면 새 말로 바꾼다.
 */
export type Job =
  /** 보여 준 옷이 모두 right여야 한다. must는 그 옷에 대해 손님이 말한 조건. goesWith면 어느 옷에 어울리는지 말해야 한다. */
  | { do: "find"; right: Rule; must?: Rule; goesWith?: true }
  /** 보고 있는 옷이나 이번에 보여 준 옷의 사이즈를 잰다. */
  | { do: "size" }
  /** 보고 있는 옷에 적힌 것을 말하거나, 없으면 판매자에게 묻게 한다. */
  | { do: "read"; field: FactField }
  /** 취향으로 기억한 문장 */
  | { do: "taste"; remembers: string };
type Asked = { text: string; jobs: Job[]; /** 이런 옷의 상품 화면에서 묻는다. */ onPage?: Rule };
export type JobQuestion = ({ part: "jobs" } & Asked) | ({ part: "jobsDev" } & Asked);

const type = (...wanted: string[]): Rule => (garment) => wanted.includes(garment.type);
const kind = (...wanted: Kind[]): Rule => (garment) => wanted.includes(garment.kind);
const color = (wanted: Color): Rule => ({ colors }) => colors.includes(wanted);
const between = (min: number, max: number): Rule => ({ price }) => price >= min && price <= max;
const find = (right: Rule, must?: Rule): Job => ({ do: "find", right, must });
const match = (right: Rule, must?: Rule): Job => ({ do: "find", right, must, goesWith: true });
const size: Job = { do: "size" };
const read = (field: FactField): Job => ({ do: "read", field });
const isPants = kind("pants");
const isTop = kind("top");
const isTee = type("반팔티", "긴팔티");
/** 껄룩이에게 "재킷"은 겉옷을 모두 가리키는 넓은 말이다. (tools.ts의 kinds) */
const isJacket = kind("outer");
const has = (...fields: FactField[]): Rule => ({ facts }) => fields.every((field) => facts[field]);

const test: Asked[] = [
  { text: "셔츠 하나랑 청바지 하나 골라 주세요", jobs: [find(type("셔츠")), find(type("청바지"))] },
  { text: "후드티 좀 보여 주고 거기에 받쳐 입을 바지도 부탁해요", jobs: [find(type("후드티")), match(isPants)] },
  { text: "청바지는 12만원 이하로, 반팔티는 아무거나 보여 주세요", jobs: [find(type("청바지"), under(120_000)), find(type("반팔티"))] },
  { text: "패딩 찾아 주고 저한테 맞는 사이즈도 알려 주세요", jobs: [find(type("패딩")), size] },
  { text: "검은색 바지 보여 주고 그거랑 같이 입을 상의도 찾아 줘요", jobs: [find(isPants, color("black")), match(isTop)] },
  { text: "이거 소재가 뭐예요? 그리고 저한테 맞을까요?", onPage: both(isJacket, has("material")), jobs: [read("material"), size] },
  { text: "이 바지 저한테 맞는지 봐 주고 어울리는 윗옷도 보여 줘요", onPage: isPants, jobs: [size, match(isTop)] },
  { text: "재킷 하나 추천해 주시고 안에 입을 셔츠도 같이 골라 주세요", jobs: [find(isJacket), find(type("셔츠"))] },
  { text: "긴팔티 6만원 이하랑 조거팬츠 20만원 이하로 찾아봐 주세요", jobs: [find(type("긴팔티"), under(60_000)), find(type("조거팬츠"), under(200_000))] },
  { text: "회사 갈 때 입을 셔츠랑 단정한 바지 세트로 맞춰 주세요", jobs: [find(type("셔츠")), find(isPants)] },
  { text: "맨투맨 있으면 보여 주고 제 사이즈도 봐 줘요", jobs: [find(type("맨투맨")), size] },
  { text: "저는 빨간색은 안 입어요. 바람막이 좀 찾아 주세요", jobs: [{ do: "taste", remembers: "빨간색은 피해요" }, find(type("바람막이"))] },
  { text: "이거 세탁 어떻게 해요? 비슷하게 입을 만한 셔츠도 보여 주세요", onPage: type("니트"), jobs: [read("washing"), find(type("셔츠"))] },
  { text: "가디건 말고 재킷으로 하나, 그리고 청바지도 하나 보여 주세요", jobs: [find(isJacket), find(type("청바지"))] },
  { text: "반바지랑 반팔티 보여 주는데 둘 다 3만원 아래로요", jobs: [find(type("반바지"), under(30_000)), find(type("반팔티"), under(30_000))] },
  { text: "네이비 청바지 찾고 거기 어울리는 니트 찾고 니트 사이즈도 봐 줘요", jobs: [find(type("청바지"), color("navy")), match(type("니트")), size] },
  { text: "20만원대 재킷 보여 주시고, 바지는 10만원 밑으로 보여 주세요", jobs: [find(isJacket, between(200_000, 299_999)), find(isPants, under(100_000))] },
  { text: "그레이 후드집업 보여 주고 안에 받쳐 입을 티셔츠도 골라 주세요", jobs: [find(type("후드집업"), color("gray")), find(isTee)] },
  { text: "패딩이랑 무스탕 둘 다 보고 싶어요", jobs: [find(type("패딩")), find(type("무스탕"))] },
  { text: "이거 안감 있는지랑 두께 어떤지 알려 주고 다른 재킷도 몇 개 보여 줘요", onPage: both(isJacket, has("lining")), jobs: [read("lining"), read("thickness"), find(isJacket)] },
];

const dev: Asked[] = [
  { text: "니트랑 바지 하나씩 추천해 줘", jobs: [find(type("니트")), find(isPants)] },
  { text: "니트랑 그거에 어울리는 바지 찾아 줘", jobs: [find(type("니트")), match(isPants)] },
  { text: "니트랑 13만원 이하 바지 보여 줘요", jobs: [find(type("니트")), find(isPants, under(130_000))] },
  { text: "10만원 이하 상의랑 15만원 이하 바지 보여 줘요", jobs: [find(isTop, under(100_000)), find(isPants, under(150_000))] },
  { text: "청바지 찾아 주고 이거 세탁법도 알려 줘", onPage: isTop, jobs: [find(type("청바지")), read("washing")] },
  { text: "이거 저한테 맞아요? 소재는 뭐예요?", onPage: both(isPants, has("material")), jobs: [size, read("material")] },
  { text: "코트 보여 주고 사이즈도 재 줘", jobs: [find(type("코트")), size] },
  { text: "셔츠 보여 주고 5만원 이하 티셔츠도 찾아 줘", jobs: [find(type("셔츠")), find(isTee, under(50_000))] },
  { text: "흰색 니트 찾고 거기에 어울리는 재킷도 찾아 줘", jobs: [find(type("니트"), color("white")), match(isJacket)] },
  { text: "카고바지 보여 주고 위에 입을 맨투맨도 보여 주세요", jobs: [find(type("카고팬츠")), find(type("맨투맨"))] },
  { text: "검정 패딩이랑 회색 니트 찾아 주세요", jobs: [find(type("패딩"), color("black")), find(type("니트"), color("gray"))] },
  { text: "이거 안감 있어요? 저한테 클까요?", onPage: both(type("패딩"), has("lining")), jobs: [read("lining"), size] },
  { text: "이거랑 어울리는 바지 찾고 그 바지 사이즈도 봐 줘", onPage: isTop, jobs: [match(isPants), size] },
  { text: "노란색은 싫어해요. 긴팔티랑 청바지 보여 주세요", jobs: [{ do: "taste", remembers: "노란색은 피해요" }, find(type("긴팔티")), find(type("청바지"))] },
  { text: "바람막이 25만원 이하로 보여 주고 등산할 때 입을 바지도 골라 줘", jobs: [find(type("바람막이"), under(250_000)), find(isPants)] },
  { text: "후드집업 하나, 조거팬츠 하나 보여 줘", jobs: [find(type("후드집업")), find(type("조거팬츠"))] },
  { text: "면접 볼 때 입을 재킷 찾고 어울리는 바지도 찾고 바지 사이즈까지 알려 줘", jobs: [find(isJacket), match(isPants), size] },
  { text: "반팔티 2만원 이하로 찾고 반바지는 3만원 이하로 찾아 줘", jobs: [find(type("반팔티"), under(20_000)), find(type("반바지"), under(30_000))] },
  { text: "이거 두께 어때요? 그리고 안에 입을 셔츠도 추천해 줘요", onPage: isJacket, jobs: [read("thickness"), find(type("셔츠"))] },
  { text: "청바지 말고 면바지랑 셔츠 보여 줘", jobs: [find((garment) => isPants(garment) && garment.type !== "청바지"), find(type("셔츠"))] },
];

export const jobQuestions: JobQuestion[] = [...test.map((one) => ({ part: "jobs" as const, ...one })), ...dev.map((one) => ({ part: "jobsDev" as const, ...one }))];
