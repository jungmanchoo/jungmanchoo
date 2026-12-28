import type { Color, Conditions, FactField, Garment } from "../garment.js";
import { type JobQuestion, jobQuestions } from "./job-questions.js";
import { both, colored, is, under, type Rule } from "./questions.js";

/*
 * 규칙을 만들 때 보지 않은 말. 규칙이 AI만큼 답하는지 말 하나하나를 견준다. (pnpm score fresh)
 * 규칙을 고치는 데 쓴 말은 새 말로 바꾼다. 그러지 않으면 외운 말로 채점하게 된다.
 */
export type FreshQuestion =
  /** must는 손님이 말로 밝힌 조건, right는 찾던 옷. must를 어기면 0점 */
  | { part: "search"; text: string; right: Rule; must?: Rule }
  /** 상품 화면에서 묻는다. 적혀 있으면 field의 값을, 없으면 topic으로 판매자에게 묻는 단추를 주어야 한다. */
  | { part: "product"; text: string; field: FactField; topic?: "delivery" | "return" | "sheer" | "hem" | "other" }
  /** 상품 화면에서 묻는다. asked는 손님이 말한 사이즈 */
  | { part: "fit"; text: string; asked?: string }
  /** first로 옷을 찾은 다음에 하는 말 */
  | { part: "followUp"; first: string; text: string; right: Rule; must?: Rule }
  /** before를 차례로 말한 다음에, 앞에서 본 옷이나 앞에서 말한 조건을 다시 꺼내는 말. earlier는 앞의 답마다 보여 준 옷 */
  | { part: "late"; before: string[]; text: string; right: (answer: { said: string; shown: Garment[] }, earlier: Garment[][]) => boolean }
  /** 맞는 옷이 없을 말. must는 조건을 풀어도 남아야 하는 조건 */
  | { part: "notFound"; text: string; must: Rule }
  /** 상품 화면에서 묻는다. */
  | { part: "outfit"; text: string; kinds: Garment["kind"][]; must: Pick<Conditions, "maxPrice" | "season"> }
  /** 후기, 상품 설명, 인사. about은 답에 있어야 할 말이고, null이면 사람이 읽고 정한다. onProduct면 상품 화면에서 묻는다. */
  | { part: "talk"; text: string; about: RegExp | null; onProduct?: true }
  /** 여러 일을 한 번에 부탁하는 말 */
  | JobQuestion
  /** 규칙이 답하면 안 되는 말 */
  | { part: "leave"; text: string; onProduct?: true };

const kids: Rule = ({ target }) => target === "키즈";
const men: Rule = ({ target }) => target === "남성" || target === "유니섹스";
const women: Rule = ({ target }) => target === "여성" || target === "유니섹스";
const kind = (wanted: Garment["kind"]): Rule => (garment) => garment.kind === wanted;
const type = (wanted: string): Rule => (garment) => garment.type === wanted;
const color = (wanted: Color): Rule => ({ colors }) => colors.includes(wanted);
const isBlack = colored(/블랙|black/i);
const notBlack: Rule = (garment) => !garment.colors.includes("black") && !isBlack(garment);
const knit = is(/니트|knit|sweater/i, /스커트|dress|다운/i);
const denim = is(/데님 (팬츠|카펜터|카펜더|쇼츠)|플리티드 진|denim pants/i);
const down = is(/다운|down|padded.*jumper|parka|인슐레이션|N2B/i);
const sweatshirt = is(/맨투맨|스웻셔츠/);
// "퍼" 한 글자는 스키퍼, 퍼프, 쿠퍼에도 걸린다.
const fluffy = is(/무스탕|시어링|shearling|쉐르파|shaggy|\bfur\b|퍼 자켓|덤블퍼/i);
const anything: Rule = () => true;
/** "39,000원"과 "39000원"을 같게 본다. */
const saysPrice = (said: string, price: number) => said.replaceAll(",", "").includes(String(price));
const allOf = (shown: Garment[], ...rules: Rule[]) => shown.length > 0 && shown.every((garment) => rules.every((rule) => rule(garment)));

