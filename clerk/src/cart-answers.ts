import { bestOf, fitSizes, mainPart, MAX_HEM_CUT_CM, type SizeFit } from "./fit/room.js";
import { bandNote, findSize, guessNote, measureNote, partNames, problemOf, subject, topic } from "./fit/words.js";
import type { BodyProfile, Color, Garment } from "./garment.js";
import type { CartLine } from "./shop-cart.js";
import { wearerOf } from "./shopper.js";
import { brief, findClothes, profileOrReply, type Result, tell, type Turn } from "./tools.js";

/* 장바구니에 담은 옷을 묻는 말의 답. 화면의 단추는 AI를 부르지 않고, 다르게 물으면 담은 옷을 AI에게 알려 주고 도구로 고르게 한다. */

/** 한 묶음에서 이름을 말하는 옷의 수. 나머지는 센다. */
const NAMED = 3;
const LOW_LEFT = 3;
/** 어느 색에나 받쳐 입는 색. 담은 옷이 이 가운데 한 색뿐이면 색을 더 넓힌다. */
const neutral: Color[] = ["black", "white", "gray", "beige", "navy"];

const named = (names: string[]) => (names.length > NAMED ? `${names.slice(0, NAMED).join(", ")} 외 ${names.length - NAMED}벌` : names.join(", "));

/** "장바구니에 담아 줘"는 담아 달라는 말이다. */
const namesCart = /장바구니(?!에\s?(?:담아|넣어)\s?(?:줘|주|달))|(?<!스)카트|담(?:은|긴|겨|았)|담아\s?(?:둔|두었|뒀|놓|놨)/;
export const isAboutCart = (text: string) => namesCart.test(text);

/** AI에게 알려 줄 담은 옷의 수 */
const MAX_TOLD = 20;

/** 담은 옷을 AI에게 알려 주는 글. 담은 옷의 번호로 도구를 부를 수 있게 대화에도 적어 둔다. */
export async function cartNote(turn: Turn): Promise<string> {
  const { conversation, store, signal } = turn;
  const lines = turn.cart ? await turn.cart() : null;
  signal.throwIfAborted();
  if (!lines) return "장바구니를 불러오지 못했다. 담은 옷을 물으면 잠시 뒤에 다시 물어봐 달라고 한다.";
  conversation.cartIds = [...new Set(lines.map(({ productId }) => productId))];
  if (lines.length === 0) return "손님의 장바구니는 비어 있다.";
  const garments = new Map((await store.byIds(conversation.cartIds)).map((garment) => [garment.id, garment]));
  signal.throwIfAborted();
  const told = lines.slice(0, MAX_TOLD).map(({ productId, name, size, colorName }) => {
    const garment = garments.get(productId);
    return JSON.stringify({ ...(garment ? brief(garment) : { id: productId, name }), inCart: { size, color: colorName } });
  });
  conversation.known.push(...told);
  return `손님이 장바구니에 담은 옷:
${told.join("\n")}
- "담은 셔츠"처럼 담은 옷 하나를 물으면 이름을 되묻지 않고, 그 번호로 물은 것에 맞는 도구 하나만 부른다. 사이즈는 measure_size, 상품 정보는 read_product, 함께 입을 옷은 goesWith를 넣은 find_clothes다.
- "한 치수 큰 거"는 sizes에서 inCart의 size 바로 다음 것을 measure_size의 size에 적는다.
- 담은 옷의 이름과 가격은 위에 있으니, "제일 비싼 거"는 도구 없이 옷 이름과 가격으로 답한다.
- 다 합친 금액은 말하지 않는다. 수선비와 할인까지 계산한 금액이 장바구니 화면에 있다고 말한다. 담은 옷을 빼거나 바꾸는 일도 장바구니 화면에서 손님이 한다고 말한다.`;
}

/** "셔츠 빼 줘"나 "다 합쳐서 얼마예요?"에도 AI가 목록을 고를 때가 있어, 어디서 하는지를 늘 함께 말한다. */
const listWords = (lines: CartLine[]) =>
  `장바구니에는 ${subject(named(lines.map(({ name, colorName, size, quantity }) => `${name} ${colorName} ${size}${quantity > 1 ? ` ${quantity}벌` : ""}`)))} 담겨 있어요. 빼거나 바꾸기와 합친 금액은 장바구니 화면에 있어요.`;

export async function answerCart(about: unknown, turn: Turn): Promise<Result> {
  const lines = turn.cart ? await turn.cart() : null;
  turn.signal.throwIfAborted();
  if (!lines) return tell(turn, "장바구니를 불러오지 못했어요. 잠시 뒤에 다시 물어봐 주세요.");
  if (lines.length === 0) return tell(turn, "장바구니에 담은 옷이 없어요.");
  if (about === "list") return tell(turn, listWords(lines));
  if (about === "match") return matchAnswer(lines, turn);
  if (about === "stock") return tell(turn, stockWords(lines));
  const able = profileOrReply(turn.shopper);
  return "profile" in able ? tell(turn, await fitWords(lines, able.profile, turn)) : tell(turn, able.text, able.offers);
}

