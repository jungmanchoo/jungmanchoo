import { isRecord } from "../contract.js";
import type { Conversation } from "../conversations.js";
import { findSize } from "../fit/words.js";
import type { Prepared } from "../fixed.js";
import type { Garment } from "../garment.js";
import { type Shopper, wearerOf } from "../shopper.js";
import { namesOther, saidBefore } from "../tools.js";
import { isPlainFit, isPlainSearch } from "./plain.js";
import { readQuery } from "./read-query.js";
import { garmentWords, kindWords, longestFirst, typeWords } from "./words.js";

/*
 * 아는 말만으로 된 상품 질문, 사이즈 질문, 다른 이름이나 쓸 곳으로 옷을 찾는 첫 말에 AI 없이 답할 도구 부름을 만든다.
 * 모르는 낱말이 하나라도 있거나 어느 옷인지 분명하지 않으면 null이고, AI가 답한다.
 */

/** 문장부호와 띄어쓰기를 고르게 하고, "이 옷", "이 바지"처럼 보고 있는 옷을 가리키는 말을 "이거"로 바꾼다. "바지" 화면의 "이 셔츠"는 그대로 둔다. */
function spoken(text: string, { kind, type }: Garment): string {
  const own = longestFirst(["옷", ...(kindWords.find((one) => one.kind === kind)?.words ?? []), ...typeWords.filter((one) => one.type === type).flatMap(({ words }) => words)]);
  return text.replace(/[\s?.!~,]+/g, " ").trim().replace(new RegExp(`(?<![^ ])이 ?(?:${own.join("|")})(은|는)?`, "g"), (_, particle) => (particle ? "이건" : "이거"));
}