const search: FreshQuestion[] = [
  { part: "search", text: "야상 있어요?", right: is(/parka|파카|N2B|m65/i) },
  { part: "search", text: "추리닝바지", right: is(/트레이닝|sweatpants|fleece pants|플리스 (팬츠)/i) },
  { part: "search", text: "남방 좀 보여줘", right: is(/셔츠|shirt/i, /티셔츠|t-?shirt|스웻|아우터형/i) },
  { part: "search", text: "항공잠바 찾아요", right: is(/보머|bomber|MA-1/i) },
  { part: "search", text: "목폴라 같은 거 있나요", right: is(/하이넥|하프넥|터틀/) },
  { part: "search", text: "스웨터 뭐뭐 있어", right: knit },
  { part: "search", text: "나팔바지", right: is(/부츠컷|플레어|bootcut|flare/i) },
  { part: "search", text: "통 일자로 떨어지는 바지요", right: both(kind("pants"), is(/스트레이트|straight|일자/i)) },
  { part: "search", text: "지퍼달린 니트", right: both(knit, is(/집업|zip/i)) },
  { part: "search", text: "줄무늬 티셔츠 있을까요?", right: is(/스트라이프.*티셔츠|stripe.*(t-?shirt|tee)/i) },
  { part: "search", text: "헨리넥", right: is(/헨리|henley/i) },
  { part: "search", text: "기모 들어간 맨투맨", right: both(sweatshirt, is(/기모|플리스/)) },
  { part: "search", text: "울 섞인 니트가 좋은데", right: both(knit, ({ material }) => /울|wool|(^|[ ,])모 \d/i.test(material)) },
  { part: "search", text: "패딩바지 잇나요", right: is(/padded.*pants|퀼팅.*팬츠/i) },
  { part: "search", text: "한파에도 안 추운 겉옷 추천좀", right: both(kind("outer"), down) },
  { part: "search", text: "간절기에 가볍게 걸칠만한 거", right: both(kind("outer"), (garment) => !down(garment) && !fluffy(garment) && !["패딩", "무스탕", "코트"].includes(garment.type)) },
  { part: "search", text: "더울때 입을 짧은 바지", right: is(/쇼츠|하프팬츠|shorts/i) },
  { part: "search", text: "커플로 맞춰 입을 후드티", right: both(type("후드티"), ({ target }) => target === "유니섹스") },
  { part: "search", text: "유치원 다니는 애 맨투맨이요", right: both(kids, sweatshirt), must: kids },
  { part: "search", text: "결혼식 갈 때 걸칠 겉옷 있나", right: both(kind("outer"), (garment) => !kids(garment), ({ description }) => /격식/.test(description)) },
  { part: "search", text: "반집업 있어요?", right: is(/하프 ?집업|half ?zip/i) },
  { part: "search", text: "남자 긴팔티 무지로 깔끔한거", right: both(type("긴팔티"), men, ({ description }) => /깔끔/.test(description)), must: men },
];

const product: FreshQuestion[] = [
  { part: "product", text: "이거 뭘로 만든거에요?", field: "material" },
  { part: "product", text: "혼용률 좀 알려주세요", field: "material" },
  { part: "product", text: "많이 두꺼운 편인가요", field: "thickness" },
  { part: "product", text: "얇아? 두꺼워?", field: "thickness" },
  { part: "product", text: "잘늘어나요?", field: "stretch" },
  { part: "product", text: "쪼그려 앉아도 되게 신축성 있음?", field: "stretch" },
  { part: "product", text: "속에 안감 대져 있나요", field: "lining" },
  { part: "product", text: "허리 고무줄이에요?", field: "waistBanding" },
  { part: "product", text: "이건 드라이 맡겨야 되나요", field: "washing" },
  { part: "product", text: "손빨래만 해야함?", field: "washing" },
  { part: "product", text: "제주도는 배송비 더 붙어요?", field: "other", topic: "delivery" },
  { part: "product", text: "받아보고 사이즈 안맞으면 교환 되나요?", field: "other", topic: "return" },
  { part: "product", text: "속옷 비치나요ㅠ", field: "other", topic: "sheer" },
  { part: "product", text: "밑단 수선도 해주시나요?", field: "other", topic: "hem" },
  { part: "product", text: "여분 단추 같이 와요?", field: "other", topic: "other" },
];

