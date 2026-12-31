import type { ReviewDigest } from "../garments/reviews.js";
import { type Opinion, opinionNames, opinionsIn } from "./opinions.js";

/* "후기 좋은 바지", "후기 많은 코트", "안 비친다는 후기 많은 셔츠"를 읽고, 옷마다 센 후기로 순서를 정한다. */

export type ReviewWish = { by: "stars" } | { by: "count" } | { by: "opinion"; opinion: Opinion };

/** 손님이 후기를 말했을 때만 후기로 찾는다. "안 비치는 셔츠"는 전처럼 상품 설명으로 찾는다. */
const saysReview = /후기|리뷰|별점|평점/;
const most = "(?:제일 |가장 |아주 |정말 |진짜 )?";
/** "후기 좋은 편이에요?"는 옷을 찾는 말이 아니라 묻는 말이다. */
const asking = "(?! ?(?:편|가요|지요?|건가|거예요|거야|데))";
/** "후기 많은 거 말고", "작다는 후기 많은 옷은 싫어요" */
const refused = /^ ?(?:[가-힣]{1,8} )?(?:[가-힣]{1,3} ?)?(?:말고|빼|싫|제외|아닌)/;
const said = "((?:[가-힣]+ ){0,2}[가-힣]+(?:다는|단|다고 하는))";
const talk = "(?:말|얘기|이야기|내용|글|사람)";
const byOpinion = [
  new RegExp(`${said} ?(?:후기|리뷰)(?:가|이|도)? ?${most}(?:많은|있는|많이 (?:달린|있는))(?: ?순(?:으로|서로)?)?${asking}`),
  new RegExp(`(?:후기|리뷰)(?:에|에서|에는|가|중에)? ${said} ?${talk}(?:이|가)? ?${most}(?:많은|있는|많이 있는)${asking}`),
];
/** "작다는 후기 없는 바지"는 많은 순서로 찾으면 반대가 된다. */
const wantsNone = new RegExp(`(?:후기|리뷰|${talk})(?:가|이|은|는|도)? ?(?:하나도 |거의 |별로 )?(?:없|적은|적게)`);
const byStars = new RegExp(`(?:후기|리뷰|별점|평점)(?:가|이|도|은|는)? ?${most}(?:좋은|높은|괜찮은)(?: ?순(?:으로|서로)?)?${asking}`);
const byCount = new RegExp(`(?:후기|리뷰)(?:가|이|도|은|는)? ?${most}많은(?: ?순(?:으로|서로)?)?${asking}`);

/** 후기로 찾아 달라는 말과, 그 말을 뺀 나머지. 뜻이 분명하지 않으면 null */
export function readReviewWish(text: string): { wish: ReviewWish; left: string } | null {
  const spoken = text.replace(/\s+/g, " ").trim();
  if (!saysReview.test(spoken) || wantsNone.test(spoken)) return null;
  // "후기에 허리 편하다는 말 많은"의 "후기에"와 "빨아도 줄지 않는다는"의 "빨아도"도 후기 이야기다.
  const without = (part: string) => spoken.replace(part, " ").replace(/(?:후기|리뷰)(?:에서|에는|에|가|중에)(?= )|(?<![가-힣])(?:빨아도|빨면|세탁해도|세탁하면)(?= )/g, " ").replace(/\s+/g, " ").trim();
  for (const pattern of byOpinion) {
    const match = spoken.match(pattern);
    if (match && isRefused(match)) return null;
    const phrase = match && shortest(match[1]!);
    if (phrase) return { wish: { by: "opinion", opinion: phrase.opinion }, left: without(match[0].slice(match[0].indexOf(phrase.words))) };
    // "비싸다는 후기 많은 옷"처럼 세지 않는 이야기를 후기가 많은 순서로 바꿔 답하지 않는다.
    if (match) return null;
  }
  // "작다는 후기가 걱정인데"처럼 어떤 후기인지 말했는데 찾아 달라는 말은 아니면 AI에게 맡긴다.
  if (/(?:다는|단|다고 하는) ?(?:후기|리뷰)/.test(spoken)) return null;
  const stars = spoken.match(byStars);
  if (stars && isRefused(stars)) return null;
  if (stars) return { wish: { by: "stars" }, left: without(stars[0]) };
  const count = spoken.match(byCount);
  return count && !isRefused(count) ? { wish: { by: "count" }, left: without(count[0]) } : null;
}

