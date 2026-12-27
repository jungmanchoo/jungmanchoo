import type { Connection } from "../db.js";
import type { GarmentGender, ProductActionKind } from "../generated/prisma/enums.js";
import { isOnSale, onSale } from "./product.js";

/* 손님이 본 옷, 입어 본 옷, 담은 옷, 산 옷과 닮은 옷을 고른다. 언어 모델 없이 계산만 한다. */

/** 팀이 정한 값이 아니라 시작 값이다. 실제 기록이 쌓이면 바꾼다. 반품은 산 점수를 없애기만 한다. */
const weights: Record<Exclude<ProductActionKind, "return">, number> = { view: 1, try: 3, cart: 4, buy: 5 };
/** 이만큼 지난 행동은 오늘 행동의 절반으로 센다. */
const HALF_DAYS = 30;
/** 한 손님의 기록을 최근 것부터 이만큼만 읽는다. */
const MAX_ACTIONS = 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
/** 같은 종류나 같은 브랜드가 하나 나올 때마다 다음 것의 점수를 이만큼으로 줄인다. 한 가지만 이어지지 않게 한다. */
const REPEAT = 0.92;

export type Action = { productId: string; action: ProductActionKind; createdAt: Date; /** 취소했거나 반품한 주문의 기록 */ undone: boolean };
export type Clothes = { id: string; kind: string; brandId: string; gender: GarmentGender | null; tags: string[]; canBuy: boolean };

/** 옷의 특징. 상품명의 낱말도 쓴다. 흔한 낱말은 드문 낱말보다 약하게 센다. */
export const tagsOf = ({ name, kind, brandId, detail, colors }: { name: string; kind: string; brandId: string; detail: string; colors: { family: string }[] }) => [
  ...new Set([
    `kind:${kind}`,
    `brand:${brandId}`,
    ...(detail === "plain" ? [] : [`detail:${detail}`]),
    ...colors.map(({ family }) => `color:${family}`),
    // 두 글자 영어는 IN, UP처럼 옷을 설명하지 않는 말이 대부분이다.
    ...(name.normalize("NFC").toLowerCase().match(/[가-힣]{2,}|[a-z]{3,}/g) ?? []).map((word) => `word:${word}`),
  ]),
];

/** 옷마다 가장 강한 행동 하나만 센다. 새로고침을 여러 번 해도 점수가 오르지 않는다. */
function pointsOf(actions: Action[], now: number) {
  const points = new Map<string, number>();
  for (const { productId, action, createdAt, undone } of actions) {
    if (undone || action === "return") continue;
    const point = weights[action] * 0.5 ** ((now - createdAt.getTime()) / DAY_MS / HALF_DAYS);
    points.set(productId, Math.max(points.get(productId) ?? 0, point));
  }
  return points;
}

/** 닮은 옷의 번호를 많이 닮은 것부터 준다. 기록이 없으면 비어 있다. */
export function pickAlike({ clothes, actions, sex, skip, count, now }: {
  clothes: Clothes[];
  actions: Action[];
  /** 체형을 적지 않은 손님이면 null */
  sex: "female" | "male" | null;
  /** 이미 다른 자리에 보여 주는 옷과 담거나 산 옷 */
  skip: string[];
  count: number;
  now: number;
}): string[] {
  const points = pointsOf(actions, now);
  const liked = clothes.filter(({ id }) => points.has(id));
  if (liked.length === 0) return [];

  const holders = new Map<string, number>();
  for (const { tags } of clothes) for (const tag of tags) holders.set(tag, (holders.get(tag) ?? 0) + 1);
  const rarity = (tag: string) => Math.log(1 + clothes.length / holders.get(tag)!);
  const taste = new Map<string, number>();
  for (const { id, tags } of liked) for (const tag of tags) taste.set(tag, (taste.get(tag) ?? 0) + points.get(id)!);

  // 남이 입는 옷을 권하지 않는다. 손님이 직접 찾아본 성별의 옷은 권한다.
  const genders = new Set<string | null>([sex, ...liked.map(({ gender }) => gender)].filter((gender) => gender === "female" || gender === "male"));
  const isWorn = ({ gender }: Clothes) => gender === null || gender === "unisex" || genders.size === 0 || genders.has(gender);

  const done = new Set(skip);
  const left = clothes.filter((each) => each.canBuy && !done.has(each.id) && isWorn(each)).map((each) => ({
    ...each,
    // 특징이 많은 옷이 그 까닭만으로 앞에 나오지 않게 특징의 크기로 나눈다.
    score: each.tags.reduce((sum, tag) => sum + (taste.get(tag) ?? 0) * rarity(tag), 0) / Math.sqrt(each.tags.reduce((sum, tag) => sum + rarity(tag), 0)),
  })).filter(({ score }) => score > 0).sort((a, b) => b.score - a.score || (a.id < b.id ? 1 : -1));

  const picked: typeof left = [];
  while (picked.length < count && left.length > 0) {
    const valueOf = ({ score, kind, brandId }: (typeof left)[number]) => score * REPEAT ** (picked.filter((one) => one.kind === kind).length + picked.filter((one) => one.brandId === brandId).length);
    picked.push(...left.splice(left.reduce((best, each, index) => (valueOf(each) > valueOf(left[best]) ? index : best), 0), 1));
  }
  return picked.map(({ id }) => id);
}

/** 손님의 기록을 읽어 닮은 옷을 고른다. 맞춤 추천을 끈 손님에게는 고르지 않는다. */
export async function alikeFor(db: Connection, userId: string, { skip, count }: { skip: string[]; count: number }): Promise<string[]> {
  const { personalized, bodyProfile } = await db.user.findUniqueOrThrow({ where: { id: userId }, select: { personalized: true, bodyProfile: { select: { sex: true } } } });
  if (!personalized) return [];
  const rows = await db.productAction.findMany({
    where: { userId },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: MAX_ACTIONS,
    include: { orderItem: { select: { shipment: { select: { canceledAt: true, order: { select: { canceledAt: true } } } }, actions: { where: { action: "return" }, select: { id: true }, take: 1 } } } },
  });
  if (rows.length === 0) return [];
  // 오래전에 담거나 산 옷도 권하지 않도록 개수 제한 없이 따로 읽는다.
  const owned = await db.productAction.findMany({ where: { userId, action: { in: ["cart", "buy"] } }, distinct: "productId", select: { productId: true } });
  // 지금은 팔지 않는 옷도 취향을 알려 준다. 파는 옷이 수천 벌로 늘면 특징을 미리 계산해 둔다.
  const products = await db.product.findMany({
    where: { OR: [onSale, { id: { in: rows.map(({ productId }) => productId) } }] },
    select: { id: true, name: true, kind: true, brandId: true, gender: true, detail: true, status: true, brand: { select: { status: true } }, colors: { select: { family: true } }, variants: { select: { stock: true } } },
  });
  return pickAlike({
    clothes: products.map((product) => ({
      id: product.id, kind: product.kind, brandId: product.brandId, gender: product.gender, tags: tagsOf(product),
      // 재고가 null이면 품절이 아니라 모르는 것이다.
      canBuy: isOnSale(product) && (product.variants.length === 0 || product.variants.some(({ stock }) => stock !== 0)),
    })),
    actions: rows.map(({ productId, action, createdAt, orderItem }) => ({ productId, action, createdAt, undone: !!orderItem && (orderItem.shipment.order.canceledAt !== null || orderItem.shipment.canceledAt !== null || orderItem.actions.length > 0) })),
    sex: bodyProfile?.sex ?? null,
    skip: [...skip, ...owned.map(({ productId }) => productId)],
    count, now: Date.now(),
  });
}
