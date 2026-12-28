import type { ClerkEvent } from "./contract.js";
import type { Conversation } from "./conversations.js";
import type { Prepared } from "./fixed.js";
import { bestOf, fitSizes, rivalOf } from "./fit/room.js";
import { object } from "./fit/words.js";
import type { Garment } from "./garment.js";
import type { ReviewDigest } from "./garments/reviews.js";
import { kinds, won } from "./search/conditions.js";
import { MIN_REVIEWS } from "./search/review-wish.js";
import { isForOther, isForShopper, isGuessedFor, learn, type Result, type Turn } from "./tools.js";

/*
 * 바로 앞에 보여 준 옷을 견준다. 값과 고르기는 모두 코드가 하고, AI는 손님이 쓸 곳을 말했을 때 한 문장만 덧붙인다.
 * 까닭은 카드에 보이는 값과 늘 맞아야 하므로, 보여 준 옷끼리만 견줘서 말한다.
 */

const MOST = 3;
export const compareLabel = "비교해 줘";

/** 글 전체가 단추와 같을 때만 고른다. 견줄 옷이 없으면 AI가 무엇을 견줄지 묻는다. */
export function compareCall(text: string, { lastShown = [] }: Conversation): Prepared | null {
  return text.replace(/\s+/g, " ").replace(/[.?! ]+$/, "").trim() === compareLabel && lastShown.length > 1 ? { name: "compare_clothes", args: {}, settles: true } : null;
}

type Seen = { garment: Garment; /** 맞는 사이즈. 맞는 것이 없으면 false, 모르면 null */ size: string | false | null; reviews: ReviewDigest | null };
const starsOf = ({ reviews }: Seen) => (reviews && reviews.count >= MIN_REVIEWS ? reviews.stars : null);
const fitRank = ({ size }: Seen) => (size === null ? 1 : size === false ? 0 : 2);

export async function compareClothes(raw: Record<string, unknown>, turn: Turn): Promise<Result> {
  const { store, shopper, conversation, send } = turn;
  const all = await store.byIds(conversation.lastShown ?? []);
  // 바지와 상의는 값과 후기로 견줄 수 없다. 섞여 있으면 가장 많은 종류만 견준다.
  const garments = kinds.map((kind) => all.filter((garment) => garment.kind === kind)).reduce((most, one) => (one.length > most.length ? one : most));
  if (garments.length < 2) return { content: "견줄 옷이 없음. 무엇을 견줄지 손님에게 묻거나 먼저 옷을 찾을 것", unfinished: true };

  // 남이 입을 옷이거나 맞춤 추천을 끈 손님이면 치수를 쓰지 않는다.
  const isTheirs = !conversation.isLastForOther && !isForOther(turn) && garments.every(({ target }) => isForShopper(target, shopper, turn.text));
  const profile = isTheirs && shopper.kind === "member" && shopper.personalized ? shopper.bodyProfile : null;
  const sizeOf = (garment: Garment) => {
    const fits = profile ? fitSizes(profile.body, garment, profile.preference) : [];
    const best = bestOf(fits);
    if (!best?.wearable) return best && false;
    const rival = rivalOf(fits, best);
    return rival ? `${best.size} 또는 ${rival.size}` : best.size;
  };
  const seen = await Promise.all(garments.map(async (garment): Promise<Seen> => ({ garment, size: sizeOf(garment), reviews: await store.reviewsOf(garment.id) })));
  const shown = seen.sort((a, b) => fitRank(b) - fitRank(a) || (starsOf(b) ?? 0) - (starsOf(a) ?? 0) || a.garment.price - b.garment.price || a.garment.id.localeCompare(b.garment.id)).slice(0, MOST);

  const isGuessed = profile !== null && isGuessedFor(garments, profile);
  const row = (label: string, value: (one: Seen) => string | null) => ({ label, values: shown.map(value) });
  const rows = [
    row("가격", ({ garment }) => won(garment.price)),
    ...(profile ? [row(isGuessed ? "사이즈(짐작한 치수로)" : "사이즈", ({ size }) => (size === false ? "맞는 사이즈 없음" : size))] : []),
    row("소재", ({ garment }) => garment.material.split(" / ")[0]!.trim() || null),
    row("후기", ({ reviews }) => reviews && `별점 ${reviews.stars.toFixed(1)} (${reviews.count}개)`),
  ].filter(({ values }) => values.some((value) => value !== null));

  const reason = reasonFor(shown, isGuessed);
  const [first] = shown;
  const count = shown.length === 2 ? "두 벌" : "세 벌";
  const text = reason ? `${count} 가운데 ${object(first!.garment.name)} 권해 드려요. ${reason}`
    : first!.size === false ? `${isGuessed ? "짐작한 치수로 보면 " : ""}${count} 모두 맞는 사이즈가 없어서 하나를 권하지는 않을게요.` : shown.some(({ size }) => size === false) ? `${isGuessed ? "짐작한 치수로 보면 " : ""}맞는 사이즈가 없는 옷을 빼면 나머지는 비슷해서 하나를 고르기 어려워요.`
    : `${count}이 비슷해서 하나를 고르기 어려워요. 값을 보고 골라 보세요.`;
  const card: ClerkEvent = { type: "compare", productIds: shown.map(({ garment }) => garment.id), rows, pick: reason ? first!.garment.id : null };
  send({ type: "say", text });
  send(card);
  learn(turn, { rows, text });
  const purpose = typeof raw.purpose === "string" ? raw.purpose.trim().slice(0, 100) : "";
  if (!purpose) return { content: { rows, text }, ends: true };
  return {
    content: { rows, text, about: shown.map(({ garment: { name, description } }) => ({ name, about: description.slice(0, 200) })), rule: `표와 권한 옷은 손님에게 이미 보여 줬음. ${reason ? `권한 옷(${first!.garment.name})이` : "어느 옷이"} "${purpose}"에 어떤지 about에 적힌 것만으로 한 문장만 덧붙일 것` },
    ends: true, asksWords: true,
  };
}

/** 맨 앞의 옷을 권하는 까닭. 맞는 정도가 같은 옷끼리만 별점과 값을 견준다. 나은 것이 없으면 null */
function reasonFor([first, ...others]: Seen[], isGuessed: boolean): string | null {
  if (!first || others.length === 0 || first.size === false) return null;
  const guessed = isGuessed ? "짐작한 치수로 보면 " : "";
  const peers = others.filter((one) => fitRank(one) === fitRank(first));
  if (peers.length === 0) return first.size ? `${guessed}맞는 사이즈가 있는 옷은 이것뿐이에요.` : null;
  const reasons = [];
  const mine = starsOf(first), rest = peers.map(starsOf).filter((stars) => stars !== null);
  // 화면에는 소수 첫째 자리까지 보이므로, 보이는 값이 같으면 더 높다고 하지 않는다.
  if (mine !== null && rest.length > 0 && rest.every((stars) => stars.toFixed(1) < mine.toFixed(1))) reasons.push(`후기가 ${MIN_REVIEWS}개 이상인 옷 가운데 별점이 가장 높아요.`);
  if (peers.every(({ garment }) => garment.price > first.garment.price)) reasons.push("제일 싸요.");
  if (reasons.length === 0) return null;
  return `${peers.length < others.length ? `${guessed}${first.size ? "맞는 사이즈가 있는 옷 가운데" : "맞는 사이즈가 없는 옷을 빼고"} 골랐어요. 그중 ` : ""}${reasons.join(" ")}`;
}
