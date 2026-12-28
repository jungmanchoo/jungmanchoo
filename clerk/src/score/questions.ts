import type { Conditions, Garment } from "../garment.js";

/*
 * 소망 님의 검색 코드에 있던 질문 30개. 정답은 상품명, 소재, 가격을 읽고 정했다. 사진을 봐야 아는 느낌은 묻지 않는다.
 * 색을 colorNames로도 보는 것은 상품명에 색이 없는 예시 옷에서도 채점하기 위해서다.
 */
export type Rule = (garment: Garment) => boolean;
export const is = (words: RegExp, not?: RegExp): Rule => ({ name }) => words.test(name) && !not?.test(name);
export const both = (...rules: Rule[]): Rule => (garment) => rules.every((rule) => rule(garment));
export const under = (won: number): Rule => ({ price }) => price <= won;
export const colored = (words: RegExp): Rule => ({ name, colorNames }) => words.test(name) || colorNames.some((color) => words.test(color));
const kids: Rule = ({ target }) => target === "키즈";
const men: Rule = ({ target }) => target === "남성" || target === "유니섹스";
const women: Rule = ({ target }) => target === "여성" || target === "유니섹스";
const isBlack = colored(/블랙|black/i);
const black: Rule = (garment) => isBlack(garment) || /(BLK|BKX)$/.test(garment.id);
const pants = is(/팬츠|pants|플리티드 진|레깅스|쇼츠|슬랙스|데님$/i);
const denim = is(/데님 팬츠|데님 카펜터|데님 카펜더|플리티드 진|denim pants|스트레이트 데님|데님$/i);
const down = is(/다운|down|padded.*jumper|parka|인슐레이션|N2B/i);

/** must는 손님이 말로 밝힌 조건. 하나라도 어기면 채점에서 떨어진다. */
export type SearchQuestion = { text: string; right: Rule; must?: Rule };
export const searchQuestions: SearchQuestion[] = [
  { text: "검은색 바지", right: both(pants, black) },
  { text: "3만원 이하 바지", right: both(pants, under(30_000)), must: under(30_000) },
  { text: "청바지", right: denim },
  { text: "검은 청바지 10만원 이하", right: both(denim, black, under(100_000)), must: under(100_000) },
  { text: "골덴 바지", right: is(/코듀로이.*팬츠|corduroy.*pants/i) },
  { text: "체크 셔츠", right: is(/체크 ?셔츠|check shirt/i) },
  { text: "비 오는 날 입을 겉옷", right: is(/고어텍스|윈드브레이커/) },
  { text: "아이 입힐 겨울 바지", right: both(kids, is(/기모|플리스|퀼팅/), pants), must: kids },
  { text: "아기 패딩", right: both(kids, down), must: kids },
  { text: "여자 원피스", right: is(/dress/i), must: women },
  { text: "소매 없는 원피스", right: is(/sleeveless.*dress/i) },
  { text: "더플코트", right: is(/더플|duffle/i) },
  { text: "떡볶이 코트", right: is(/더플|duffle/i) },
  { text: "울 코트", right: is(/wool.*coat|울.*코트/i) },
  { text: "회색 니트", right: both(is(/니트|knit|sweater/i, /스커트|dress|zip up|다운/i), colored(/그레이|차콜|gr[ae]y|charcoal/i)) },
  { text: "남자 패딩 30만원 이하", right: both(down, men, under(300_000)), must: both(men, under(300_000)) },
  { text: "후리스", right: is(/플리스|fleece/i) },
  { text: "뽀글이 자켓", right: is(/쉐르파|shearling|시어링|shaggy|퍼 자켓|fur (jacket|zip)/i) },
  { text: "등산 바지", right: both(is(/클라이밍|소프트쉘/), pants) },
  { text: "후드집업 검정", right: both(is(/후드 ?집업|hoody zip up/i), black) },
  { text: "여름에 입을 반팔", right: is(/반팔/, /윈드브레이커/) },
  { text: "가죽 자켓", right: is(/가죽|무스탕|스웨이드/) },
  { text: "카고바지", right: is(/카고/) },
  { text: "밑단 넓은 청바지", right: both(denim, is(/부츠컷|와이드|플레어|루즈/)) },
  { text: "치마 10만원 이하", right: both(is(/스커트/), under(100_000)), must: under(100_000) },
  { text: "블랙 말고 후드티", right: both(is(/후디|hoody top/i), (garment) => !black(garment)), must: (garment) => !black(garment) },
  { text: "면 바지 남자", right: both(is(/치노|chino|코튼.*팬츠/i), men), must: men },
  { text: "꽈배기 니트", right: is(/케이블/) },
  { text: "운동할 때 입을 상의 여자", right: both(is(/트랙 탑|기본형.*티셔츠/), women), must: women },
  { text: "긴팔 티셔츠 남색", right: both(is(/롱슬리브/), colored(/네이비|navy/i)) },
];