const isRefused = (match: RegExpMatchArray) => refused.test(match.input!.slice(match.index! + match[0].length));

/** "코트 따뜻하다는"에서 "따뜻하다는"만 남긴다. "안 비친다는"의 "안"을 빼면 뜻이 뒤집히므로, 의견이 그대로일 때까지만 줄인다. */
function shortest(phrase: string): { words: string; opinion: Opinion } | null {
  const words = phrase.split(" ");
  const readings = words.map((_, at) => words.slice(at).join(" ")).map((part) => ({ words: part, found: opinionsIn(part.replace(/(?:다는|단|다고 하는)$/, "다")) }));
  const start = readings.findIndex(({ found }) => found.length === 1);
  // "안 두껍다는"은 뒤집은 뜻이 분명하지 않아 읽지 못한다. "안"을 떼고 두껍다는 후기로 찾으면 반대가 된다.
  if (start < 0 || /^(?:안|못|덜)$/.test(words[start - 1] ?? "")) return null;
  const opinion = readings[start]!.found[0]!;
  let end = start;
  while (readings[end + 1]?.found.length === 1 && readings[end + 1]!.found[0] === opinion) end++;
  return { words: readings[end]!.words, opinion };
}

/** AI가 옮겨 적은 "후기 좋은, 안 비치는"을 뺀다. 남겨 두면 상품 설명에 없는 말로 찾는다. */
export const withoutWish = (rest: string, wish: ReviewWish) =>
  rest.split(/[,，]/).filter((part) => !saysReview.test(part) && !(wish.by === "opinion" && opinionsIn(part).includes(wish.opinion))).join(",").trim();

/** 후기가 이만큼은 있어야 별점을 견준다. 한 사람이 5점을 준 옷이 맨 앞에 오지 않게 한다. */
export const MIN_REVIEWS = 5;
/** 같은 말을 한 후기가 이만큼은 있어야 그런 후기가 있는 옷으로 본다. */
const MIN_SAME = 2;

export type Counted = Pick<ReviewDigest, "count" | "stars" | "opinions">;
/** 순서를 정할 수. 바라는 후기가 달린 옷만 준다. 뜻이 맞서는 후기가 더 많은 옷은 뺀다. */
export function rank(reviews: Map<string, Counted>, wish: ReviewWish): Map<string, [score: number, tie: number]> {
  const ranked = new Map<string, [number, number]>();
  for (const [id, { count, stars, opinions }] of reviews) {
    if (wish.by === "count") ranked.set(id, [count, stars]);
    else if (wish.by === "stars") { if (count >= MIN_REVIEWS) ranked.set(id, [stars, count]); }
    else {
      const same = opinions[wish.opinion] ?? 0;
      const topic = wish.opinion.split(":")[0]!;
      const against = Object.entries(opinions).reduce((sum, [one, times]) => sum + (one !== wish.opinion && one.startsWith(`${topic}:`) ? times : 0), 0);
      if (same >= MIN_SAME && same > against) ranked.set(id, [same - against, same / count]);
    }
  }
  return ranked;
}

/** 무엇을 보고 순서를 정했는지. first는 맨 앞에 보여 준 옷의 후기 */
export function orderWords(wish: ReviewWish, first: Counted): string {
  if (wish.by === "stars") return ` 별점이 높은 것부터 보여 드릴게요. 맨 앞의 옷은 후기 ${first.count}개에 평균 ${first.stars.toFixed(1)}점이에요.`;
  if (wish.by === "count") return ` 후기가 많은 것부터 보여 드릴게요. 맨 앞의 옷은 후기가 ${first.count}개예요.`;
  return ` ${opinionNames[wish.opinion]} 후기가 많은 것부터 보여 드릴게요. 맨 앞의 옷은 후기 ${first.count}개 가운데 ${first.opinions[wish.opinion]}개가 그렇게 말해요.`;
}
