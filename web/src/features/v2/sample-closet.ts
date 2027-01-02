import { photo } from "./sample-home";

/* 임시: 이 파일의 옷, 사람 사진, 가격, 추천 사이즈, 껄룩이의 말은 모두 디자인의 예시다.
   손님의 옷과 3D 아바타, 껄룩이 서버를 이을 때 지운다(docs/specs/web-v2.md의 "내 옷장"). */

const closetPhoto = (name: string) => photo(`closet/${name}`);

export type ClosetKind = "상의" | "하의" | "아우터" | "신발";
export const closetKinds: ClosetKind[] = ["상의", "하의", "아우터", "신발"];
export const closetTabs = { wish: "찜한 옷", bought: "구매한 옷", seen: "최근 본 옷", book: "룩북" } as const;
export type ClosetTab = keyof typeof closetTabs;

/** 방의 색. 입은 옷의 색을 따라간다. lit은 빛 받은 곳, deep은 그늘, buy와 on은 담기 단추와 그 위의 글자다. */
const themes = {
  yellow: { wall: "#efb526", lit: "#ffd964", deep: "#cf9010", buy: "#f5bf2e", on: "#17130f" },
  blue: { wall: "#1b5f92", lit: "#4a93c8", deep: "#0b3454", buy: "#1a5f92", on: "#fff" },
  pink: { wall: "#eba3ae", lit: "#fbd3d8", deep: "#cf7a8a", buy: "#f3b0ba", on: "#17130f" },
  green: { wall: "#59652f", lit: "#8c9958", deep: "#2b3213", buy: "#505b28", on: "#fff" },
  sky: { wall: "#8cc4e6", lit: "#c0e3f7", deep: "#5f9bc3", buy: "#97cdee", on: "#17130f" },
  orange: { wall: "#c94a18", lit: "#ea7238", deep: "#86290a", buy: "#c2430f", on: "#fff" },
  lilac: { wall: "#ad98d8", lit: "#d3c6ef", deep: "#806cb2", buy: "#b9a5e6", on: "#17130f" },
};
type Theme = keyof typeof themes;
export const themeStyle = (theme: Theme) => Object.fromEntries(Object.entries(themes[theme]).map(([name, color]) => [`--${name}`, color]));

export type Piece = { name: string; color: string; size: string; price: number; photo: string };
/** 고를 수 있는 색. look이 있으면 누를 때 그 색을 입은 사진으로 바뀐다. */
type Color = { name: string; photo?: string; code?: string; look?: string };
export type ClosetLook = {
  id: string; theme: Theme; kind: ClosetKind; brand: string; alt: string;
  /** 사람 사진. shift는 소품 때문에 가운데가 아닌 사람을 옮기는 비율(%)이다. */
  photo: string; shift?: number;
  /** 목록에 나오는 사진 */
  cover: string;
  /** 입은 옷. 첫째 옷의 색과 사이즈를 고른다. */
  pieces: [Piece, Piece, Piece]; colors: Color[];
  say: string; review: string; cloth: string; wash: string; advice: string; question: string;
};

const piece = (name: string, color: string, size: string, price: number, file: string): Piece => ({ name, color, size, price, photo: closetPhoto(file) });
const slow = "느린 옷장", south = "남쪽 창문", four = "오후 네 시";

type Plain = Omit<ClosetLook, "photo" | "cover" | "pieces" | "colors" | "id"> & { theme: Theme; pieces: [string, string, string, number][] };
const look = ({ pieces, ...rest }: Plain): ClosetLook => {
  const { theme } = rest;
  const [first, second, third] = pieces.map(([name, color, size, price], index) => piece(name, color, size, price, `piece-${theme}-${index}`));
  return {
    ...rest, id: theme, photo: closetPhoto(`look-${theme}`), cover: closetPhoto(`top-${theme}`), pieces: [first, second, third],
    colors: [{ name: first.color, photo: closetPhoto(`color-${theme}`) }, { name: "크림", code: "#f3eee4" }, { name: "먹색", code: "#2f2b28" }],
  };
};

const stripes = [["sky", "하늘"], ["yellow", "노랑"], ["pink", "분홍"]] as const;
const stripe = ([theme, color]: (typeof stripes)[number]): ClosetLook => ({
  id: `stripe-${theme}`, theme, kind: "상의", brand: south, alt: "줄무늬 티셔츠와 와이드 데님을 입은 모습",
  photo: closetPhoto(`look-stripe-${theme}`), cover: closetPhoto(`top-stripe-${theme}`),
  pieces: [piece("줄무늬 티셔츠", color, "L", 39000, `piece-stripe-${theme}`), piece("와이드 데님", "진청", "M", 59000, "piece-sky-1"), piece("운동화", "흰색", "270", 89000, "piece-sky-2")],
  colors: stripes.map(([other, name]) => ({ name, photo: closetPhoto(`color-stripe-${other}`), look: `stripe-${other}` })),
  say: "L이 맞아요. 빨면 조금 줄어요", review: "도톰하고 안 비쳐요. 크게 나왔다는 말이 많아요", cloth: "면 100%, 도톰함", wash: "찬물에 빨아주세요",
  advice: "괜찮아요. 티셔츠를 니트로 바꾸면 조금 더 단정해 보여요.", question: "이 바지랑 괜찮아?",
});

