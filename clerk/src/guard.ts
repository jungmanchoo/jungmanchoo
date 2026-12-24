/*
 * AI가 지어낸 말을 거른다. AI의 문장에 도구가 알려 준 적 없는 치수, 가격, 맞는 사이즈가 있거나,
 * 읽은 적 없는 세탁이나 후기 이야기가 있으면 그 문장을 내보내지 않는다.
 */

/** 도구가 알려 준 글에 같은 이야기가 있을 때만 할 수 있는 말 */
const topics: { field: "washing" | "reviews" | "other"; about: string; words: RegExp }[] = [
  { field: "washing", about: "세탁", words: /세탁|드라이클리닝|빨래|빨아|빨면|빨 수/ },
  { field: "reviews", about: "후기", words: /후기|리뷰|평점/ },
  { field: "other", about: "배송", words: /배송|도착/ },
  { field: "other", about: "재고", words: /재고|품절|입고/ },
  { field: "other", about: "교환과 환불", words: /교환|환불|반품/ },
];
export type Topic = (typeof topics)[number];

const amounts = /(\d[\d,]*(?:\.\d+)?)\s*(cm|센티|센치|원)/gi;
const sizeClaim = /(?:^|[^A-Za-z0-9])(XXS|XS|S|M|L|XL|XXL|XXXL|F|FREE|\d{2,3})\s*(?:사이즈)?\s*(?:이|가|을|를|은|는|로|으로)?\s*(?:딱|잘|가장|제일)?\s*(?:맞|추천|어울)/i;
const plain = (number: string) => number.replaceAll(",", "");

/**
 * known은 도구가 알려 준 글, guest는 손님이 한 말. 손님이 말한 금액은 되풀이해도 되지만,
 * 손님이 세탁을 물었다고 세탁에 대해 아는 것은 아니라서 둘을 나눈다.
 */
export function checkWords(words: string, known: string[], guest: string[]): { text: string; dropped: Topic | "number" | null } {
  const facts = known.join("\n");
  const numbers = new Set([...[facts, ...guest].join("\n").matchAll(/\d[\d,]*(?:\.\d+)?/g)].map(([number]) => plain(number)));
  let dropped: Topic | "number" | null = null;
  const kept = words.split(/(?<=[.!?])\s+|\n+/).filter((sentence) => {
    if (!sentence.trim()) return false;
    const topic = topics.find((one) => one.words.test(sentence) && !one.words.test(facts));
    if (topic) { dropped = topic; return false; }
    const claim = sentence.match(sizeClaim)?.[1];
    const isInvented = [...sentence.matchAll(amounts)].some(([, number]) => !numbers.has(plain(number)))
      || (claim !== undefined && !new RegExp(`(^|[^A-Za-z0-9])${claim}(이|가) 맞아요`, "i").test(facts));
    if (isInvented) dropped ??= "number";
    return !isInvented;
  });
  return { text: kept.join(" ").trim(), dropped };
}
