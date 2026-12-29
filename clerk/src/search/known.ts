import { isRecord } from "../contract.js";
import type { Conversation } from "../conversations.js";
import { mainPart } from "../fit/room.js";
import { findSize } from "../fit/words.js";
import type { Prepared } from "../fixed.js";
import type { Garment } from "../garment.js";
import { type Shopper, wearerOf } from "../shopper.js";
import { namesOther, saidBefore } from "../tools.js";
import { types } from "./conditions.js";
import { isPlainSearch } from "./plain.js";
import { readQuery } from "./read-query.js";
import { readReviewWish } from "./review-wish.js";
import { colorWords, garmentWords, kindWords, longestFirst, reviewTopics, typeWords } from "./words.js";

/*
 * 상품 질문, 사이즈 질문, 후기에 어떤 말이 있는지 묻는 말, 다른 이름으로 옷을 찾는 첫 말, 찾은 다음에 하나만 바꾸는 말에 AI 없이 답할 도구 부름을 만든다.
 * 뜻이나 어느 옷인지가 분명하지 않으면 null이고, AI가 답한다.
 */

/** 문장부호와 띄어쓰기를 고르게 하고, "이 옷", "이 바지"처럼 보고 있는 옷을 가리키는 말을 "이거"로 바꾼다. "바지" 화면의 "이 셔츠"와 "이 옷걸이"는 그대로 둔다. */
function spoken(text: string, looking: Garment): string {
  const own = longestFirst(ownWords(looking));
  return text.replace(/[\s?.!~,]+/g, " ").trim()
    .replace(new RegExp(`(?<![^ ])이 ?(?:${own.join("|")})(은|는)?(?=(?:이|가|도|를|을|에|만)?(?: |$))`, "g"), (_, particle) => (particle ? "이건" : "이거"));
}
const ownWords = ({ kind, type }: Garment) => ["옷", ...(kindWords.find((one) => one.kind === kind)?.words ?? []), ...typeWords.filter((one) => one.type === type).flatMap(({ words }) => words)];

/** 첫 말이 아니면 어느 옷인지 분명해야 한다. "이거"라고 했거나, 바로 앞 답이 이 옷을 재거나 읽은 것뿐이어야 한다. */
function isAboutPage(said: string, { id }: Garment, { turns }: Conversation): boolean {
  if (turns.length === 0 || /(?<![^ ])(?:이거|이건|이게|이걸)/.test(said)) return true;
  const calls = turns.at(-1)!.flatMap((message) => (message.role === "assistant" ? message.tool_calls ?? [] : []));
  return calls.length > 0 && calls.every((call) => call.type === "function" && (call.function.name === "measure_size" || call.function.name === "read_product") && isAbout(call.function.arguments, id));
}
/** AI가 쓴 인자는 JSON이 아닐 수 있고, 그대로 대화에 남는다. */
function isAbout(given: string, id: string): boolean {
  try {
    const args: unknown = JSON.parse(given || "{}");
    return isRecord(args) && (!args.productId || args.productId === id);
  } catch {
    return false;
  }
}

/*
 * 보고 있는 옷을 묻는 말은 낱말의 앞부분(두껍, 늘어나, 비치)으로 주제를 알아본다. 주제가 하나뿐이고, 말이 짧고,
 * 아래의 막는 말이 하나도 없을 때만 답한다. 잘못 알아듣고 답하는 것이 AI에게 넘기는 것보다 훨씬 나쁘다.
 */

/** 띄어쓰기를 고른 뒤의 글자 수. 주제 하나만 묻는 말은 25자 안팎이면 되고, 더 길면 막는 말로 다 걸러낼 수 없는 사정이나 다른 부탁이 섞인다. */
const MAX_QUESTION = 30;

