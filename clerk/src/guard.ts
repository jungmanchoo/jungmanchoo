import { bandOf } from "./search/read-query.js";

/*
 * AI가 지어낸 말을 거른다. 맞는 사이즈와 남는 길이는 계산한 문장(fit/words.ts)만 내보내므로, AI가 직접 말하면 늘 뺀다.
 * 가격과 옷 치수는 도구가 알려 준 값일 때만, 세탁이나 후기 이야기는 읽은 적이 있을 때만 내보낸다.
 */

/** 도구가 알려 준 글에 같은 이야기가 있을 때만 할 수 있는 말 */
const topics: { field: "washing" | "reviews" | "other"; about: string; words: RegExp }[] = [
  { field: "washing", about: "세탁", words: /세탁|드라이클리닝|빨래|빨아|빨면|빨 수|건조기|다림질|드라이|표백|물\s?빠짐|이염/ },
  { field: "reviews", about: "후기", words: /후기|리뷰|평점/ },
  { field: "other", about: "배송", words: /배송|도착|받아 보|받으실/ },
  { field: "other", about: "재고", words: /재고|품절|입고/ },
  { field: "other", about: "교환과 환불", words: /교환|환불|반품/ },
];
export type Topic = (typeof topics)[number];

const size = String.raw`(?:^|[^A-Za-z0-9])(?:XXS|XS|S|M|L|XL|XXL|XXXL|[2-4]XL|F|FREE|\d{2,3})(?:\([^)]*\))?\s*`;
/** "M이 맞는지 볼까요?"처럼 묻는 말은 사이즈를 정해 준 것이 아니다. */
const fits = "맞(?!는지|을지|을까|나요|춰|추)";
const sizeClaims = [
  new RegExp(String.raw`${size}(?:사이즈)?\s*(?:이|가|을|를|은|는|로|으로)?\s*(?:(?:손님\S*|아주|잘|가장|제일|더|조금)\s*)*(?:${fits}|추천|어울|딱|사시|사면|사세|고르|골라|선택|가시|입으시|작|크|커|넉넉|편하)`),
  new RegExp(String.raw`${size}사이즈(?:예요|이에요|입니다)`),
  /(?:허리|가슴|엉덩이|어깨|길이|기장|(?<![상제소])품|사이즈|치수|몸)(?:이|가|은|는|도|에|에도)?\s*(?:딱|잘|안|꼭)?\s*맞(?:아|습|을 거|네|고|으)/,
  /\d\s*(?:cm|센티|센치)[^.!?]*(?:남|작|커|크|줄|여유)/i,
];
/** 후기에 적힌 "4cm 줄였어요"는 우리가 잰 것이 아니라 읽은 것이다. */
const quotesReview = /후기|리뷰/;

const lengths = (words: string) => [...words.matchAll(/(\d+(?:\.\d+)?)\s*(?:cm|센티|센치)/gi)].map(([, number]) => Number(number));
/** "39,000원", "3만 9천원", "3만원대"를 모두 원으로 읽는다. */
function prices(words: string): { from: number; to: number }[] {
  const plain = (number = "0") => Number(number.replaceAll(",", ""));
  return [...words.matchAll(/(\d[\d,]*(?:\.\d+)?)\s*(?:만\s*(?:(\d[\d,]*)\s*(?:(천)\s*원?|원)|원)?|(천)\s*원|원)\s*(대)?/g)].map(([whole, first, second, isThousands, onlyThousands, band]) => {
    const amount = whole.includes("만") ? plain(first) * 10_000 + plain(second) * (isThousands ? 1_000 : 1) : plain(first) * (onlyThousands ? 1_000 : 1);
    const from = Math.round(amount);
    return { from, to: band ? from + bandOf(from) : from };
  });
}

/**
 * known은 도구가 알려 준 글, guest는 손님이 한 말. 손님이 말한 금액은 되풀이해도 되지만,
 * 손님이 세탁을 물었다고 세탁에 대해 아는 것은 아니라서 둘을 나눈다.
 */
export function checkWords(words: string, known: string[], guest: string[]): { text: string; dropped: Topic | "size" | "price" | null } {
  const facts = known.join("\n");
  const knownPrices = prices([facts, ...guest].join("\n"));
  const knownLengths = lengths(facts);
  let dropped: Topic | "size" | "price" | null = null;
  const kept = words.split(/(?<=[.!?])\s+|\n+/).filter((sentence) => {
    if (!sentence.trim()) return false;
    const wrong = topics.find((one) => one.words.test(sentence) && !one.words.test(facts))
      ?? (lengths(sentence).some((cm) => !knownLengths.includes(cm)) || (!quotesReview.test(sentence) && sizeClaims.some((claim) => claim.test(sentence))) ? "size" : null)
      ?? (prices(sentence).some(({ from, to }) => !knownPrices.some((price) => price.from >= from && price.from <= to)) ? "price" : null);
    dropped = wrong ?? dropped;
    return wrong === null;
  });
  return { text: kept.join(" ").trim(), dropped };
}