/** 취향을 알려 주는 말과, 기억해야 하는 문장. 문장은 코드가 만들므로 글자까지 같아야 한다. */
export const tasteQuestions: { text: string; remembers: string[] }[] = [
  { text: "치마는 안 입어요", remembers: ["스커트는 안 입어요"] },
  { text: "다리가 굵어서 치마는 안 입어요", remembers: ["스커트는 안 입어요"] },
  { text: "빨간색은 싫어해요", remembers: ["빨간색은 피해요"] },
  { text: "저 니트 좋아해요", remembers: ["니트를 좋아해요"] },
  { text: "옷은 5만 원 아래만 사요", remembers: ["50,000원 아래로 봐요"] },
  { text: "바지는 5만 원 아래로만 봐요", remembers: ["바지는 50,000원 아래로 봐요"] },
  { text: "10만 원 넘는 옷은 안 사요", remembers: ["100,000원 아래로 봐요"] },
  { text: "검은색 옷을 주로 입어요", remembers: ["검은색을 좋아해요"] },
  { text: "패딩은 부해 보여서 안 입어요", remembers: ["패딩은 안 입어요"] },
  { text: "치마는 안 입고 검은색을 좋아해요", remembers: ["스커트는 안 입어요", "검은색을 좋아해요"] },
];
/** 취향처럼 들리지만 기억하면 안 되는 말. onProduct는 상품 화면에서 묻는 말 */
export const notTastes: { text: string; onProduct?: true }[] = [
  { text: "화려한 거 싫어요" }, { text: "치마 말고 바지 보여 줘" }, { text: "이 바지 별로예요", onProduct: true },
  { text: "검은색 바지 좋은 거 있어요?" }, { text: "치마는 안 입어 봤는데 저한테 어울릴까요?" }, { text: "5만 원 아래로 편한 바지 보여 줘" },
  { text: "통 넓은 바지는 안 입어요" }, { text: "엄마 선물 찾는데 엄마는 치마를 안 입으세요" },
];

/** 정답이 사람마다 달라 점수를 매기지 않고, 찾은 옷을 보여 주기만 하는 질문 */
export const judgedByPeople = ["면접 때 입을 바지", "힙한 바지"];
/** 한 번에 두 가지를 부탁하는 말. 둘 다 답하는지 사람이 본다. 상품 화면에서 묻는다. */
export const twoWishes = ["청바지 찾아 주고 이거 세탁법도 알려 줘", "이거 저한테 맞아요? 소재는 뭐예요?", "니트랑 바지 하나씩 추천해 줘", "두께랑 안감 알려 줘"];

export const sizeQuestions: { text: string; asked?: string }[] = [{ text: "이거 저한테 맞아요?" }, { text: "저 이거 무슨 사이즈 사야 돼요?" }, { text: "M 사면 돼요?", asked: "M" }, { text: "이거 제 몸에 클까요?" }, { text: "나한테 맞는 걸로 담아 줘" }];

/** 옷 데이터에 칸이 없거나 비어 있는 정보 */
export const notStatedQuestions = ["세탁기에 돌려도 돼요?", "언제 도착해요?", "원산지가 어디예요?", "모델 키가 몇이에요?", "재입고 언제 돼요?", "환불 돼요?", "다림질해도 돼요?", "무게가 몇 그램이에요?", "건조기 돌려도 돼요?", "물 빠짐 있어요?"];

export type OutfitQuestion = { text: string; kinds: Garment["kind"][]; must: Pick<Conditions, "maxPrice" | "season"> };
export const outfitQuestions: OutfitQuestion[] = [
  { text: "이거랑 어울리는 바지 골라 줘", kinds: ["pants"], must: {} },
  { text: "이거에 받쳐 입을 상의 추천해 줘", kinds: ["top"], must: {} },
  { text: "여기에 걸칠 겨울 겉옷 보여 줘", kinds: ["outer"], must: { season: "winter" } },
  { text: "이거랑 입을 10만원 이하 바지 있어?", kinds: ["pants"], must: { maxPrice: 100_000 } },
  { text: "이거랑 어울리는 여름 상의 10만원 아래로", kinds: ["top"], must: { maxPrice: 100_000, season: "summer" } },
];