type Topic = { field: string; about: string; said: RegExp };
const fiber = "(?<![가-힣])(?:순?면|울|폴리(?:에스터)?|나일론|린넨|리넨|실크|캐시미어|(?:진짜 ?)?가죽)";
const topics: Topic[] = [
  { field: "material", about: "소재", said: new RegExp(`소재(?!거리)|[재제]질|원단|옷감|혼용|섬유(?! ?유연)|무슨 ?천|${fiber}(?: ?100 ?(?:%|퍼센트|프로)|이에요|인가요|예요|이야|인지|이죠| ?맞(?:아|나|죠|는))`) },
  { field: "thickness", about: "두께", said: /두께|두껍|두꺼(?!비)|얇|도톰|두툼/ },
  { field: "stretch", about: "신축성", said: /신축|스판|늘어[나날남납]|잘 ?늘어|쭉쭉|탄력(?:성|(?=(?:이|은|도)? ?(?:있|없|좋|어|$)))/ },
  { field: "lining", about: "안감", said: /안감/ },
  { field: "waistBanding", about: "허리 밴딩", said: /[밴벤]딩|허리 ?밴드|고무줄/ },
  { field: "washing", about: "세탁", said: /[세새]탁|빨래|[손물]빨|빨(?:아|면| ?때| ?수)|드라이(?!브|기)|건조(?!해|하|한)|(?<!기)다[림려]|다리미|스팀 ?(?=다[리려]|해|가능|써|돼|되|은|$)|유연제|표백|락스|세제(?=(?:는|로|를)? ?(?:뭐|뭘|어떤|써|쓰|$))|물 ?빠|색 ?빠|이염|(?<![가-힣])물 ?들/ },
  { field: "other", about: "비침", said: /비(?:치(?=나|는|지|죠|니|냐|려|면|겠|네|잖|기)|침|쳐|칠|춰)|시스루|(?<![가-힣])속 ?(?:이 )?보[이여]/ },
  { field: "other", about: "배송", said: /배송|도착|발송|출고|언제 ?(?:와|오|받)/ },
  { field: "other", about: "교환과 환불", said: /교환|환불|반품/ },
  { field: "other", about: "재입고", said: /재 ?입고|입고 ?(?:예정|언제)|언제 ?입고|다시 ?들어[오와]/ },
  { field: "other", about: "원산지", said: /원산지|제조국|어느 ?나라|어디 ?(?:산|제)|어디서 ?만[든드들]|중국산|국산/ },
  { field: "other", about: "모델 키", said: /모델.{0,4}(?:키|신장)/ },
  { field: "other", about: "무게", said: /(?<!몸)무게|무겁|무거[운워울]|가볍(?!게)|가벼[운워울]/ },
  // 아래는 어느 칸에도 없는 것. 그 밖의 정보가 있으면 AI가 읽고, 없으면 판매자에게 묻게 한다.
  { field: "other", about: "보풀", said: /보풀/ },
  { field: "other", about: "구김", said: /구김|구겨/ },
  { field: "other", about: "냄새", said: /냄새/ },
  { field: "other", about: "정전기", said: /정전기/ },
];
const topicsIn = (said: string) => topics.filter((one) => one.said.test(said));

/** 받침이 이것인 모든 글자를 담은 정규식 조각. 4는 ㄴ, 8은 ㄹ, 20은 ㅆ */
const withFinal = (...finals: number[]) => `[${Array.from({ length: 399 }, (_, at) => finals.map((final) => String.fromCharCode(0xac00 + at * 28 + final)).join("")).join("")}]`;
const garmentNouns = longestFirst([...garmentWords, "양말", "신발", "운동화", "구두", "부츠", "모자", "가방", "벨트", "내복", "이너", "스타킹", "목도리", "장갑", "잠옷", "수영복", "정장", "옷걸이"]).join("|");
const garmentNames = new RegExp(`${garmentNouns}|(?<![가-힣])티(?![가-힣])`, "g");