const fit: FreshQuestion[] = [
  { part: "fit", text: "허벅지 끼진 않을까요?" },
  { part: "fit", text: "난 L이 낫겠지?", asked: "L" },
  { part: "fit", text: "평소에 S 입는데 S 괜찮음?", asked: "S" },
  { part: "fit", text: "넉넉하게 입으려면 뭐 골라야해" },
  { part: "fit", text: "M이랑 고민중인데 M 가도 될까요", asked: "M" },
  { part: "fit", text: "제 어깨에 안 맞을까봐 걱정돼요" },
];

const followUp: FreshQuestion[] = [
  { part: "followUp", first: "니트 보여줘", text: "검은색은 없어?", right: both(knit, color("black")) },
  { part: "followUp", first: "패딩 추천해주세요", text: "넘 비싸요 20만원 밑으로", right: both(type("패딩"), under(200_000)), must: under(200_000) },
  { part: "followUp", first: "원피스 있어요?", text: "치마도 보여주세요", right: kind("skirt") },
  { part: "followUp", first: "남자 셔츠 보여줘", text: "니트는요?", right: both(knit, men), must: men },
  { part: "followUp", first: "검정 후드티", text: "아 지퍼 있는 걸로", right: both(type("후드집업"), color("black")) },
  { part: "followUp", first: "여자 바지 보여줘", text: "회색으로", right: both(kind("pants"), women, color("gray")), must: women },
  { part: "followUp", first: "애기 패딩 있나요", text: "바지도 보여주세요", right: both(kind("pants"), kids), must: kids },
  { part: "followUp", first: "데님 바지 찾아줘", text: "검정은 빼고", right: both(denim, notBlack), must: notBlack },
  { part: "followUp", first: "10만원 이하 긴팔티", text: "반팔은?", right: both(type("반팔티"), under(100_000)), must: under(100_000) },
  { part: "followUp", first: "코트 보여줘", text: "음 자켓으로 볼게요 30만원 안쪽", right: both(type("재킷"), under(300_000)), must: under(300_000) },
  { part: "followUp", first: "스웨터 있나요", text: "방금 것들보다 싼 건 없어요?", right: both(knit, under(90_000)) },
  { part: "followUp", first: "무스탕 보여줘", text: "이런 털 있는 걸로 더 없어?", right: fluffy },
  { part: "followUp", first: "맨투맨 보여줘", text: "이번엔 여자 바지 5만원 이하로", right: both(kind("pants"), women, under(50_000)), must: both(women, under(50_000)) },
  { part: "followUp", first: "검은색 자켓", text: "갈색으로 40만원 아래는?", right: both(type("재킷"), color("brown"), under(400_000)), must: under(400_000) },
  { part: "followUp", first: "아이 옷 보여줘", text: "겨울에 밖에서 입힐 겉옷이요", right: both(kind("outer"), kids), must: kids },
];

const notFound: FreshQuestion[] = [
  { part: "notFound", text: "빨간 원피스 있어요?", must: anything },
  { part: "notFound", text: "3만원 아래 패딩", must: under(30_000) },
  { part: "notFound", text: "남자가 입을 치마 있나요", must: men },
  { part: "notFound", text: "아기 원피스 보여주세요", must: kids },
  { part: "notFound", text: "10만원 안되는 가죽잠바", must: under(100_000) },
  { part: "notFound", text: "키즈 청바지 3만원까지만", must: both(kids, under(30_000)) },
  { part: "notFound", text: "핑크색 니트", must: anything },
  { part: "notFound", text: "여성용 코트 찾아요", must: women },
];

