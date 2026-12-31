import type { Product } from "@/features/catalog/catalog-types";
import { reviewsOf } from "@/features/catalog/products";
import { won } from "@/features/catalog/sample-products";
import { bestFit, guessesLength, isShorts, knowsLength, MAX_HEM_CUT_CM, UNKNOWN_FIT } from "@/features/fit/fit-rules";
import { fitReason, problemOf, sizeSubject, statement } from "@/features/fit/fit-words";
import { sitAdvice } from "@/features/fit/sit-fit";
import type { Member } from "@/features/shell/shop-store";
import type { QuestionGroup } from "./clerk-types";

/*
 * AI를 연결하기 전까지 쓰는 규칙이다. 낱말을 보고 주제를 고르고, 상품 정보에 적힌 것만 답한다.
 * AI를 연결하면 topicOf만 언어 모델로 바꾸고, 답의 근거를 상품 정보에서 찾는 순서는 그대로 둔다.
 */

export type Reply = { known: true; text: string; basis: { label: string; value: string } } | { known: false; topic: string; title: string };

const topics: { topic: string; title: string; words: RegExp }[] = [
  { topic: "wash", title: "세탁은 어떻게 하나요?", words: /세탁|빨래|빨아|빨면|빨 수|드라이|손빨래/ },
  { topic: "return", title: "교환이나 반품이 되나요?", words: /교환|반품|환불/ },
  { topic: "delivery", title: "배송은 얼마나 걸리나요?", words: /배송|도착|언제 와|언제 받/ },
  { topic: "stretch", title: "옷감이 늘어나나요?", words: /신축|늘어나|스판|쫀쫀/ },
  { topic: "sheer", title: "속이 비치나요?", words: /비치|비쳐|비침|속옷/ },
  { topic: "thick", title: "두께가 어느 정도인가요?", words: /두께|두꺼|두껍|얇|따뜻|겨울|여름|더울|추울/ },
  { topic: "hem", title: "길이를 줄일 수 있나요?", words: /줄여|줄이|줄일|잘라|자르|수선|밑단/ },
  { topic: "fabric", title: "옷감이 무엇인가요?", words: /소재|옷감|재질|원단|천이/ },
  { topic: "color", title: "어떤 색이 있나요?", words: /색|컬러/ },
  { topic: "price", title: "가격이 얼마인가요?", words: /얼마(?!나)|얼마나 (해|하나|비싸)|가격|할인|세일/ },
  { topic: "length", title: "총장이 몇 cm인가요?", words: /총장이? ?(몇|얼마)/ },
  { topic: "size", title: "어떤 사이즈가 맞나요?", words: /사이즈|맞을|맞아|맞나|커요|클까|큰가|작을|작아|작나|길어|길까|긴가|짧|허리|엉덩이|어깨|기장|핏|넉넉/ },
  { topic: "color", title: "어떤 색이 있나요?", words: /검정|검은|까만|블랙|흰|하얀|화이트|아이보리|크림|베이지|네이비|그레이|차콜|브라운|카멜/ },
];
const reviewWords: Record<string, RegExp> = { thick: /얇|두꺼|두껍|따뜻|겨울/, stretch: /늘어|스판/, sheer: /비치|비침/, wash: /세탁|빨/ };

export function topicOf(question: string): { topic: string; title: string } {
  const found = topics.find(({ words }) => words.test(question));
  return found ?? { topic: `other:${question.replace(/[\s?.!]/g, "")}`, title: question };
}