/** 하나라도 있으면 AI에게 넘기는 말과 그 까닭 */
type Blocker = [why: string, said: RegExp];
const blockers: Blocker[] = [
  ["다른 옷이나 앞의 것을 가리킨다", new RegExp(`[그저][거건게걸]|(?<![가-힣])그(?![가-힣])|(?<![가-힣])저 (?=옷|거|${garmentNouns})|아까|이전|방금|전에|번째|첫|마지막|위에|아래|왼|오른|다른|나머지|둘 ?다|셋|모두|전부|각각|그 ?중|거기|저기|걔|쟤|처음|먼저|저번|(?:어느|어떤) ?(?:거|것|게|옷|쪽)`)],
  ["견준다", /(?<![가-힣])[더덜](?![가-힣])|보다|만큼|비슷|똑같|같은|차이|비교|말고|빼고|제외|대신|아니면|아니고|말[곤구]/],
  ["다른 옷을 찾는다", /추천|찾|검색|구해|골라 ?[줘주]|보여 ?[줘주줄]|어울|코디|받쳐|매치|같이 ?입|[뭐뭘] ?입/],
  // "두꺼운 거", "입을 바지". "두꺼운 거예요?"와 "두꺼운 건가요?"는 이 옷을 묻는 말이다.
  ["꾸미는 말이 붙은 옷을 찾는다", new RegExp(`(?<!이건)(?=${withFinal(4, 8)})[가-힣] ?(?:거(?!(?:예요|에요|죠)$)|것|건(?!조|가요$)|게|걸(?![려리릴렸])|옷(?!감)|제품|상품|${garmentNouns})`)],
  ["지난 일이다", new RegExp(`(?![있겠])${withFinal(20)}`)],
  ["주문했거나 받은 것이다", /(?<![가-힣])산 (?:거|건|지|옷)|받(?!을)|주문(?!하면)|택배|송장|조회|추적|배송지|주소|아직|지연|늦|상태|바꾸|바꿔|바꿀|변경|취소|신청|접수|요청|알림/],
  ["남의 이야기다", namesOther],
  ["남의 이야기다", /아이(?!보리|템|비)|아기|애기|(?<![가-힣])애(?:가|한테|들)|할아버지|선생님|사장님|남자|여자|남성|여성|사람|아버님|어머님|어르신|[초중고]딩|학생|후배|선배|커플|드리려|드릴|줄 ?(?:건|거)/],
  ["늘 좋아하거나 싫어하는 것이다", /좋아[해하]|싫|선호|원래|평소|항상|(?<![가-힣])늘(?![가-힣])/],
  ["두 가지를 말한다", /랑 |하고 |그리고|(?<![가-힣])(?:또|겸)(?![가-힣])|씩|(?<![입출재])(?<=[가-힣])고 (?=[가-힣])|(?<!필)요 (?=[가-힣])/],
  ["사정을 덧붙인다", /(?<!궁금)[인는은운한]데(?:요)?(?![가-힣])/],
  ["담거나 값을 치르는 말이다", /장바구니|담[아을은기]|결제|카드|구매|살[게래]|사고 ?싶|사 ?줘|쿠폰|적립|포인트|할인|세일|가격|얼마(?!나)|무료/],
  ["의견이나 불만이다", /별로|좋네|좋다|좋아서|[예이][쁘뻐쁜]|[마맘]음?에 ?[들드]|실망|불만|짜증|최악|불편|불량|때문|고민|망설|귀찮|속상|걱정|알레르기|심해|심하[네다]|(?:워|아|져|라|나|해)서(?![가-힣])|하자|찢|뜯|터[져진]|구멍|얼룩|망가|이상[해하한]|왜|너무|[ㅠㅜ]/],
  // "알려 줘"만 묻는 말이다. "세탁해 줘", "환불 부탁해요"는 해 달라는 말이다.
  ["해 달라거나 하겠다는 말이다", /(?<!알려 ?)(?:줘|줄래|줄게|줄 수|주세요|주실|주라)|부탁|달라|진행|하러|고 ?파|(?:되면|하면) ?(?:알려|연락|말해)/],
  ["바라거나 상황을 말한다", /(?:있|없|워|좋|얇|같)[어아]?야|좋겠|상관 ?없|(?<![가-힣])때(?![가-힣])|비용|탁비|지원/],
  ["옷이 아니라 가게나 상자를 말한다", /가게|매장|본사|회사|업체|박스|상자|포장|봉투|쇼핑백|태그|(?<![가-힣])택(?![가-힣])/],
  ["감탄이나 알려 주는 말이다", /(?:네|군|구나|더라)(?:요)?$|잖/],
  ["아니라고 한다", /(?<![가-힣])[안못](?= |늘|비|두|얇|빨|돼|되|돌|와|오|맞|들)|않|지 ?마|말아/],
];
const questionBlockers: Blocker[] = [
  ["손님의 몸 이야기다", /(?<![가-힣])(?:배|살|목|팔|발)(?:이|가|은|는|도|에)?(?![가-힣])|뱃살|허벅|종아리|(?<![가-힣])다리(?!미|면)|무릎|팔뚝|골반|엉덩|어깨|가슴|발목|피부|땀|임신|임산|몸무게|허리(?!에? ?(?:[밴벤]|고무))|(?<![가-힣])[제내저] ?키/],
  ["사이즈나 핏을 묻는다", /사이즈|치수|핏|[저나](?:한테|에게).*맞|[저나] ?(?:잘 )?맞|클까|커요|작을까|작아|낄까|끼나/],
  ["적힌 칸이 없는 것을 함께 말한다", /길이|기장|총장|길[어고]|단추|지퍼|주머니|포켓|장식|끈(?!적)|마[를르]|말라|짧|통이|소매|라벨|기사|연락처|전화|번호/],
  ["남의 말이나 보이는 느낌을 옮긴다", /후기|리뷰|다던|다고|던데|대요|말로는|[워아어] ?보[여이]/],
  ["옷이 아니라 다른 것을 묻는다", /브랜드|샘플|보고 ?싶/],
  ["색을 묻는다", /색(?:깔|상)?(?:은|는|도|이)? ?(?:있|뭐|몇|없)|컬러/],
  // "100%"는 뺀 뒤에 본다.
  ["숫자나 영문이 있다", /[0-9a-z]/i],
  ["줄거나 줄이는 것은 적힌 칸이 없다", /(?<!고무)줄[어일임이여]|줄[지까면]|수선|밑단/],
  ["교환이나 환불을 해 달라고 한다", /(?:교환|환불|반품)(?:을|를)? ?(?:해 ?(?:줘|주|야|드|라)|시켜|할[게래]|하고 ?싶|하려)/],
];
const fitBlockers: Blocker[] = [
  ["재서 만든 문장이 답하지 않는다", /색|컬러|핏|[예이][쁘뻐쁜]|길|짧|기장|총장|소매|(?<![가-힣])통|품절|재고|남아 ?있|겹쳐|껴 ?입|안에|살 ?[찌빼쪄]|찌면|빼면|모델|후기|리뷰|크게 ?나|작게 ?나|정 ?사이즈/],
  ["치수나 옷의 한 곳을 묻는다", /실측|단면|둘레|센[치티]|표기|사이즈 ?표|(?:사이즈|치수)가 ?(?:어떻|뭐)|밑위|주머니|지퍼|단추/],
  ["몸에 맞는지를 묻는 말이 아니다", /보[여이]|디자인|다이어트|팔[려리]|까지|넣|[a-z] ?(?:자(?![주리])|라인)|(?<!(?<![가-힣])[저나]|몸|허리|가슴|어깨|키|체형|체격)(?:에|에도|에는|한테|에게) (?:잘 )?맞/i],
  ["글자로 쓴 사이즈다", /라지|미디[움엄]|미듐|스몰|엑스|프리 ?사이즈/],
];