/** 목록에 나오는 순서. 줄무늬 티셔츠는 한 가지 색만 목록에 나온다. */
const looks: ClosetLook[] = [
  look({ theme: "yellow", kind: "아우터", brand: slow, alt: "노란 재킷과 긴 치마를 입은 모습", shift: -13, pieces: [["허리끈 재킷", "노랑", "M", 129000], ["롱스커트", "연노랑", "M", 62000], ["하이탑 운동화", "검정", "240", 79000]], say: "M이 맞아요. 허리끈으로 조일 수 있어요", review: "얇고 가벼워요. 소매가 길다는 말이 있어요", cloth: "면 혼방, 얇음", wash: "찬물에 빨아주세요", advice: "괜찮아요. 운동화를 단화로 바꾸면 조금 더 단정해 보여요.", question: "이 치마랑 괜찮아?" }),
  look({ theme: "blue", kind: "아우터", brand: south, alt: "파란 재킷과 청바지를 입은 모습", pieces: [["블루 재킷", "파랑", "L", 148000], ["워싱 데님", "청색", "M", 69000], ["버클 구두", "남색", "270", 119000]], say: "L이 맞아요. 어깨가 딱 맞아요", review: "각이 잘 잡혀요. 어깨가 좁다는 말이 있어요", cloth: "면 혼방, 보통", wash: "드라이클리닝해주세요", advice: "괜찮아요. 안에 흰 셔츠를 입으면 조금 더 단정해 보여요.", question: "이 바지랑 괜찮아?" }),
  look({ theme: "pink", kind: "상의", brand: four, alt: "분홍 블라우스와 와이드 팬츠를 입은 모습", pieces: [["하이넥 블라우스", "분홍", "M", 78000], ["와이드 팬츠", "분홍", "M", 84000], ["보라 구두", "보라", "240", 96000]], say: "M이 맞아요. 품이 넉넉해요", review: "부드럽고 시원해요. 조금 비친다는 말이 있어요", cloth: "면과 마, 얇음", wash: "찬물에 손빨래해주세요", advice: "괜찮아요. 지금 그대로도 단정해 보여요.", question: "이 바지랑 괜찮아?" }),
  look({ theme: "green", kind: "상의", brand: slow, alt: "올리브색 니트와 갈색 바지를 입은 모습", pieces: [["라운드 니트", "올리브", "L", 59000], ["조거 팬츠", "갈색", "L", 54000], ["올리브 운동화", "올리브", "280", 72000]], say: "L이 맞아요. 가슴이 편해요", review: "도톰하고 안 따가워요", cloth: "면 100%, 도톰함", wash: "찬물에 빨아주세요", advice: "괜찮아요. 바지를 진한 색으로 바꾸면 조금 더 단정해 보여요.", question: "이 바지랑 괜찮아?" }),
  stripe(stripes[0]),
  look({ theme: "orange", kind: "아우터", brand: slow, alt: "벽돌색 바람막이와 면바지를 입은 모습", pieces: [["모자 바람막이", "주황", "L", 98000], ["면 조거 팬츠", "카키", "L", 52000], ["니트 운동화", "회색", "275", 84000]], say: "L이 맞아요. 안에 겹쳐 입기 좋아요", review: "가볍고 바람을 잘 막아요. 소매가 길다는 말이 있어요", cloth: "나일론, 얇음", wash: "찬물에 빨아주세요", advice: "괜찮아요. 바지를 청바지로 바꾸면 조금 더 단정해 보여요.", question: "이 바지랑 괜찮아?" }),
  look({ theme: "lilac", kind: "아우터", brand: four, alt: "연보라 재킷과 크림색 바지를 입은 모습", pieces: [["연보라 재킷", "보라", "M", 136000], ["크림 조거 팬츠", "크림", "M", 58000], ["워커", "카키", "245", 109000]], say: "M이 맞아요. 허리가 잡혀 있어요", review: "가볍고 구김이 적어요. 품이 넉넉하다는 말이 많아요", cloth: "폴리 혼방, 보통", wash: "드라이클리닝해주세요", advice: "괜찮아요. 워커를 단화로 바꾸면 조금 더 단정해 보여요.", question: "이 바지랑 괜찮아?" }),
];
const allLooks = [...looks, ...stripes.slice(1).map(stripe)];
export const firstLook = looks[0];
export const lookOf = (id: string) => allLooks.find((entry) => entry.id === id) ?? firstLook;