export function answerQuestion(question: string, product: Product, member: Member | null, wearer: Member, groups: QuestionGroup[]): Reply {
  const { topic, title } = topicOf(question);
  const answered = groups.find((group) => group.productId === product.id && group.topic === topic && group.answer);
  if (answered) return { known: true, text: answered.answer, basis: { label: "판매자가 답한 내용", value: answered.title } };

  const fit = bestFit(wearer.body, product, wearer.preference);
  const { size } = fit.garment;
  const isLongPants = fit.garment.kind === "pants" && !isShorts(fit.garment);
  const who = member ? `${member.name} 님` : "마네킹";
  if (topic === "size") {
    if (!fit.known) return { known: true, text: `이 옷은 치수를 다 알지 못해서 ${UNKNOWN_FIT}.`, basis: { label: "상품 정보", value: "사이즈표" } };
    const text = fit.wearable ? `${who}은 ${sizeSubject(size)} 맞아요. ${[fitReason(fit), sitAdvice(wearer.body, product, fit.garment, wearer.preference)].filter(Boolean).join(" ")}` : `맞는 사이즈가 없어요. 가장 가까운 ${size}도 ${problemOf(fit)}.`;
    return { known: true, text, basis: { label: "치수 계산", value: `${who} 치수와 ${size} 사이즈표를 비교했어요` } };
  }
  if (topic === "hem" && isLongPants && !knowsLength(fit)) return { known: true, text: `네, ${MAX_HEM_CUT_CM}cm까지 줄일 수 있어요. 이 바지는 치수를 다 알지 못해서 얼마나 줄이면 좋은지는 말씀드리기 어려워요.`, basis: { label: "수선 안내", value: "밑단 줄이기" } };
  if (topic === "hem" && isLongPants) {
    if (!fit.wearable) return { known: true, text: `${MAX_HEM_CUT_CM}cm까지 줄일 수 있어요. 그런데 맞는 사이즈가 없어요. 가장 가까운 ${size}도 ${problemOf(fit)}.`, basis: { label: "치수 계산", value: `${who} 치수와 ${size} 사이즈표를 비교했어요` } };
    if (guessesLength(fit) && fit.hemCutCm > 0) return { known: true, text: `네, ${MAX_HEM_CUT_CM}cm까지 줄일 수 있어요. ${who}은 ${size} 사이즈가 약 ${fit.tooLongCm}cm 길어요. 추정한 치수라서 먼저 입어 보고 줄이는 걸 추천해요. 줄인 옷은 교환과 반품이 안 돼요.`, basis: { label: "치수 계산과 수선 안내", value: "안쪽 기장은 추정한 치수예요" } };
    const need = fit.tooLongCm > MAX_HEM_CUT_CM ? `${who}은 ${size} 사이즈를 입으면 ${MAX_HEM_CUT_CM}cm를 줄여도 ${fit.tooLongCm - MAX_HEM_CUT_CM}cm 길어요.` : fit.hemCutCm > 0 ? `${who}은 ${size} 사이즈를 입으면 ${fit.hemCutCm}cm 줄이는 걸 추천해요.` : `${who}은 ${size} 사이즈를 줄이지 않아도 돼요.`;
    return { known: true, text: `네, ${MAX_HEM_CUT_CM}cm까지 줄일 수 있어요. ${need} 줄인 옷은 교환과 반품이 안 돼요.`, basis: { label: "치수 계산과 수선 안내", value: "옷장에서 줄인 모습을 먼저 볼 수 있어요" } };
  }
  if (topic === "length") {
    const lengths = product.sizes.flatMap(({ size: name, lengthCm, estimated }) => (lengthCm === null ? [] : [`${name} ${estimated.includes("lengthCm") ? "약 " : ""}${lengthCm}cm`]));
    if (lengths.length > 0) return { known: true, text: `총장은 ${lengths.join(", ")}예요.`, basis: { label: "상품 정보", value: "사이즈표" } };
  }
  if (topic === "return") return { known: true, text: "받은 옷은 주문 내역에서 반품을 신청할 수 있어요. 교환은 반품하고 다시 주문하면 돼요. 밑단을 줄인 옷은 교환과 반품이 안 돼요.", basis: { label: "반품 안내", value: "마이페이지, 주문 내역" } };
  if (topic === "fabric") return { known: true, text: `${statement(product.fabric)}.`, basis: { label: "상품 정보", value: "소재" } };
  if (topic === "stretch" && product.fabric.includes("스판")) return { known: true, text: `스판이 들어 있어요. 옷감은 ${statement(product.fabric)}.`, basis: { label: "상품 정보", value: "소재" } };
  if (topic === "color") return { known: true, text: `${product.colors.map(({ name }) => name).join(", ")} 색이 있어요.`, basis: { label: "상품 정보", value: "색" } };
  if (topic === "price") return { known: true, text: `${won(product.salePrice)}이에요.${product.salePercent > 0 ? ` ${product.salePercent}% 할인한 가격이에요.` : ""}`, basis: { label: "상품 정보", value: "가격" } };

  const review = reviewWords[topic] && reviewsOf(product.id).find(({ text }) => reviewWords[topic].test(text));
  if (review) return { known: true, text: `사 입은 손님이 이렇게 적었어요. “${review.text}”`, basis: { label: "후기", value: `${review.name} 님, ${review.size} 구매` } };
  return { known: false, topic, title };
}