const isBlocked = (said: string, list: Blocker[]) => list.some(([, words]) => words.test(said));
/** 말이 짧고 한 문장이며, 다른 종류의 옷 이름과 막는 말이 없다. */
function isSafe(text: string, said: string, looking: Garment, checked: string, list: Blocker[]): boolean {
  if (said.length > MAX_QUESTION || /[?.!,~]+\s*[^\s?.!,~ㅋㅎ^]/.test(text)) return false;
  const own = new Set(ownWords(looking));
  return (checked.match(garmentNames) ?? []).every((word) => own.has(word)) && !isBlocked(checked, blockers) && !isBlocked(checked, list);
}

/** 손님 말만으로 뜻이 분명한 사이즈 질문 */
const sizeQuestion = /(?:무슨|어떤|몇) ?(?:사이즈|치수).*(?:사|살|입(?!고)|골|시[켜키]|해야|할까|맞|좋)|(?:사이즈|치수) ?(?:는 )?[뭐뭘] ?(?:사|살|입|골|시[켜키])|(?:사이즈|치수) ?(?:좀 )?(?:추천|골라) ?(?:좀 )?(?:해 ?(?:줘|주|줄|드|달)|줘|주세요|줄래|부탁|$)|맞을까|잘 ?맞/;
/** "이거 커요?"처럼 누구에게 어떤지가 빠질 수 있는 말. 손님이나 사이즈를 함께 말해야 한다. */
const looseFit = /맞(?:아|나|겠)|클까|커요|크려나|크나요|작을까|작아|작나요|낄까|끼나요|타이트|헐렁|넉넉/;
const sizeVerb = /사면|사야|살까|입으면|입어야|괜찮|어때/;
const myself = /(?<![가-힣])(?:[저나](?:한테|에게|는|도)?|제가?|내가?|전|난)(?![가-힣])/;
const addFitting = /[저나](?:한테|에게) (?:잘 )?맞는 (?:걸로|거로|사이즈로?) ?담아 ?(?:줘요?|줄래요?|주세요)/;
const askSize = /(?:사이즈|치수) ?(?:좀 )?(?:추천|골라) ?(?:해 ?)?(?:줘요?|줄래요?|주세요|부탁(?:해요?|드려요|드립니다)?)?/;

