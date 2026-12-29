import type { Product } from "@/features/catalog/catalog-types";
import type { Taste } from "@/features/today/looks";
import { productRooms } from "./product-scenes";

/** 아바타 뒤에 세울 장소. 이름은 public/fitting/의 ROOMS와 같다. */
export const rooms = { fitting: "피팅룸", office: "사무실", cafe: "저녁 카페", out: "맑은 야외", golf: "골프장", tennis: "테니스장", gym: "헬스장", pool: "수영장", mountain: "산길", climb: "암벽등반", wedding: "결혼식장", interview: "면접장", runway: "런웨이" };
export type Room = keyof typeof rooms;
/** 아바타의 동작. 이름은 public/fitting/webcam_tryon.html의 것이다. */
export const actGroups: [string, Record<string, string>][] = [
  ["일상", { stand: "서기", walk: "걷기", sit: "앉기", stairs: "계단", squat: "스쿼트", jump: "점프", spin: "빙글 돌기" }],
  ["운동", { golf: "골프", tennis: "테니스", hike: "산 오르기", climb: "암벽등반", swim: "수영", run: "뛰기" }],
  ["상황", { talk: "면접", guest: "하객 박수" }],
];
/** 동작을 고르면 함께 바뀌는 장소. 여기 없는 동작은 어디서나 할 수 있다. */
export const placeOf: Partial<Record<string, Room>> = { golf: "golf", tennis: "tennis", hike: "mountain", climb: "climb", swim: "pool", squat: "gym", talk: "interview", guest: "wedding" };
/** 장소와 그곳에서 할 동작. isDefault는 어울리는 곳을 못 찾아서 처음 보여 주기만 하는 것이다. 추천이라고 적지 않는다 */
export type Scene = { room: Room; act: string; isDefault?: true };

/** 장소마다 먼저 보여 줄 동작 */
const sceneAt = Object.fromEntries(([["golf", "golf"], ["tennis", "tennis"], ["pool", "swim"], ["mountain", "hike"], ["climb", "climb"], ["gym", "squat"], ["wedding", "guest"], ["interview", "talk"], ["office", "walk"], ["cafe", "sit"], ["out", "walk"], ["runway", "walk"]] as [Room, string][]).map(([room, act]) => [room, { room, act }])) as Record<Room, Scene>;

/** 상품의 이름과 브랜드로 어디에서 입을 옷인지 짐작한다. 위에서부터 처음 맞는 것을 쓴다. 우리가 정한 규칙이고, 손님에게 물어본 것이 아니다. */
const rules: [RegExp, Scene][] = [
  [/골프|golf/i, sceneAt.golf],
  [/테니스|tennis/i, sceneAt.tennis],
  [/수영|래시가드|swim/i, sceneAt.pool],
  [/등산|트레킹|하이킹|아웃도어|코오롱스포츠|kolon ?sport/i, sceneAt.mountain],
  [/조거|트레이닝|트랙 ?(팬츠|재킷|자켓|탑|수트)|레깅스|스웨트 ?팬츠/i, sceneAt.gym],
  [/원피스|(?<!어)드레스(?! ?셔츠)|트위드/i, sceneAt.wedding],
  // 티셔츠, 스웨트셔츠, 데님 재킷, 바람막이 재킷은 출근복이 아니다
  [/슬랙스|정장|(?<!스웨트 ?|점프 ?)수트|치노|블라우스|블레이저|(?<!티 ?|스웨트 ?|피케 ?)셔츠(?! ?재킷)|(?<!데님 ?|청 ?|바람막이 ?|나일론 ?|셔츠 ?)(재킷|자켓)/i, sceneAt.office],
];
const outside: Scene = { room: "out", act: "walk", isDefault: true };
type Named = Pick<Product, "brand" | "name"> & { id?: string };
/** 사진과 이름으로 분류해 둔 상품(product-scenes.ts)이면 그것을 쓰고, 아니면 이름으로 짐작한다. */
export const sceneOf = ({ id = "", brand, name }: Named): Scene | undefined => (productRooms[id] ? sceneAt[productRooms[id][0]] : undefined) ?? rules.find(([pattern]) => pattern.test(`${brand} ${name}`))?.[1];

/** 상황에 맞는 옷을 고를 때, 옷의 이름으로는 알 수 없는 장소를 비슷한 장소로 본다. */
const nearRoom: Partial<Record<Room, Room>> = { climb: "mountain", interview: "office" };
/** 이 옷이 이 장소에서 입을 옷인지. 이름에서 알 수 없으면 아니라고 본다. */
export const isFor = (product: Product, room: Room) => productRooms[product.id]?.includes(room) ?? sceneOf(product)?.room === (nearRoom[room] ?? room);
/** 옷을 골라 줄 수 있는 장소. 피팅룸처럼 정해진 옷이 없는 곳은 뺀다. */
export const hasDress = (room: Room) => Object.values(productRooms).some((own) => own.includes(room)) || rules.some(([, { room: own }]) => own === (nearRoom[room] ?? room));

/** 옷으로는 알 수 없을 때 추구미(looks.ts의 tastes)로 고르는 장소와 동작. 차분한 출근길, 느긋한 주말, 눈에 띄는 하루 */
export const tasteScenes: Record<Taste, Scene> = { neat: { room: "office", act: "walk" }, easy: { room: "cafe", act: "sit" }, bold: { room: "runway", act: "walk" } };

/** 지금 보는 옷을 세 번, 손님이 본 옷과 가진 옷을 한 번씩 세어 가장 많은 장소를 고른다. 같은 쪽 옷을 자주 본 손님에게는 그 장소가 나온다. */
export function pickScene(now: (Named | null | undefined)[], seen: (Named | null | undefined)[]): Scene {
  const counts = new Map<Scene, number>();
  for (const [products, weight] of [[now, 3], [seen, 1]] as const) for (const product of products) {
    const scene = product && sceneOf(product);
    if (scene) counts.set(scene, (counts.get(scene) ?? 0) + weight);
  }
  return [...counts].toSorted((a, b) => b[1] - a[1])[0]?.[0] ?? outside;
}