/** 목록의 옷 한 벌. look이 있으면 누를 때 그 모습으로 갈아입는다. */
export type ClosetItem = { id: string; name: string; photo: string; kind: ClosetKind; from: ClosetTab; look?: string; isWorn?: boolean; isPicked?: boolean };
const more: ClosetItem[] = ([["knit", "크림 니트", "bought", "상의"], ["coat", "더블 롱코트", "seen", "아우터"], ["jacket", "레몬 재킷", "wish", "아우터"], ["sweat", "회색 후드티", "bought", "상의"], ["shirt", "리넨 셔츠", "wish", "상의"], ["tee", "흰 티셔츠", "bought", "상의"]] as const)
  .map(([id, name, from, kind]) => ({ id, name, from, kind, photo: closetPhoto(`more-${id}`) }));

/** 입은 옷을 앞에 두고 나머지를 디자인의 차례대로 섞는다. */
export function closetItems(worn: ClosetLook): ClosetItem[] {
  const isStripe = worn.id.startsWith("stripe-");
  const at = looks.findIndex(({ id }) => id === (isStripe ? "stripe-sky" : worn.id));
  const others = looks.filter((_, index) => index !== at).map((entry): ClosetItem => ({ id: entry.id, name: entry.pieces[0].name, photo: entry.cover, kind: entry.kind, from: "wish", look: entry.id }));
  const [next] = others.splice((at + 2) % others.length, 1);
  const [top, bottom, shoes] = worn.pieces;
  return [
    { id: worn.id, name: top.name, photo: worn.cover, kind: worn.kind, from: "wish", isWorn: true, isPicked: true }, next,
    { id: "bottom", name: bottom.name, photo: bottom.photo, kind: "하의", from: "wish", isWorn: true }, { id: "shoes", name: shoes.name, photo: shoes.photo, kind: "신발", from: "bought", isWorn: true },
    ...others.flatMap((item, index) => [item, more[index]]), more[5],
  ];
}

/** 번호는 sample-outfits.ts의 코디 번호다. */
export const lookbooks = [{ id: "my-work", name: "겨울 출근룩", count: 4, photo: closetPhoto("book-1") }, { id: "my-walk", name: "주말 산책룩", count: 3, photo: closetPhoto("book-2") }];

/** 껄룩이가 고른 비슷한 옷. 어떤 옷을 입고 있어도 같은 예시가 나온다. */
export const similarItems = ([["가는 줄 맨투맨", 35000], ["노란 줄 티셔츠", 29000], ["색동 줄 니트", 62000], ["주머니 줄 티셔츠", 33000], ["브이넥 줄 티셔츠", 27000], ["잔줄 티셔츠", 38000]] as const)
  .map(([name, price], index) => ({ id: `similar-${index + 1}`, name, price, photo: closetPhoto(`similar-${index + 1}`) }));

export const closetSizes = ["S", "M", "L"];
export const spoken = { ask: "바지만 검은색으로 바꿔줘", answer: "검은 바지로 바꿔볼게요" };
export const firstQuestion = "소개팅에 입어도 돼?";
export const sampleAnswer = (worn: ClosetLook, text: string) => (text === worn.question ? "괜찮아요. 색이 서로 잘 어울려요." : "아직 예시 화면이라 정해 둔 질문에만 답할 수 있어요.");

const hasFinal = (word: string) => (word.charCodeAt(word.length - 1) - 0xac00) % 28 > 0;
export const withAnd = (word: string) => `${word}${hasFinal(word) ? "과" : "와"}`;
const sizeSubject = (size: string) => (size === "S" ? "S가" : `${size}이`);
/** 추천 사이즈와 견준 착용감. 작은 사이즈, 추천 사이즈, 큰 사이즈의 글이 다르다. */
export const feelOf = (worn: ClosetLook, size: string) => {
  const gap = closetSizes.indexOf(size) - closetSizes.indexOf(worn.pieces[0].size);
  if (gap < 0) return { title: `${sizeSubject(size)} 작아요`, notes: [["어깨", "당겨요"], ["가슴", "조여요"], ["길이", "골반 위로 올라와요"]] };
  if (gap > 0) return { title: `${sizeSubject(size)} 커요`, notes: [["어깨", "많이 내려와요"], ["가슴", "많이 남아요"], ["길이", "허벅지를 덮어요"]] };
  return { title: `${sizeSubject(size)} 잘 맞아요`, notes: [["어깨", "4cm 내려와요"], ["가슴", "넉넉해요"], ["길이", "골반을 덮어요"]] };
};
/** 추천과 다른 사이즈를 고르면 추천 사이즈가 나은 이유를 말한다. */
export const sayOf = (worn: ClosetLook, size: string) => {
  const best = worn.pieces[0].size;
  if (size === best) return worn.say;
  return `${size === "S" ? "S는" : `${size}은`} 어깨가 ${closetSizes.indexOf(size) < closetSizes.indexOf(best) ? "당겨요" : "남아요"}. ${sizeSubject(best)} 더 잘 맞아요`;
};