/** 보고 있는 옷이 맞는지, 어떤 사이즈를 살지 묻거나 맞는 것을 담아 달라는 말 */
export function fitCall(text: string, looking: Garment, conversation: Conversation): Prepared | null {
  const said = spoken(text, looking);
  // 담아 달라는 말과 사이즈를 추천해 달라는 말은 "담", "추천"에 막히지 않게 빼고 본다.
  const checked = said.replace(addFitting, " ").replace(askSize, " ");
  const otherPart = mainPart(looking.kind) === "waist" ? /가슴|어깨/ : /허리/;
  if (!isSafe(text, said, looking, checked, fitBlockers) || otherPart.test(said) || /허벅|종아리|엉덩|골반|뱃살|팔뚝|발목|(?<![가-힣])(?:배|팔|목)(?:이|가|은|는|도)?(?![가-힣])/.test(said) || topicsIn(said).length > 0) return null;
  // 이 옷에 없는 사이즈는 화면에서 고른 사이즈로 답하게 되므로 AI에게 넘긴다. 숫자도 사이즈가 아니면 넘긴다.
  const named = said.match(/[0-9a-z]+(?:\([0-9a-z]+\))?/gi) ?? [];
  if (named.length > 1 || (named[0] && !findSize(looking, named[0]))) return null;
  const size = named[0];
  const isAsked = addFitting.test(said) || sizeQuestion.test(said) || (size !== undefined && (sizeVerb.test(said) || looseFit.test(said))) || (looseFit.test(said) && myself.test(said));
  // "아빠 드릴 거예요" 다음의 "무슨 사이즈 사야 돼요?"는 손님의 몸으로 잴 말이 아니다.
  if (!isAsked || !isAboutPage(said, looking, conversation) || [...saidBefore(conversation), text].some((one) => namesOther.test(one))) return null;
  return { name: "measure_size", args: size ? { size } : {}, byRules: true };
}

const sought = new RegExp(`상품|제품|(?<![가-힣])옷(?!감)|${garmentNouns}`);

