import { bestOf, fitSizes, mainPart, type RoomPart } from "./fit/room.js";
import { findSize, guessNote, measureNote, partNames, problemOf, subject, topic } from "./fit/words.js";
import type { BodyProfile, Color } from "./garment.js";
import type { CartLine } from "./shop-cart.js";
import { wearerOf } from "./shopper.js";
import { findClothes, profileOrReply, type Result, tell, type Turn } from "./tools.js";

/* 장바구니에 담은 옷을 묻는 단추의 답. AI의 도구 목록에는 없고, AI를 부르지 않는다. */

/** 한 묶음에서 이름을 말하는 옷의 수. 나머지는 센다. */
const NAMED = 3;
const LOW_LEFT = 3;
/** 어느 색에나 받쳐 입는 색. 담은 옷이 이 가운데 한 색뿐이면 색을 더 넓힌다. */
const neutral: Color[] = ["black", "white", "gray", "beige", "navy"];

const named = (names: string[]) => (names.length > NAMED ? `${names.slice(0, NAMED).join(", ")} 외 ${names.length - NAMED}벌` : names.join(", "));

export async function answerCart(about: unknown, turn: Turn): Promise<Result> {
  const lines = turn.cart ? await turn.cart() : null;
  turn.signal.throwIfAborted();
  if (!lines) return tell(turn, "장바구니를 불러오지 못했어요. 잠시 뒤에 다시 물어봐 주세요.");
  if (lines.length === 0) return tell(turn, "장바구니에 담은 옷이 없어요.");
  if (about === "match") return matchAnswer(lines, turn);
  if (about === "stock") return tell(turn, stockWords(lines));
  const able = profileOrReply(turn.shopper);
  return "profile" in able ? tell(turn, await fitWords(lines, able.profile, turn)) : tell(turn, able.text, able.offers);
}

/** 담은 사이즈마다 맞는지. 안 맞는 옷, 알 수 없는 옷, 맞는 옷 순서로 말한다. */
async function fitWords(lines: CartLine[], profile: BodyProfile, { store }: Turn): Promise<string> {
  // 색만 다른 줄은 한 번만 잰다.
  const picks = [...new Map(lines.map((line) => [JSON.stringify([line.productId, line.size]), line])).values()];
  const garments = new Map((await store.byIds([...new Set(picks.map(({ productId }) => productId))])).map((garment) => [garment.id, garment]));
  const misfits: string[] = [], unknown: string[] = [], fitting: string[] = [];
  /** 적혀 있지 않아 견주지 못한 부위와 그 옷들 */
  const unstated = new Map<RoomPart, string[]>();
  const used = new Set<"waist" | "hip" | "chest">();
  for (const { productId, name, size } of picks) {
    const label = `${name} ${size}`;
    const garment = garments.get(productId);
    // 화면에는 원피스의 핏 식이 없다.
    const row = garment && garment.kind !== "dress" ? findSize(garment, size) : undefined;
    const fits = garment && row ? fitSizes(profile.body, garment, profile.preference) : [];
    const fit = fits.find((one) => one.size === row?.size);
    if (!garment || !fit) { unknown.push(label); continue; }
    used.add(mainPart(garment.kind));
    const blocked = problemOf(profile.body, garment, fit);
    if (blocked) {
      used.add(blocked.part);
      const other = bestOf(fits.filter((one) => one.wearable));
      misfits.push([`${topic(label)} ${blocked.problem}.`, ...measureNote(garment, blocked.part, [fit.size]), ...(other ? [`${topic(other.size)} 맞아요.`] : [])].join(" "));
      continue;
    }
    fitting.push(label);
    for (const part of fit.missing) if (part !== "length") unstated.set(part, [...(unstated.get(part) ?? []), label]);
  }
  const isAllFitting = misfits.length === 0 && unknown.length === 0;
  return [
    ...misfits.slice(0, NAMED),
    misfits.length > NAMED && `이 밖에 ${misfits.length - NAMED}벌도 안 맞아요.`,
    unknown.length > 0 && `${topic(named(unknown))} 치수를 견줄 수 없어 맞는지 모르겠어요.`,
    fitting.length > 0 && (isAllFitting ? `${topic(named(fitting))} ${fitting.length > 1 ? "모두 " : ""}맞아요.` : "나머지는 맞아요."),
    ...[...unstated].map(([part, labels]) => `${topic(named(labels))} ${partNames[part]} 치수가 적혀 있지 않아 거기는 견주지 못했어요.`),
    ...guessNote(profile, [...used]),
  ].filter(Boolean).join(" ");
}

/** 품절, 담은 수보다 적게 남은 옷, 곧 품절될 옷. 남은 수를 모르면(null) 품절이 아니라 모르는 것이다. */
function stockWords(lines: CartLine[]): string {
  // 밑단 길이만 다른 줄은 같은 옷이라 담은 수를 더한다. (화면의 cart-page.tsx와 같다)
  const variants = new Map<string, { label: string; left: number | null; quantity: number }>();
  for (const { productId, name, size, colorName, quantity, left } of lines) {
    const key = JSON.stringify([productId, size, colorName]);
    variants.set(key, { label: `${name} ${colorName} ${size}`, left, quantity: (variants.get(key)?.quantity ?? 0) + quantity });
  }
  const known = [...variants.values()].flatMap(({ left, ...one }) => (left === null ? [] : [{ ...one, left }]));
  const unknown = variants.size - known.length;
  if (known.length === 0) return "담은 옷의 재고는 알 수 없어요.";
  const sold = known.filter(({ left }) => left === 0);
  const short = known.filter(({ left, quantity }) => left > 0 && left < quantity);
  const low = known.filter(({ left, quantity }) => left > 0 && left >= quantity && left <= LOW_LEFT);
  const said = [
    sold.length > 0 && `${topic(named(sold.map(({ label }) => label)))} 품절이에요.`,
    short.length > 0 && `${topic(named(short.map(({ label, left, quantity }) => `${label}(${left}벌 남음, ${quantity}벌 담음)`)))} 담은 수만큼 살 수 없어요.`,
    low.length > 0 && `${subject(named(low.map(({ label, left }) => `${label}(${left}벌 남음)`)))} 곧 품절될 수 있어요.`,
  ].filter(Boolean);
  if (said.length === 0) said.push(`${topic(named(known.map(({ label }) => label)))} 곧 품절될 정도는 아니에요.`);
  if (unknown > 0) said.push(`나머지 ${unknown}가지는 재고를 알 수 없어요.`);
  return said.join(" ");
}

/** 담은 옷 하나를 골라 어울리는 옷을 찾는다. 체크한 옷이 먼저다. */
async function matchAnswer(lines: CartLine[], turn: Turn): Promise<Result> {
  const ids = [...new Set(lines.map(({ productId }) => productId))];
  const garments = await turn.store.byIds(ids);
  const base = [...lines.filter(({ checked }) => checked), ...lines].flatMap(({ productId }) => garments.find(({ id }) => id === productId) ?? [])[0];
  if (!base) return tell(turn, "담은 옷의 정보를 찾지 못해서 어울리는 옷을 고르지 못했어요.", [{ kind: "say", label: "싼 옷부터 보여 줘" }]);
  const [only, second] = base.colors;
  return findClothes({
    colors: only && !second && neutral.includes(only) ? [...neutral, "blue", "brown", "khaki"] : neutral,
    // 함께 입을 옷이라 담은 옷의 대상을 따른다.
    target: base.target === "유니섹스" ? wearerOf(turn.shopper) : base.target,
  }, turn, { base, except: ids });
}