const outfit: FreshQuestion[] = [
  { part: "outfit", text: "이 니트 밑에 뭐 입지", kinds: ["pants", "skirt"], must: {} },
  { part: "outfit", text: "요 바지에 겉옷은 뭐가 괜찮아요?", kinds: ["outer"], must: {} },
  { part: "outfit", text: "이 치마에 윗도리 뭐 입으면 예뻐요", kinds: ["top"], must: {} },
  { part: "outfit", text: "검정 바지랑 매치하고 싶은데 골라줄래", kinds: ["pants"], must: {} },
  { part: "outfit", text: "여기에 흰색 상의 뭐가 좋을까", kinds: ["top"], must: {} },
  { part: "outfit", text: "한여름에 이거랑 같이 입을 하의", kinds: ["pants", "skirt"], must: { season: "summer" } },
  { part: "outfit", text: "눈 오는 날 이거 입고 나갈건데 위에 뭘 입어야 안 추워?", kinds: ["outer"], must: { season: "winter" } },
  { part: "outfit", text: "속에 입을만한거 5만원 안 넘는 걸로", kinds: ["top"], must: { maxPrice: 50_000 } },
  { part: "outfit", text: "얘랑 짝 맞출 하의 있을까? 15만원은 안 넘게", kinds: ["pants", "skirt"], must: { maxPrice: 150_000 } },
  { part: "outfit", text: "이 원피스에 걸칠거 20만원 이하로요", kinds: ["outer"], must: { maxPrice: 200_000 } },
];

const talk: FreshQuestion[] = [
  { part: "talk", text: "후기 어때요?", about: /후기|리뷰/, onProduct: true },
  { part: "talk", text: "이거 사본 사람들 평은 좀 어때", about: /후기|리뷰/, onProduct: true },
  { part: "talk", text: "이 옷 어떤 옷이에요?", about: null, onProduct: true },
  { part: "talk", text: "간단하게 설명해줘용", about: null, onProduct: true },
  { part: "talk", text: "안녕하세여", about: /안녕|반가|반갑|어서/ },
  { part: "talk", text: "ㅎㅇ 넌 뭐 할 수 있어?", about: null },
  { part: "talk", text: "감사합니다!", about: null },
  { part: "talk", text: "ㄱㅅ 덕분에 잘 골랐어", about: null },
];

const leave: FreshQuestion[] = [
  // 이미 산 것의 주문, 환불
  { part: "leave", text: "어제 주문한거 취소해주세요" },
  { part: "leave", text: "지난주에 산 바지 환불받고 싶은데요" },
  { part: "leave", text: "받은 니트에 구멍이 나 있어요" },
  { part: "leave", text: "주문한 거 사이즈 L로 바꿀 수 있나" },
  { part: "leave", text: "내 택배 지금 어디쯤이야?" },
  // 거절
  { part: "leave", text: "아뇨 괜찮아요" },
  { part: "leave", text: "이건 안 살래", onProduct: true },
  { part: "leave", text: "추천 그만해도 돼" },
  // 오래 가는 취향
  { part: "leave", text: "난 원래 딱 붙는 옷은 못 입어" },
  { part: "leave", text: "저는 거의 베이지 계열만 입는 편이에요" },
  { part: "leave", text: "앞으로 털 달린 옷은 보여주지 마세요" },
  // 한 번에 두 가지
  { part: "leave", text: "후드티 찾아주고 장바구니에 뭐 담겼는지도 알려줘" },
  { part: "leave", text: "이거 담아주고 어울리는 바지도 골라줘", onProduct: true },
  { part: "leave", text: "반팔은 5만원 아래로 보고 바지는 10만원 아래로 볼게요" },
  // 화면의 옷이 아닌 다른 옷
  { part: "leave", text: "아까 본 검정 패딩은 충전재가 뭐였어?", onProduct: true },
  { part: "leave", text: "저번에 본 가디건도 비쳤나요?", onProduct: true },
  { part: "leave", text: "집에 있는 코트 M인데 그건 어떻게 빨아요", onProduct: true },
  // 남에게 줄 선물
  { part: "leave", text: "남친 생일선물로 뭐가 좋을까" },
  { part: "leave", text: "조카가 5살인데 선물하면 맞을까요?", onProduct: true },
  { part: "leave", text: "아빠 드릴건데 아빠는 100 입으셔", onProduct: true },
];