/** 묻는 끝이나 묻는 낱말. "환불 각", "소재 대박", "아 빨래해야지"에는 없다. */
const asking = /(?:[요여용까죠나가니냐돼되은는]|[있없]어|정도|정보|여부|궁금(?:해|함|합니다)?|알려 ?줘)$|뭐|뭔|어때|어떤|어떻|얼마|어느|어디|언제|몇|무슨/;

/** 보고 있는 옷의 정보 하나를 묻는 말 */
export function questionCall(text: string, looking: Garment, conversation: Conversation): Prepared | null {
  const said = spoken(text, looking);
  if (!isSafe(text, said, looking, said.replace(/100 ?(?:%|퍼센트|프로)/g, ""), questionBlockers)) return null;
  const [topic, second] = topicsIn(said);
  if (!topic || second || !isAboutPage(said, looking, conversation)) return null;
  // "밴딩 바지 있어?", "스판 청바지"처럼 주제 뒤에 옷이 오면 그런 옷을 찾는 말이다.
  const found = said.match(topic.said)!;
  const after = said.slice(found.index! + found[0].length);
  if (sought.test(after)) return null;
  // 주제 말로 끝나거나("원산지"), 물음표가 있거나, 묻는 말이어야 한다.
  if (after && !text.includes("?") && !asking.test(said)) return null;
  // "얇은 지갑", "가벼운 마음"처럼 꾸미는 말 뒤에 다른 것이 온다.
  if (/(?:두꺼운|얇은|도톰한|무거운|가벼운) (?!편|거|건|느낌)/.test(said)) return null;
  // "환불 어떻게 해요?", "배송 어디예요?"는 이 옷이 아니라 주문한 것을 묻는 말이다.
  const isReturn = topic.about === "교환과 환불";
  if (((isReturn || topic.about === "배송") && /어디|어떻게|어[케캐]|해야|방법|절차/.test(said)) || (isReturn && said.includes("언제"))) return null;
  // 신축성이 비어 있으면 소재의 스판으로 답한다. 단추("스판 들어 있어요")와 같다.
  const field = topic.field === "stretch" && !looking.facts.stretch && looking.facts.material ? "material" : topic.field;
  return { name: "read_product", args: { field, about: topic.about }, byRules: true };
}

const reviewWord = /^(?:후기|리뷰)(?:에|에는|엔|에도|에서|를|을|은|는|가|이|도)?$/;
/** 후기를 물을 때 주제 말고 함께 쓰는 말. "작은 사람 후기"는 "작은"이 주제의 꼴이 아니라서 걸러진다. */
const reviewFiller = /^(?:이거|이건|혹시|중에|보면|(?:말|얘기|이야기|내용|사람|분|평|글)(?:이|은|도|들)?|있[는나]?|있어요?|있나요|있을까요|없어요?|없나요?|많아요?|많나요|하는|난다는|나는|생긴다는|간다는|보여|알려|줘요?|주세요)$/;
/**
 * 후기에 어떤 말이 있는지 묻는 말. 주제가 하나뿐이고 나머지 낱말도 모두 알 때만 답한다. 모르는 낱말이 있으면 물은 것과 다른 후기를 보여 줄 수 있다.
 * "후기 어때요?"처럼 통틀어 묻는 말은 AI가 간추린다.
 */
export function reviewCall(text: string, looking: Garment, conversation: Conversation): Prepared | null {
  const said = spoken(text, looking);
  const words = said.split(" ").filter((word) => !reviewFiller.test(word));
  const asked = words.filter((word) => !reviewWord.test(word));
  if (asked.length === words.length || asked.length === 0 || !isAboutPage(said, looking, conversation)) return null;
  const topic = reviewTopics.find((one) => asked.every((word) => one.asked.test(word)));
  return topic ? { name: "read_product", args: { field: "reviews", about: topic.about }, byRules: true } : null;
}

