import { bandOf } from "./search/read-query.js";

/*
 * AI가 지어낸 말을 거른다. 맞는 사이즈와 남는 길이는 계산한 문장(fit/words.ts)만 내보내므로, AI가 직접 말하면 늘 뺀다.
 * 가격과 옷 치수는 도구가 알려 준 값일 때만, 세탁이나 후기 이야기는 읽은 적이 있을 때만 내보낸다.
 * 취향을 기억했을 때의 말은 도구(tools.ts)가 하므로, AI가 기억했다고 하면 늘 사실이 아니다.
 */

/** 도구가 알려 준 글에 같은 이야기가 있을 때만 할 수 있는 말 */
const topics: { field: "washing" | "reviews" | "other"; about: string; words: RegExp }[] = [
  { field: "washing", about: "세탁", words: /세탁|드라이클리닝|빨래|빨아|빨면|빨 수|건조기|다림질|드라이|표백|물\s?빠짐|이염/ },
  { field: "reviews", about: "후기", words: /후기|리뷰|평점/ },
  { field: "other", about: "배송", words: /배송|도착|받아 보|받으실/ },
  { field: "other", about: "재고", words: /재고(?!\s*(?:나서|알려|말씀|답))|품절|입고/ },
  { field: "other", about: "교환과 환불", words: /교환|환불|반품/ },
];
/** 뺀 문장에 있던 말. 여러 문장을 뺐으면 마지막 것 */
type Dropped = (typeof topics)[number] | "size" | "price" | "memory";

const size = String.raw`(?:^|[^A-Za-z0-9])(?:XXS|XS|S|M|L|XL|XXL|XXXL|[2-4]XL|F|FREE|\d{2,3})(?:\([^)]*\))?\s*`;
/** "M이 맞는지 볼까요?"처럼 묻는 말은 사이즈를 정해 준 것이 아니다. */
const fits = "맞(?!는지|을지|을까|나요|춰|추)";
const sizeClaims = [
  // 되풀이되는 자리에 \S*처럼 넓은 것을 넣으면 "손님손님손님..."에서 서버가 멈춘다. 정해 둔 말만 넣는다.
  new RegExp(String.raw`${size}(?:사이즈)?\s*(?:이면|이|가|을|를|은|는|로|으로)?\s*(?:(?:손님(?:께는|께|에게는|에게|한테는|한테)?|아주|잘|가장|제일|더|조금)\s*)*(?:${fits}|추천|어울|딱|사시|사면|사세|고르|골라|선택|가시|하시|하면|입으|될|돼|담아|좋|적당|충분|무난|작|크(?!롭)|커|넉넉|편하)`),
  new RegExp(String.raw`${size}사이즈(?:예요|이에요|입니다)`),
  /(?:정|한|평소|원래)\s?사이즈[^.!?]{0,30}(?:사시|사면|입으|고르|추천|좋|돼|되|맞|크게|작게)/,
  /(?:허리|가슴|엉덩이|어깨|길이|기장|(?<![상제소])품|사이즈|치수|몸)(?:이|가|은|는|도|에|에도)?\s*(?:딱|잘|안|꼭)?\s*맞(?:아|습|을 거|네|고|으(?!실지|실까|신지|시는지))/,
  /\d\s*(?:cm|센티|센치)[^.!?]*(?:남|작|커|크(?!롭)|줄|여유)/i,
];
/** 후기에 적힌 "허리가 딱 맞아요", "4cm 줄였어요"는 우리가 잰 것이 아니라 읽은 것이다. 그래도 사이즈를 정해 주는 말(앞의 셋)은 뺀다. */
const quotesReview = /후기|리뷰/;
const ADVICE = 3;
const claimsSize = (sentence: string) => sizeClaims.some((claim, at) => (at < ADVICE || !quotesReview.test(sentence)) && claim.test(sentence));
const claimsMemory = /기억(?:할게|하겠|했|해\s?(?:둘|두|뒀|둬|놓|놨|드릴))|(?:적어|메모해|저장해)\s?(?:둘|두|뒀|놓|놨)/;
/** 답은 한두 문장이면 된다. 모델이 같은 말을 끝없이 되풀이해도 여기까지만 본다. */
const MAX_WORDS = 600;

const lengths = (words: string) => [...words.matchAll(/(\d+(?:\.\d+)?)\s*(?:cm|센티|센치)/gi)].map(([, number]) => Number(number));
/** "39,000원", "3만 9천원", "3만원대"를 모두 원으로 읽는다. */
function prices(words: string): { from: number; to: number }[] {
  const plain = (number = "0") => Number(number.replaceAll(",", ""));
  // "3~4만원대", "3만원~5만원"은 한 덩어리로 읽는다.
  const range = words.match(/(\d+)\s*만?\s*원?\s*~\s*(\d+)\s*만\s*원?\s*(대)?/);
  if (range) {
    const [whole, low, high, band] = range;
    const to = plain(high) * 10_000;
    return [{ from: plain(low) * 10_000, to: band ? to + bandOf(to) : to }, ...prices(words.replace(whole, " "))];
  }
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
export function checkWords(words: string, known: string[], guest: string[]): { text: string; dropped: Dropped | null } {
  const facts = known.join("\n");
  const knownPrices = prices([facts, ...guest].join("\n"));
  const knownLengths = lengths(facts);
  let dropped: Dropped | null = null;
  const kept = words.slice(0, MAX_WORDS).split(/(?<=[.!?])\s+|\n+/).filter((sentence) => {
    if (!sentence.trim()) return false;
    const wrong = topics.find((one) => one.words.test(sentence) && !one.words.test(facts))
      ?? (lengths(sentence).some((cm) => !knownLengths.includes(cm)) || claimsSize(sentence) ? "size" : null)
      ?? (prices(sentence).some(({ from, to }) => !knownPrices.some((price) => price.from >= from && price.from <= to)) ? "price" : null)
      ?? (claimsMemory.test(sentence) ? "memory" : null);
    dropped = wrong ?? dropped;
    return wrong === null;
  });
  return { text: kept.join(" ").trim(), dropped };
}