/** 첫 말이 아니면 어느 옷인지 분명해야 한다. "이거"라고 했거나, 바로 앞 답이 이 옷을 재거나 읽은 것뿐이어야 한다. */
function isAboutPage(said: string, { id }: Garment, { turns }: Conversation): boolean {
  if (turns.length === 0 || /(?<![^ ])(?:이거|이건)/.test(said)) return true;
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

const sizedFit = /^(?:(?:이거|이건) )?([0-9a-z()]+) ?(?:사이즈)? ?(?:를|로)? ?사면 ?(?:돼요?|되나요|될까요)$/i;
const addFitting = /^(?:(?:이거|이건) )?(?:저한테|나한테) 맞는 (?:걸로|거로) ?담아 ?(?:줘|줄래요?|주세요)$/;

/** 보고 있는 옷이 맞는지, 물은 사이즈를 사도 되는지, 맞는 것을 담아 달라는 말 */
export function fitCall(text: string, looking: Garment, conversation: Conversation): Prepared | null {
  const said = spoken(text, looking);
  const size = said.match(sizedFit)?.[1];
  // 이 옷에 없는 사이즈는 화면에서 고른 사이즈로 답하게 되므로 AI에게 넘긴다.
  if (size ? !findSize(looking, size) : !isPlainFit(said) && !addFitting.test(said)) return null;
  // "아빠 드릴 거예요" 다음의 "무슨 사이즈 사야 돼요?"는 손님의 몸으로 잴 말이 아니다.
  if (!isAboutPage(said, looking, conversation) || [...saidBefore(conversation), text].some((one) => namesOther.test(one))) return null;
  return { name: "measure_size", args: size ? { size } : {}, byRules: true };
}

type Topic = { field: string; about: string; words: string[] };
const topics: Topic[] = [
  { field: "material", about: "소재", words: ["소재", "재질", "원단", "옷감"] },
  { field: "thickness", about: "두께", words: ["두께", "두꺼워요", "두껍나요", "두꺼운가요", "두꺼워", "얇아요", "얇나요", "얇은가요", "얇아"] },
  { field: "stretch", about: "신축성", words: ["신축성", "스판", "늘어나요", "늘어나나요", "늘어나", "늘어날까요"] },
  { field: "lining", about: "안감", words: ["안감"] },
  { field: "waistBanding", about: "허리 밴딩", words: ["밴딩", "허리밴딩"] },
  { field: "washing", about: "세탁", words: ["세탁", "세탁기", "빨아도", "드라이", "드라이클리닝", "건조기", "다림질", "물빠짐", "이염"] },
  { field: "other", about: "비침", words: ["비쳐요", "비치나요", "비쳐", "비칠까요"] },
  { field: "other", about: "배송", words: ["배송", "도착"] },
  { field: "other", about: "교환과 환불", words: ["교환", "환불", "반품"] },
  { field: "other", about: "재입고", words: ["재입고"] },
  { field: "other", about: "원산지", words: ["원산지"] },
  { field: "other", about: "모델 키", words: ["모델키"] },
  { field: "other", about: "무게", words: ["무게"] },
];
/** 질문에 함께 써도 뜻이 바뀌지 않는 말. "그거", "보여", "거", "옷"은 다른 옷을 가리키거나 찾는 말이라 넣지 않는다. */
const questionWords = [
  "이거", "이건", "혹시", "근데", "어떻게", "어디", "어디예요", "어디에요", "언제", "뭐예요", "뭐에요", "뭐로", "몇", "몇이에요", "몇이예요", "그램", "정도",
  "있어요", "있어", "있나요", "있을까요", "없어요", "없나요", "돼요", "돼", "되나요", "될까요", "해요", "하나요", "해도", "돌려도", "알려줘", "알려주세요", "궁금해요",
];
const known = new Set([...questionWords, ...topics.flatMap(({ words }) => words)]);
/** 낱말 뒤에 하나만 붙을 수 있는 말 */
const endings = new Set(["은", "는", "이", "가", "을", "를", "도", "에", "요", "예요", "이에요", "은요", "는요"]);

/** 아는 낱말로 읽은 조각. 아는 낱말 하나에 아는 낱말이나 끝말이 하나까지 붙을 수 있다. 읽지 못하면 null */
function partsOf(token: string): string[] | null {
  if (known.has(token)) return [token];
  for (let at = 1; at < token.length; at++) {
    const [head, tail] = [token.slice(0, at), token.slice(at)];
    if (known.has(head) && (known.has(tail) || endings.has(tail))) return [head, tail];
  }
  return null;
}

/** 보고 있는 옷의 정보 하나를 묻는 말 */
export function questionCall(text: string, looking: Garment, conversation: Conversation): Prepared | null {
  const said = spoken(text, looking);
  const parts = said.replace(/(모델|물|알려|허리) (?=키|빠짐|줘|주세요|밴딩)/g, "$1").split(" ").map(partsOf);
  if (!parts.every((part) => part !== null)) return null;
  const words = parts.flat();
  const [topic, second] = topics.filter((one) => one.words.some((word) => words.includes(word)));
  if (!topic || second || !isAboutPage(said, looking, conversation)) return null;
  // "환불 어떻게 해요?", "배송 어디예요?"는 이 옷이 아니라 주문한 것을 묻는 말이다.
  const isOrder = (topic.about === "배송" || topic.about === "교환과 환불") && words.some((word) => word.startsWith("어디") || word === "어떻게");
  if (isOrder || (words.includes("언제") && words.some((word) => word === "환불" || word === "반품"))) return null;
  // 신축성이 비어 있으면 소재의 스판으로 답한다. 단추("스판 들어 있어요")와 같다.
  const field = topic.field === "stretch" && !looking.facts.stretch && looking.facts.material ? "material" : topic.field;
  return { name: "read_product", args: { field, about: topic.about }, byRules: true };
}

type Hint = { said: RegExp; rest: string; /** 그 말만으로 옷을 가리킨다. */ isGarment?: true };
/** 낱말 전체가 같을 때만 잡는다. "운동화"의 "운동"은 잡지 않는다. */
const whole = (words: string) => new RegExp(`(?<![^ ?.!~,])(?:${words})(?![^ ?.!~,])`, "g");
/** 손님이 쓰는 다른 이름을 상품 이름과 설명에 쓰는 말로 바꾼다. */
const synonyms: Hint[] = [
  { said: whole("후리스|후리쓰"), rest: "플리스 fleece", isGarment: true },
  { said: whole("뽀글이"), rest: "쉐르파 shearling 시어링", isGarment: true },
  { said: whole("떡볶이"), rest: "더플 duffle" },
  { said: whole("골덴|고르덴"), rest: "코듀로이 corduroy" },
  { said: whole("면"), rest: "치노 chino 코튼" },
  { said: whole("울"), rest: "울 wool" },
  { said: whole("체크"), rest: "체크 check" },
  { said: whole("가죽"), rest: "가죽 스웨이드" },
  { said: whole("소매 ?없는"), rest: "민소매 슬리브리스 sleeveless" },
  { said: whole("밑단이? ?넓은"), rest: "부츠컷 와이드 플레어" },
];
/** 쓸 곳 뒤에 붙어도 같은 말인 "때", "갈 때 입을" */
const tail = "(?: ?(?:할|갈|볼)? ?때)?(?: ?입을)?";
/** 쓸 곳은 상품 설명에 나올 말로 푼다. "단정하고 깔끔한"은 단추(fixed.ts)의 소개팅과 같다. */
const uses: Hint[] = [
  { said: whole(`면접${tail}`), rest: "단정하고 격식 있는 무늬 없는" },
  { said: whole(`소개팅${tail}`), rest: "단정하고 깔끔한" },
  { said: whole(`운동${tail}`), rest: "트랙 트레이닝 운동" },
  { said: whole(`등산${tail}`), rest: "클라이밍 소프트쉘 등산" },
  { said: whole(`비 ?오는 ?날에?${tail}`), rest: "방수 발수 나일론" },
];
const hints: Hint[] = [...synonyms, ...uses];

/** 다른 이름이나 쓸 곳이 섞인 첫 말. 그 말을 빼고도 뜻이 분명할 때만 고른다. 남은 말은 뜻을 AI에게 묻지 않고 낱말로만 견준다. */
export function hintedSearch(text: string, shopper: Shopper): Prepared | null {
  let left = text.replace(/\s+/g, " ");
  const found: Hint[] = [];
  for (const hint of hints) {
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