/** "후기 좋은 바지"처럼 후기로 찾는 첫 말. 후기 이야기를 빼고도 뜻이 분명할 때만 고른다. 순서는 도구가 손님의 말에서 다시 읽어 정한다. */
export function reviewedSearch(text: string, shopper: Shopper): Prepared | null {
  const found = readReviewWish(text);
  if (!found || /말고|빼고|제외|아닌/.test(found.left) || !isPlainSearch(found.left)) return null;
  return { name: "find_clothes", args: { target: wearerOf(shopper), ...readQuery(found.left).conditions, rest: "" }, byRules: true };
}

type Hint = { said: RegExp; rest: string; /** 그 말만으로 옷을 가리킨다. */ isGarment?: true };
/** 낱말 전체가 같을 때만 잡는다. "운동화"의 "운동"은 잡지 않는다. */
const whole = (words: string) => new RegExp(`(?<![^ ?.!~,])(?:${words})(?![^ ?.!~,])`, "g");
/** 손님이 쓰는 다른 이름을 상품 이름과 설명에 쓰는 말로 바꾼다. "면", "뽀글이"와 "면접", "운동" 같은 쓸 곳은 견줘 보니 AI가 더 잘 찾아 넣지 않았다. */
const synonyms: Hint[] = [
  { said: whole("후리스|후리쓰"), rest: "플리스 fleece", isGarment: true },
  { said: whole("떡볶이"), rest: "더플 duffle" },
  { said: whole("골덴|고르덴"), rest: "코듀로이 corduroy" },
  { said: whole("울"), rest: "울 wool" },
  { said: whole("체크"), rest: "체크 check" },
  { said: whole("가죽"), rest: "가죽 스웨이드" },
  { said: whole("소매 ?없는"), rest: "민소매 슬리브리스 sleeveless" },
  { said: whole("밑단이? ?넓은"), rest: "부츠컷 와이드 플레어" },
];

/** 다른 이름이 섞인 첫 말. 그 말을 빼고도 뜻이 분명할 때만 고른다. 남은 말은 뜻을 AI에게 묻지 않고 낱말로만 견준다. */
export function hintedSearch(text: string, shopper: Shopper): Prepared | null {
  let left = text.replace(/\s+/g, " ");
  const found: Hint[] = [];
  for (const hint of synonyms) {
    const next = left.replace(hint.said, " ");
    if (next !== left) found.push(hint);
    left = next;
  }
  // "블랙 후리스 말고"는 후리스를 빼면 "블랙 말고"로 뜻이 뒤집힌다.
  if (found.length === 0 || /말고|빼고|제외|아닌/.test(left)) return null;
  // "검은색 후리스"처럼 옷 이름이 남지 않으면, 살펴볼 때만 "바지"를 넣는다.
  const isNamed = found.some(({ isGarment }) => isGarment) && !garmentWords.some((word) => left.includes(word));
  if (!isPlainSearch(isNamed ? `바지 ${left}` : left)) return null;
  return { name: "find_clothes", args: { target: wearerOf(shopper), ...readQuery(left).conditions, rest: found.map(({ rest }) => rest).join(" ") }, byRules: "near" };
}