/** 바지가 줄이기로 한 밑단보다 더 길면 할 말. 장바구니 화면도 긴 바지를 알려 준다. */
function lengthProblem({ tooLongCm, hemCutCm: needed, lengthIsEstimate }: SizeFit, hemCutCm: number): string | null {
  const about = lengthIsEstimate ? "약 " : "";
  if (needed === 0) return null;
  if (tooLongCm > MAX_HEM_CUT_CM) return `길이가 ${about}${tooLongCm}cm 길어서 ${MAX_HEM_CUT_CM}cm를 줄여도 조금 길어요`;
  if (hemCutCm >= needed) return null;
  return hemCutCm > 0 ? `${hemCutCm}cm를 줄여도 길이가 ${about}${tooLongCm - hemCutCm}cm 길어요` : `길이가 ${about}${tooLongCm}cm 길어서 줄이면 돼요`;
}

/** 담은 사이즈마다 맞는지. 안 맞는 옷, 긴 바지, 알 수 없는 옷, 맞는 옷 순서로 말한다. */
async function fitWords(lines: CartLine[], profile: BodyProfile, { store }: Turn): Promise<string> {
  // 색만 다른 줄은 한 번만 잰다.
  const picks = [...new Map(lines.map((line) => [JSON.stringify([line.productId, line.size]), line])).values()];
  const garments = new Map((await store.byIds([...new Set(picks.map(({ productId }) => productId))])).map((garment) => [garment.id, garment]));
  const misfits: string[] = [], long: string[] = [], unknown: string[] = [], fitting: string[] = [];
  /** 옷의 치수가 짐작한 값이라는 말과 그 옷들 */
  const guessed = new Map<string, Set<string>>();
  /** 적혀 있지 않아 견주지 못한 부위와 그 옷들 */
  const unstated = new Map<SizeFit["missing"][number], Set<string>>();
  const used = new Set<"waist" | "hip" | "chest" | "length">();
  /** 맞는다고 말하는 옷은 견주지 못한 부위와 짐작한 치수도 함께 말한다. */
  const noteLimits = (garment: Garment, fit: SizeFit, label: string) => {
    for (const part of fit.missing) unstated.set(part, (unstated.get(part) ?? new Set()).add(label));
    for (const note of measureNote(garment, mainPart(garment.kind), [fit.size])) guessed.set(note, (guessed.get(note) ?? new Set()).add(label));
  };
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
      const otherLong = other && lengthProblem(other, 0);
      if (otherLong) used.add("length");
      if (other) noteLimits(garment, other, `${name} ${other.size}`);
      misfits.push([`${topic(label)} ${blocked.problem}.`, ...bandNote(garment, blocked.part, [fit]), ...measureNote(garment, blocked.part, [fit.size]), ...(other ? [`${topic(other.size)} ${otherLong ? `맞지만 ${otherLong}` : "맞아요"}.`] : [])].join(" "));
      continue;
    }
    // 색이나 수선만 다른 줄이 있으면 가장 덜 줄이는 줄로 본다.
    const tooLong = lengthProblem(fit, Math.min(...lines.filter((line) => line.productId === productId && line.size === size).map(({ hemCutCm }) => hemCutCm)));
    if (tooLong) used.add("length");
    if (tooLong) long.push(`${topic(label)} ${tooLong}.`);
    else fitting.push(label);
    noteLimits(garment, fit, label);
  }
  const isAllFitting = misfits.length === 0 && long.length === 0 && unknown.length === 0;
  return [
    ...misfits.slice(0, NAMED),
    misfits.length > NAMED && `이 밖에 ${misfits.length - NAMED}벌도 안 맞아요.`,
    ...long.slice(0, NAMED),
    long.length > NAMED && `이 밖에 ${long.length - NAMED}벌도 길이가 길어요.`,
    unknown.length > 0 && `${topic(named(unknown))} 치수를 견줄 수 없어 맞는지 모르겠어요.`,
    fitting.length > 0 && (isAllFitting ? `${topic(named(fitting))} ${fitting.length > 1 ? "모두 " : ""}맞아요.` : "나머지는 맞아요."),
    ...[...unstated].map(([part, labels]) => `${topic(named([...labels]))} ${part === "length" ? "길이" : partNames[part]} 치수가 적혀 있지 않아 거기는 견주지 못했어요.`),
    ...[...guessed].map(([note, labels]) => `${named([...labels])}의 ${note}`),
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