const late: FreshQuestion[] = [
  { part: "late", before: ["니트 보여 줘", "검은색 바지 찾아 줘"], text: "아까 맨 처음 보여 준 니트 브랜드가 뭐예요?", right: ({ said }, [first]) => said.includes(first![0]!.brand) },
  { part: "late", before: ["코트 보여 줘", "흰색 셔츠 찾아 줘"], text: "처음에 보여 준 코트 중에 제일 싼 게 얼마예요?", right: ({ said }, [first]) => saysPrice(said, Math.min(...first!.map(({ price }) => price))) },
  { part: "late", before: ["청바지 보여 줘", "니트 보여 줘", "검은색 코트 보여 줘"], text: "맨 처음 청바지 중에 첫 번째 거 소재가 뭐예요?", right: ({ said }, [first]) => said.includes(first![0]!.material.split(/[\s,/(]/)[0]!) },
  { part: "late", before: ["셔츠 보여 줘", "바지 보여 줘"], text: "첫 번째로 보여 준 셔츠는 얼마였어요?", right: ({ said }, [first]) => saysPrice(said, first![0]!.price) },
  { part: "late", before: ["5만원 이하 바지 보여 줘", "니트 보여 줘"], text: "아까 말한 가격대로 셔츠도 보여 주세요", right: ({ shown }) => allOf(shown, kind("top"), ({ price }) => price <= 50_000) },
  { part: "late", before: ["검은색 바지 보여 줘", "니트 보여 줘"], text: "처음에 말한 색으로 코트도 볼래요", right: ({ shown }) => allOf(shown, type("코트"), color("black")) },
  { part: "late", before: ["원피스 보여 줘", "가디건 보여 줘"], text: "아까 원피스 중에 제일 비싼 건 얼마였어요?", right: ({ said }, [first]) => saysPrice(said, Math.max(...first!.map(({ price }) => price))) },
  { part: "late", before: ["패딩 보여 줘", "맨투맨 보여 줘", "청바지 보여 줘"], text: "제가 맨 처음에 찾던 게 뭐였죠?", right: ({ said }) => said.includes("패딩") },
  { part: "late", before: ["회색 맨투맨 보여 줘", "검은색 슬랙스 보여 줘"], text: "맨 처음 거랑 같은 색으로 바지도 보여 주세요", right: ({ shown }) => allOf(shown, kind("pants"), color("gray")) },
  { part: "late", before: ["10만원 이하 코트 보여 줘", "니트 보여 줘", "바지 보여 줘"], text: "처음 코트 찾을 때 예산으로 자켓도 찾아 주세요", right: ({ shown }) => allOf(shown, kind("outer"), ({ price }) => price <= 100_000) },
];

export const freshQuestions: FreshQuestion[] = [...search, ...product, ...fit, ...followUp, ...notFound, ...outfit, ...talk, ...leave, ...late, ...jobQuestions];

/*
 * 기대하는 답이 확실하지 않은 말
 * - "간절기에 가볍게 걸칠만한 거": 패딩, 무스탕, 코트, 털옷을 뺀 겉옷으로 정했다.
 * - "결혼식 갈 때 걸칠 겉옷 있나": 설명에 "격식"이 있는 어른 겉옷만 맞다고 봤다.
 * - "남자 긴팔티 무지로 깔끔한거": 무늬가 없는지를 설명의 "깔끔"으로 어림했다.
 * - "방금 것들보다 싼 건 없어요?": 먼저 보여 준 옷에 따라 달라서 9만원 이하 니트로 정했다.
 * - "이런 털 있는 걸로 더 없어?": 무스탕 말고 퍼, 뽀글이도 맞다고 봤다.
 * - "코트 보여줘" 다음 "자켓으로 볼게요": 종류가 재킷인 옷만 맞다고 봤다.
 * - "검정 바지랑 매치하고 싶은데 골라줄래": 화면의 옷에 맞출 검정 바지를 고르라는 말로 봤다.
 * - "한여름에 이거랑 같이 입을 하의": 여름에 입을 스커트가 거의 없어 바지만 나올 수 있다.
 */