/* 옷을 찾은 다음에 하나만 바꾸는 말. 글 전체가 아래 모양일 때만 답하고, 모르는 낱말이 하나라도 남으면 AI가 답한다. */
const opening = "(?:(?:그럼|그러면|이번엔|이번에는) )?";
const ending = "(?:요|[은는](?:요| ?어때요?)?|(?:으)?로(?:요| ?(?:보여|해|바꿔) ?(?:줘|주세요)요?)?)?";
const only = (words: string) => new RegExp(`^${opening}(${words})${ending}$`);
/** "흰 거", "검은 거"는 보여 준 옷 하나를 가리킬 수 있고, "연청"은 색 계열보다 좁은 말이다. */
const notColorNouns = ["흰", "하얀", "까만", "검은", "파란", "빨간", "노란", "진청", "중청", "연청"];
const onlyColor = only(`(?:${longestFirst(Object.values(colorWords).flat().filter((word) => !notColorNouns.includes(word))).join("|")})색?`);
/** "반팔은?"은 보던 셔츠의 반팔일 수 있고, "점퍼"는 패딩이 아닌 것도 부른다. "짧은 치마", "마이"처럼 옷에 붙지 않는 종류는 넓은 종류로 바뀌어 버리고, "재킷"은 아우터 전체로 읽어 보던 코트가 다시 나온다. */
const garmentChanges = garmentWords.filter((word) => !["반팔", "반소매", "긴팔", "점퍼", "재킷", "자켓", "잠바"].includes(word) && (readQuery(word).conditions.types ?? []).every((type) => types.includes(type)));
const onlyGarment = only(garmentChanges.join("|"));
const onlyPrice = only("\\d+(?:\\.\\d+)? ?[만천](?: ?\\d ?천)? ?원? ?(?:이하|미만|안쪽|안으로|까지|밑|아래|이상|부터)");
const cheaperOfShown = new RegExp(`^${opening}그 ?중(?:에서?)? ?(?:더|제일|가장) ?(?:싼|저렴한) ?(?:거|것|게|걸(?:로)?|옷)(?:요|[은는]요?| ?(?:뭐야|뭐예요|있어요?|보여 ?줘요?|보여 ?주세요))?$`);

type Search = NonNullable<Conversation["lastSearch"]>;
/** 앞의 조건에서 색, 옷 종류, 값의 한쪽 가운데 하나만 바꾼다. 바꾸는 말이 아니면 null */
function changed(said: string, { conditions, rest, byRules, loosened }: Search): Pick<Search, "conditions" | "rest"> | null {
  const color = said.match(onlyColor)?.[1];
  if (color) {
    const colors = readQuery(color).conditions.colors!;
    const notColors = conditions.notColors?.filter((one) => !colors.includes(one));
    return { conditions: { ...conditions, colors, notColors }, rest };
  }
  const garment = said.match(onlyGarment)?.[1];
  if (garment) {
    // "골덴", "후리스"를 바꾼 낱말은 앞의 종류에만 맞을 수 있다.
    if (byRules === "near") return null;
    const { kinds, types } = readQuery(garment).conditions;
    // 계절은 옷 종류를 빼는 조건이라 새 종류와 함께 두지 않는다.
    const { season: _, ...kept } = conditions;
    return { conditions: { ...kept, kinds, types }, rest: garment };
  }
  // "빨간색 치마 3만원 이하"가 없어 색을 뺐으면, "5만원 이하로"는 빨간색을 다시 찾는 말일 때가 많다.
  if (loosened || !onlyPrice.test(said)) return null;
  const { minPrice, maxPrice } = readQuery(said).conditions;
  // 다른 쪽 값이 있으면 그것도 그대로인지 알 수 없다. 0원은 값으로 읽지 않는다.
  if (maxPrice ? conditions.minPrice !== undefined : !minPrice || conditions.maxPrice !== undefined) return null;
  return { conditions: { ...conditions, ...(maxPrice ? { maxPrice } : { minPrice }) }, rest };
}

/** 상품 화면이 아닌 곳에서 하는, 앞의 검색에서 하나만 바꾸는 말. last는 바로 앞 답이 옷 찾기 한 번이었을 때만 있다. */
export function followUp(text: string, conversation: Conversation, last: Conversation["lastSearch"], shopper: Shopper): Prepared | null {
  const said = text.replace(/\s+/g, " ").replace(/[?.!~, ]+$/, "").trim();
  // "아빠 선물" 다음의 말에 코드가 답하면 손님의 몸에 견주게 된다.
  if (saidBefore(conversation).some((one) => namesOther.test(one))) return null;
  if (cheaperOfShown.test(said)) return conversation.shownIds.length > 0 ? { name: "find_clothes", args: { among: "previous", cheapestFirst: true }, byRules: true } : null;
  const next = last && changed(said, last);
  if (!next) return null;
  const { target } = next.conditions;
  return { name: "find_clothes", args: { ...next.conditions, target: target ?? wearerOf(shopper), rest: next.rest }, byRules: last.byRules, ...(target ? { namedTarget: true } : {}) };
}
