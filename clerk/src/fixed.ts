import type { ClerkOffer } from "./contract.js";
import type { Garment, SizePart } from "./garment.js";
import { kindNames, kinds } from "./search/conditions.js";
import { type Shopper, wearerOf } from "./shopper.js";

/*
 * 글이 정해진 단추는 무슨 뜻인지 이미 알고 있어서, AI에게 묻지 않고 AI가 할 도구 부름을 여기서 만든다.
 * 단추의 글은 화면(web/src/features/clerk)에 있다. 글이 바뀌면 fixed.spec.ts가 실패하니 여기도 고친다. 인사도 글 전체가 정해진 말이라 여기서 답한다.
 */

/** AI 대신 코드가 정한 도구 부름 */
export type Prepared = { name: string; args: Record<string, unknown>; /** 이 옷과 비슷한 옷을 찾는다. */ similarTo?: Garment; /** 코드가 말을 읽어 만든 부름. true면 남은 말이 옷 종류뿐이다. "near"면 rest에 다른 이름을 바꾼 말이 있어, 뜻은 AI에게 묻지 않고 낱말로만 견준다. */ byRules?: true | "near"; /** 앞의 말에서 이어받은 대상은 손님이 말한 것이라 풀지 않는다. */ namedTarget?: true; /** AI가 답하지 못해 규칙으로 답한다. 손님에게 그렇다고 알린다. */ isGuess?: true; /** 단추라서 찾은 것이 없어도 AI에게 넘기지 않고 여기서 답을 끝낸다. */ settles?: true; /** 장바구니의 치수와 재고를 말한 답. 대화에 남기지 않아 다음에 AI가 듣지 않는다. */ unkept?: true; /** 상품 정보 대신 사이즈표에서 이 부위의 치수를 읽는다. AI의 도구에는 없는 값이라 단추로만 온다. */ sizePart?: SizePart };

const measure: Prepared = { name: "measure_size", args: {} };
const read = (field: string, about: string): Prepared => ({ name: "read_product", args: { field, about } });
const readSize = (sizePart: SizePart, about: string): Prepared => ({ ...read("sizeChart", about), sizePart });
const find = (args: Prepared["args"], shopper: Shopper): Prepared => ({ name: "find_clothes", args: { target: wearerOf(shopper), ...args } });
const similar = (looking: Garment, shopper: Shopper): Prepared =>
  ({ ...find({ kinds: [looking.kind], ...(looking.target === "유니섹스" ? {} : { target: looking.target }) }, shopper), similarTo: looking });

/** 상품 화면에서 누르는 말 */
const onProduct = new Map<string, (looking: Garment, shopper: Shopper) => Prepared>([
  ["저한테 맞아요", () => measure],
  ["저한테 길까요", () => measure],
  // 맞춤 추천을 끈 손님은 재지 않고 사이즈표의 가슴 폭만 알려 준다.
  ["품이 넉넉해요", (_, shopper) => (shopper.kind === "member" && !shopper.personalized ? readSize("chestFlatCm", "가슴 단면") : measure)],
  ["안감 있어요", () => read("lining", "안감")],
  ["총장이 몇 cm예요", () => readSize("lengthCm", "총장")],
  // 몸에 맞는지 물은 것이 아니라서, 맞춤 추천을 끈 손님은 재지 않는다.
  ["밑단 줄일 수 있어요", ({ kind }, shopper) => (kind === "pants" && !(shopper.kind === "member" && !shopper.personalized) ? measure : read("other", "밑단 수선"))],
  ["두꺼워요", () => read("thickness", "두께")],
  ["집에서 빨아도 돼요", () => read("washing", "세탁")],
  ["스판 들어 있어요", ({ facts }) => read(!facts.stretch && facts.material ? "material" : "stretch", "신축성")],
  ["속이 비치나요", () => read("other", "비침")],
  ["비슷한 옷 보여 줘", similar],
  ["비슷한 옷 찾아 줘", similar],
]);
/** 어느 화면에서나 누르는 말. "단정하고 깔끔한"은 소개팅에 입을 옷의 설명에 나올 말이다. */
const anywhere = new Map<string, Prepared["args"]>([
  ["소개팅 때 입을 바지", { kinds: ["pants"], rest: "단정하고 깔끔한" }],
  ["5만 원 아래 바지", { kinds: ["pants"], maxPrice: 50_000 }],
  ["검정 아우터 추천해 줘", { kinds: ["outer"], colors: ["black"] }],
  ["5만 원 아래 상의", { kinds: ["top"], maxPrice: 50_000 }],
  ["10만 원 아래 아우터", { kinds: ["outer"], maxPrice: 100_000 }],
  ...[undefined, ...kinds].flatMap((kind): [string, Prepared["args"]][] => {
    const name = kind ? kindNames[kind] : "옷";
    const wanted = kind ? { kinds: [kind] } : {};
    const cheapest: [string, Prepared["args"]] = [`싼 ${name}부터 보여 줘`, { ...wanted, cheapestFirst: true }];
    // 화면에는 원피스의 핏 식이 없어서 "맞는 원피스" 단추는 없다.
    return kind === "dress" ? [cheapest] : [[`저한테 맞는 ${name} 보여 줘`, { ...wanted, fitsMe: true }], cheapest];
  }),
]);

