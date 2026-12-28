import type { Product } from "@/features/catalog/catalog-types";

/** 아바타 뒤에 세울 장소. 이름은 public/fitting/의 ROOMS와 같다. */
export const rooms = { fitting: "피팅룸", office: "사무실", cafe: "저녁 카페", out: "맑은 야외", golf: "골프장", tennis: "테니스장", gym: "헬스장", pool: "수영장", mountain: "산길", wedding: "결혼식장", interview: "면접장", runway: "런웨이" };
export type Room = keyof typeof rooms;
/** 장소와 그곳에서 할 동작. 동작의 이름은 public/fitting/fit_compare.html의 것이다. */
export type Scene = { room: Room; act: string };

/** 상품의 이름과 브랜드로 어디에서 입을 옷인지 짐작한다. 위에서부터 처음 맞는 것을 쓴다. 우리가 정한 규칙이고, 손님에게 물어본 것이 아니다. */
const rules: [RegExp, Scene][] = [
  [/골프|golf/i, { room: "golf", act: "golf" }],
  [/테니스|tennis/i, { room: "tennis", act: "tennis" }],
  [/수영|래시가드|swim/i, { room: "pool", act: "swim" }],
  [/등산|트레킹|하이킹|아웃도어|코오롱스포츠|kolon ?sport/i, { room: "mountain", act: "hike" }],
  [/조거|트레이닝|트랙|우븐|레깅스|스웨트 ?팬츠/i, { room: "gym", act: "squat" }],
  [/슬랙스|정장|수트|치노|셔츠|블레이저|재킷|자켓/i, { room: "office", act: "walk" }],
  [/원피스|드레스|블라우스|트위드/i, { room: "wedding", act: "guest" }],
];
const outside: Scene = { room: "out", act: "walk" };
const sceneOf = ({ brand, name }: Product) => rules.find(([pattern]) => pattern.test(`${brand} ${name}`))?.[1];

/** 지금 보는 옷을 세 번, 손님이 본 옷과 가진 옷을 한 번씩 세어 가장 많은 장소를 고른다. 같은 쪽 옷을 자주 본 손님에게는 그 장소가 나온다. */
export function pickScene(now: (Product | null | undefined)[], seen: (Product | null | undefined)[]): Scene {
  const counts = new Map<Scene, number>();
  for (const [products, weight] of [[now, 3], [seen, 1]] as const) for (const product of products) {
    const scene = product && sceneOf(product);
    if (scene) counts.set(scene, (counts.get(scene) ?? 0) + weight);
  }
  return [...counts].toSorted((a, b) => b[1] - a[1])[0]?.[0] ?? outside;
}
