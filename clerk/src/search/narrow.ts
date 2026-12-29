import type { ClerkOffer } from "../contract.js";
import type { Prepared } from "../fixed.js";
import type { Conditions, Garment } from "../garment.js";
import { type Shopper, wearerOf } from "../shopper.js";
import { kindNames, kinds } from "./conditions.js";

/* "겨울에 입을 거 좀 골라 줘"처럼 막연한 말에는 먼저 보여 주고 좁히는 단추를 준다. 누르면 AI에게 묻지 않고, 앞의 조건을 지켜 하나만 더해 찾는다. */

/** 막연한 말로 찾은 조건. 대상(target)은 손님이 말했을 때만 담는다. */
export type Vague = { conditions: Conditions; rest: string };

const CHEAP = 50_000;
const cheap = "5만 원 아래로 보여 줘";
const narrower = new Map<string, Conditions>([...kinds.map((kind): [string, Conditions] => [`${kindNames[kind]}로 보여 줘`, { kinds: [kind] }]), [cheap, { maxPrice: CHEAP }]]);

/** 보여 준 옷에 있는 것으로만 좁힌다. 한 종류뿐이면 종류로는 좁힐 것이 없다. */
export function narrowOffers(found: Garment[]): ClerkOffer[] {
  const shown = [...new Set(found.map(({ kind }) => kind))];
  const under = found.filter(({ price }) => price <= CHEAP).length;
  return [
    ...(shown.length > 1 ? shown.slice(0, 2).map((kind) => `${kindNames[kind]}로 보여 줘`) : []),
    ...(under > 0 && under < found.length ? [cheap] : []),
  ].map((label) => ({ kind: "say", label }));
}

/** 종류를 번갈아 놓는다. 종류도 느낌도 말하지 않으면 번호 순서라, 비슷한 바지만 여섯 벌 나온다. */
export function byTurns(found: Garment[]): Garment[] {
  const groups = kinds.map((kind) => found.filter((one) => one.kind === kind));
  return Array.from({ length: Math.max(0, ...groups.map(({ length }) => length)) }, (_, at) => groups.flatMap((group) => group[at] ?? [])).flat();
}

/** 글 전체가 단추와 같을 때만 고른다. 손님의 성별은 지금 다시 확인해야 맞춤 추천을 끄면 바로 빠진다. */
export function narrowCall(text: string, vague: Vague | undefined, shopper: Shopper): Prepared | null {
  const extra = narrower.get(text.replace(/\s+/g, " ").replace(/[.?! ]+$/, "").trim());
  if (!vague || !extra) return null;
  const { conditions, rest } = vague;
  return { name: "find_clothes", args: { target: wearerOf(shopper), ...conditions, ...extra, rest }, settles: true, ...(conditions.target ? { namedTarget: true } : {}) };
}