const cartCall = (about: "fit" | "stock" | "match"): Prepared => ({ name: "answer_cart", args: { about } });
/** 장바구니에 담은 옷을 묻는 말. 무엇을 묻는지 글에 있어 어느 화면에서나 답한다. */
const onCart = new Map<string, Prepared>([
  ["담은 옷 저한테 다 맞아요", { ...cartCall("fit"), unkept: true }],
  ["곧 품절되는 옷 있어요", { ...cartCall("stock"), unkept: true }],
  ["담은 옷이랑 어울리는 옷 찾아 줘", cartCall("match")],
]);

/** AI가 답하지 못할 때 권하는 말. 모두 AI 없이 답할 수 있다. */
export const sureOffers = (looking: Garment | undefined): ClerkOffer[] =>
  (looking ? ["저한테 맞아요?", "집에서 빨아도 돼요?", "비슷한 옷 보여 줘"] : ["소개팅 때 입을 바지", "5만 원 아래 바지", "검정 아우터 추천해 줘"]).map((label) => ({ kind: "say", label }));

const smallTalks: [said: RegExp, reply: string][] = [
  [/^(?:안녕(?:하세요|하십니까)?|하이|헬로|hi|hello|반가(?:워요?|습니다))$/i, "안녕하세요. 찾는 옷이나 궁금한 점을 말씀해 주세요."],
  [/^(?:(?:정말|너무|진짜) )?(?:고마워요?|고맙습니다|감사합니다|감사해요|땡큐)$/, "별말씀을요. 더 찾는 옷이 있으면 말씀해 주세요."],
  [/^(?:(?:너는?|넌|껄룩이[는가]?) )?(?:누구(?:세요|예요|야)|이름이 뭐(?:예요|야))$/, "저는 떼껄룩의 AI 점원 껄룩이예요. 옷을 찾고, 맞는 사이즈를 재 드려요."],
];
/** 인사, 고맙다는 말, 누구냐는 물음에 할 말. 글 전체가 그 말일 때만 고른다. */
export function smallTalk(text: string): string | null {
  const said = text.replace(/[\s.,?!~^ㅎㅋ]+/g, " ").trim().replace(/^껄룩[이아] (?!누구|이름)| 껄룩[이아]$/g, "");
  return smallTalks.find(([words]) => words.test(said))?.[1] ?? null;
}

/** 글 전체가 단추와 같을 때만 고른다. looking은 DB에서 찾은, 지금 보고 있는 상품 */
export function fixedCall(text: string, looking: Garment | undefined, shopper: Shopper): Prepared | null {
  const said = text.replace(/\s+/g, " ").replace(/[.?! ]+$/, "").trim();
  const search = anywhere.get(said);
  const prepared = onCart.get(said) ?? (search ? find(search, shopper) : looking && onProduct.get(said)?.(looking, shopper));
  return prepared ? { ...prepared, settles: true } : null;
}
