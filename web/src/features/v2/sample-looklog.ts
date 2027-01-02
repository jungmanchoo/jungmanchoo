import { productOf, samplePage } from "./sample-chat";
import { lookOf } from "./sample-closet";
import { photo } from "./sample-home";

/* 임시: 이 파일의 사람, 사진, 글, 좋아요 수, 옷은 모두 디자인의 예시다. 룩로그를 서버에 이을 때 지운다(docs/specs/web-v2.md의 "룩로그"). */

const looklogPhoto = (name: string) => photo(`looklog/${name}`);

export const days = ["출근", "데이트", "하객", "여행", "주말"] as const;
export type Day = (typeof days)[number];
/** 스타일 테스트에서 끌린 룩의 예시 */
const myStyles = ["로맨틱룩", "프레피룩", "놈코어룩"];

/** 입은 옷. at은 사진에서 옷이 있는 자리(왼쪽과 위에서 %)이고, href가 없으면 상품 상세가 아직 없다. */
export type WornItem = { id: string; brand: string; name: string; price: number; photo: string; at: [x: number, y: number]; href?: string };
export type Post = {
  id: string; who: string; photo: string; text: string; tags: string[]; likes: number; items: WornItem[];
  /** 며칠 전에 올렸는지 */
  daysAgo: number;
  isMyBody?: boolean; isMine?: boolean;
};

const item = (id: string, x: number, y: number): WornItem => { const { brand, name, salePrice, photo } = productOf(id); return { id, brand, name, price: salePrice, photo, at: [x, y], href: samplePage(id) }; };
const creamSlacks: WornItem = { id: "cream-slacks", brand: "모서리 스튜디오", name: "크림 슬랙스", price: 98000, photo: looklogPhoto("cream-slacks"), at: [49, 74] };

const post = (id: string, who: string, daysAgo: number, likes: number, tags: string[], text: string, items: WornItem[], isMyBody = false): Post => ({ id, who, photo: looklogPhoto(id), text, tags, likes, items, daysAgo, isMyBody });
export const posts: Post[] = [
  post("a", "코트입는날", 2, 128, ["데이트", "로맨틱룩"], "부드러운 니트에 밝은 코트를 걸쳤어요. 저녁 약속이 있는 날 입기 좋아요.", [item("long-coat", 44, 50), item("rib", 47, 29), creamSlacks, item("loafer", 69, 88)], true),
  post("b", "셔츠한장", 1, 96, ["출근", "프레피룩"], "셔츠 하나로 단정하게 입었어요.", [item("oxford", 32, 50), item("chino", 22, 84)]),
  post("c", "흰껄룩 2075", 4, 84, ["주말", "놈코어룩"], "매일 입기 편한 조합이에요.", [item("duffle", 28, 46), item("round", 42, 42), item("denim", 40, 76)], true),
  post("d", "출근룩기록", 3, 73, ["출근", "하객", "테일러드룩"], "출근할 때 자주 입어요.", [item("blazer", 75, 45), item("cashmere", 56, 38), item("slacks", 48, 72), item("chelsea", 87, 96)]),
  post("e", "봄날산책", 5, 61, ["데이트", "로맨틱룩"], "목선이 드러나는 옷을 골랐어요.", [item("vneck", 55, 62), item("slacks", 45, 93)]),
  post("f", "고등어껄룩 31", 6, 52, ["출근", "프레피룩"], "셔츠 위에 가볍게 걸치기 좋아요.", [item("cable", 58, 68), item("oxford", 78, 78), item("corduroy", 66, 97)], true),
  post("g", "주말엔산책", 2, 40, ["여행", "주말", "애슬레저룩"], "주말 산책할 때 입었어요.", [item("balmacaan", 50, 62), item("round", 58, 36), item("canvas", 50, 94)]),
  post("h", "니트조아", 7, 33, ["주말", "놈코어룩"], "니트와 청바지면 충분해요.", [item("cable", 62, 70)]),
];

/** 내가 올릴 룩. 옷장에서 찍은 사진을 받게 되면 그 사진과 입은 옷으로 바꾼다. */
const blue = lookOf("blue");
const spots: [number, number][] = [[57, 36], [55, 62], [52, 90]];
export const myLook = {
  photo: looklogPhoto("me"), tags: ["출근", "테일러드룩"],
  drafts: ["블루 재킷, 워싱 데님을 함께 입었어요. 차분한 색으로 맞춰서 출근할 때도 잘 어울려요.", "따뜻하면서도 부해 보이지 않게 입었어요. 겨울 약속에 추천해요."],
  items: blue.pieces.map(({ name, price, photo }, index): WornItem => ({ id: `blue-${index}`, brand: blue.brand, name, price, photo, at: spots[index] })),
};

/** 닉네임을 비우면 쓰는 이름. 기본 프로필인 치즈 고양이와 짝이다. */
export const autoNickname = "치즈껄룩 4821";
/** 쓸 수 없는 닉네임이면 까닭을, 쓸 수 있으면 undefined를 준다. 비우면 자동 닉네임을 쓴다. 이미 쓰는지는 예시의 이름하고만 견준다. */
export function nicknameProblem(text: string, now: string) {
  const name = text.trim();
  if (!name || name === now) return undefined;
  if (name.length < 2 || name.length > 12) return "2자에서 12자 사이로 적어주세요";
  return name === "껄룩이" || posts.some(({ who }) => who === name) ? "이미 쓰고 있는 닉네임이에요" : undefined;
}

/** 코디 화면에서 왔을 때의 예시. 코디 화면을 만들면 그 코디의 값으로 바꾼다. */
export const outfits: Record<string, { name: string; day: Day; style: string }> = { "winter-work": { name: "미니멀한 겨울 출근룩", day: "출근", style: "테일러드룩" } };

export type Filter = { /** 이 옷을 입은 룩만 */ item?: string; onlyMyBody: boolean; onlyMyStyle: boolean; day?: Day; /** 먼저 놓을 스타일 */ firstStyle?: string; isNewFirst: boolean };
/** 조건에 맞는 룩. 내가 올린 룩은 맨 앞에 온다. */
export function findPosts(all: Post[], { item, onlyMyBody, onlyMyStyle, day, firstStyle, isNewFirst }: Filter) {
  const rank = (post: Post) => (post.isMine ? 2 : 0) + (firstStyle && post.tags.includes(firstStyle) ? 1 : 0);
  return all
    .filter((post) => (!item || post.items.some(({ id }) => id === item)) && (!onlyMyBody || post.isMyBody || post.isMine) && (!onlyMyStyle || post.tags.some((tag) => myStyles.includes(tag))) && (!day || post.tags.includes(day)))
    .sort((a, b) => rank(b) - rank(a) || (isNewFirst ? a.daysAgo - b.daysAgo : b.likes - a.likes));
}
