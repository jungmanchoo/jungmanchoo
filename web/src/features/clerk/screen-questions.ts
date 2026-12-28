import type { GarmentKind } from "@/features/catalog/catalog-types";
import type { ClerkOffer } from "./agent-contract";

/*
 * 껄룩이가 화면마다 보여 주는 질문. 껄룩이 서버(clerk/src/fixed.ts)가 이 글을 그대로 알아듣고 AI 없이 답한다.
 * 글을 바꾸면 clerk/src/fixed.spec.ts가 실패하니 서버도 함께 고친다. 테스트가 바로 읽도록 다른 파일의 값을 가져오지 않는다.
 */

const kindNames: Record<GarmentKind, string> = { pants: "바지", skirt: "스커트", top: "상의", outer: "아우터", dress: "원피스" };
/** 담은 옷이 있을 때의 질문. 껄룩이 서버가 장바구니를 읽어 답한다. */
export const cartQuestions = ["담은 옷 저한테 다 맞아요?", "곧 품절되는 옷 있어요?", "담은 옷이랑 어울리는 옷 찾아 줘"] as const;
const common = ["소개팅 때 입을 바지", "5만 원 아래 바지", "검정 아우터 추천해 줘"];
/** 팔고 있는 옷이 나오는 말만 넣는다. 스커트와 원피스는 몇 벌뿐이라 값이나 색으로 거르면 나오는 옷이 없다. */
const situations: Record<GarmentKind | "any", string[]> = {
  pants: ["소개팅 때 입을 바지", "5만 원 아래 바지"],
  top: ["5만 원 아래 상의"],
  outer: ["검정 아우터 추천해 줘", "10만 원 아래 아우터"],
  skirt: [],
  dress: [],
  any: ["소개팅 때 입을 바지", "검정 아우터 추천해 줘"],
};

/** 보고 있는 상품의 번호. 입어 보는 화면(/products/번호/fitting)도 그 상품을 보고 있는 것이다. */
export const productOn = (path: string) => path.match(/^\/products\/([^/]+)/)?.[1];

/** 목록에서 보고 있는 종류. 원피스는 메뉴에 없어서 주소의 ?kind=로만 온다. */
export function kindOn(path: string, kindParam: string | null): GarmentKind | null {
  const isKind = (name: string | null | undefined): name is GarmentKind => !!name && Object.hasOwn(kindNames, name);
  const inPath = path.match(/^\/list\/([^/]+)$/)?.[1];
  if (isKind(inPath) && inPath !== "dress") return inPath;
  return isKind(kindParam) ? kindParam : null;
}

/** canFit은 치수를 넣고 맞춤 추천을 켠 손님인지. 아니면 치수로 고르는 질문을 뺀다. hasCart는 담은 옷이 있는지 */
export function screenQuestions(path: string, kind: GarmentKind | null, canFit: boolean, hasCart = false): string[] {
  if (path === "/cart" && hasCart) return [...cartQuestions];
  if (path.startsWith("/products/")) return ["저한테 맞아요?", "집에서 빨아도 돼요?", "비슷한 옷 찾아 줘"];
  if (!/^\/(list|search|brand)(\/|$)/.test(path)) return common;
  const name = kind ? kindNames[kind] : "옷";
  // 화면에는 원피스의 핏 식이 없다.
  const fitting = canFit && kind !== "dress" ? [`저한테 맞는 ${name} 보여 줘`] : [];
  return [...fitting, `싼 ${name}부터 보여 줘`, ...situations[kind ?? "any"]].slice(0, 3);
}

/** 장바구니에서 먼저 건네는 말. 치수에 맞지 않는 옷이 있을 때만 말한다. problem은 "허리가 작아요"처럼 맞지 않는 까닭, isGuessed는 그 부위를 재지 않고 짐작했는지 */
export function cartWords(misfits: { name: string; size: string; problem: string; isGuessed: boolean }[]): string | null {
  if (misfits.length === 0) return null;
  if (misfits.length > 1) return `${misfits.some(({ isGuessed }) => isGuessed) ? "짐작한 치수로 보면 " : ""}담은 옷 가운데 ${misfits.length}벌이 안 맞아요. 어떤 옷인지 봐 드릴까요?`;
  const [{ name, size, problem, isGuessed }] = misfits;
  return `${isGuessed ? "짐작한 치수로 보면 " : ""}담으신 ${name} ${size} 사이즈는 ${problem}. 담은 옷을 모두 봐 드릴까요?`;
}

/** 목록에서 보여 주는 질문인지. 이 질문은 앞에서 찾던 조건을 잇지 않고 새로 찾는다. */
export const isListQuestion = (text: string) =>
  ([null, ...Object.keys(kindNames)] as (GarmentKind | null)[]).some((kind) => [true, false].some((canFit) => screenQuestions("/search", kind, canFit).includes(text)));

/** 다른 화면으로 옮긴 뒤에도 남길 단추. "저한테 맞아요?" 같은 말은 옮기면 무엇을 묻는지 알 수 없어서 뺀다. */
export const keptOffers = (offers: ClerkOffer[], hasMoved: boolean) => (hasMoved ? offers.filter(({ kind }) => kind !== "say") : offers);

export const toOffers = (questions: string[]): ClerkOffer[] => questions.map((label) => ({ kind: "say", label }));

/** 상품 화면의 본문에 늘어놓는 질문 */
export function productQuestions(kind: GarmentKind): string[] {
  if (kind === "pants") return ["저한테 길까요?", "두꺼워요?", "집에서 빨아도 돼요?", "속이 비치나요?", "밑단 줄일 수 있어요?", "스판 들어 있어요?"];
  if (kind === "top") return ["품이 넉넉해요?", "저한테 맞아요?", "두꺼워요?", "속이 비치나요?", "스판 들어 있어요?", "집에서 빨아도 돼요?"];
  if (kind === "outer") return ["품이 넉넉해요?", "저한테 맞아요?", "안감 있어요?", "두꺼워요?", "스판 들어 있어요?", "집에서 빨아도 돼요?"];
  return ["저한테 맞아요?", "총장이 몇 cm예요?", "안감 있어요?", "두꺼워요?", "속이 비치나요?", "집에서 빨아도 돼요?"];
}
