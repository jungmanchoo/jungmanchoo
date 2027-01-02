import type { GarmentKind } from "@/features/catalog/catalog-types";

/* 임시: 이 파일의 옷, 코디, 추천 문구는 모두 피그마의 예시다. 코디와 추천을 서버에 이을 때 지운다(docs/specs/web-v2.md). */

export type SampleProduct = { id: string; brand: string; name: string; salePrice: number; kind: GarmentKind; photo: string };

export const photo = (name: string) => `/v2/photos/${name}.webp`;
const make = (id: string, brand: string, name: string, salePrice: number, kind: GarmentKind): SampleProduct => ({ id, brand, name, salePrice, kind, photo: photo(id) });

const slow = "느린 옷장", four = "오후 네 시", south = "남쪽 창문", edge = "모서리 스튜디오", hill = "산 아래 상점";

const cable = make("cable", slow, "케이블 니트", 89000, "top");
const cardigan = make("cardigan", slow, "니트 가디건", 79000, "top");
const turtle = make("turtle", slow, "터틀넥 니트", 72000, "top");
const rib = make("rib", four, "골지 니트", 58000, "top");
const cashmere = make("cashmere", edge, "캐시미어 니트", 159000, "top");
const longCoat = make("long-coat", four, "울 롱코트", 289000, "outer");
const woolCoat = make("wool-coat", four, "울 코트", 219000, "outer");
const longPadding = make("long-padding", hill, "롱패딩", 249000, "outer");
const shortPadding = make("short-padding", hill, "숏 패딩", 179000, "outer");
const fleece = make("fleece", hill, "플리스 재킷", 89000, "outer");
const slacks = make("slacks", edge, "울 슬랙스", 98000, "pants");
const denim = make("denim", south, "기모 데님", 69000, "pants");

/** 사람 사진과 그림자. 피그마에 적힌 자리(px)를 그대로 옮겼다. */
type Box = { x: number; y: number; w: number; h: number };
export type Figure = { src: string; shadow: string; at: Box; shadowAt: Box };
const figure = (name: string, at: [number, number, number, number], shadowAt: [number, number, number, number]): Figure => {
  const box = ([x, y, w, h]: [number, number, number, number]) => ({ x, y, w, h });
  return { src: photo(name), shadow: photo(`${name}-shadow`), at: box(at), shadowAt: box(shadowAt) };
};

/** 코디 사진. 배경까지 있는 사진 한 장(photo)이거나, 배경 앞에 사람을 세운다. inCard는 홈의 카드, inPage는 코디 화면과 비슷한 룩북에서 사람의 자리이고, 그림 높이를 100으로 본 값이다. */
type Spot = { top: number; height: number; /** 옆이 잘린 사진이라 그림 너비만큼은 채운다. */ fillsWidth?: boolean };
export type Cover = { photo: string } | { photo?: undefined; figure: Figure; backdrop?: string; /** 배경 사진이 없을 때 쓰는 벽의 색 */ wall?: "camel"; inCard: Spot; inPage: Spot };
type FigureCover = Exclude<Cover, { photo: string }>;
export type Look = { id: string; title: string; note: string; cover: FigureCover; color: string; light?: boolean };

/** 피그마의 홈 카드에서 사람의 자리(px)를 그림 높이의 비율로 바꾼다. */
const look = (id: string, title: string, note: string, person: Figure, backdrop: string, frameHeight: number, inPage: Spot, color: string, light = false): Look => ({
  id, title, note, color, light, cover: { figure: person, backdrop: photo(backdrop), inCard: { top: (person.at.y / frameHeight) * 100, height: (person.at.h / frameHeight) * 100 }, inPage },
});
export const looks = {
  "winter-work": look("winter-work", "미니멀한 겨울 출근룩", "차분한 색으로 맞춘 한 벌", figure("look1", [188.68, 24.97, 205.33, 609.41], [165.92, -8.03, 295, 699]), "look1-bg", 499.52, { top: 5, height: 122 }, "#4f0f1e", true),
  "warm-slim": look("warm-slim", "영하에도 부해 보이지 않게", "따뜻하지만 슬림한 조합", figure("look2", [14.74, 23.36, 230.67, 344.55], [-8.34, -9.62, 321, 435]), "look2-bg", 292, { top: 8, height: 98 }, "#c0e3f7"),
  "knit-3days": look("knit-3days", "찜한 니트로 3일 코디", "니트 하나로 다르게 입기", figure("look3", [6.55, 23.36, 247.05, 303.67], [-16.25, -9.62, 337, 394]), "look3-bg", 292, { top: 12, height: 90, fillsWidth: true }, "#ffd964"),
  "first-work": look("first-work", "새해 첫 출근 준비", "단정하게 시작하는 한 벌", figure("look4", [94.17, 24.97, 394.34, 479.53], [70.89, -8.03, 485, 570]), "look4-bg", 499.52, { top: 15, height: 87 }, "#0b3454", true),
  "low-price": look("low-price", "20만 원으로 한 벌", "상의부터 신발까지 알뜰하게", figure("look5", [29.09, 20.44, 201.97, 481.8], [6.27, -12.56, 292, 572]), "look5-bg", 292, { top: 6, height: 90 }, "#2b3213", true),
};
const testedLooks: Look[] = [looks["winter-work"], looks["warm-slim"], looks["knit-3days"]];
const firstLooks: Look[] = [looks["first-work"], looks["warm-slim"], looks["low-price"]];

const memberRight = figure("member-right", [974.74, 40, 208.7, 560], [970.42, 8, 289, 640]), heroRight = figure("hero-right", [925.38, 55, 307.42, 545], [921.66, 23, 387, 625]);
/** 비슷한 룩북의 사진. 홈의 큰 그림에 나오는 사람을 함께 쓴다. */
const onSky = (person: Figure, inPage: Spot): Cover => ({ figure: person, backdrop: photo("look2-bg"), inCard: inPage, inPage });
export const walkingCoat = onSky(memberRight, { top: 7, height: 89 });
export const warmKnit = onSky(heroRight, { top: 9, height: 92 });

export type Hero = { lines: [string, string]; backdrop: string; left: Figure; right: Figure; /** 휴대폰에서는 오른쪽 사람만 나온다. 아래가 잘리기도 한다. */ phone: { height: number; right: number }; light?: boolean };
export type Shelf = { title: string; note: string; products: SampleProduct[]; /** 앞에 두는 옷. 이 옷에 맞춰 나머지를 골랐다. */ paired?: { label: string; name: string; photo: string } };
export type HomeSample = { hero: Hero; looksTitle: string; looks: Look[]; shelves: Shelf[]; /** 스타일 테스트 안내를 몇 번째 옷 줄 뒤에 둘지. 테스트했으면 null */ testAfter: number | null };

const warmShelf = (coat: SampleProduct): Shelf => ({ title: "이번 주 영하 5도, 따뜻하게 입기 좋은 옷", note: "지금 기온에 맞춰 골랐어요", products: [longPadding, coat, fleece, denim, turtle, shortPadding] });

export const guestHome: HomeSample = {
  hero: {
    lines: ["어떤 옷을 찾으세요?", "편하게 말해주세요"], backdrop: photo("guest-bg"),
    left: figure("guest-left", [39.89, 40, 207.97, 560], [36.11, 8, 288, 640]), right: figure("guest-right", [980.02, 40, 174.17, 560], [976.31, 8, 254, 640]), phone: { height: 380, right: 0 },
  },
  looksTitle: "이런 코디는 어때요?", looks: firstLooks, shelves: [warmShelf(woolCoat)], testAfter: 0,
};

export const memberHome = (name: string): HomeSample => ({
  hero: {
    lines: [`${name}님, 어떤 옷을 찾으세요?`, "편하게 말해주세요"], backdrop: photo("member-bg"),
    left: figure("member-left", [-22.92, 40, 297.63, 560], [-27.05, 8, 378, 640]), right: memberRight, phone: { height: 330, right: -11 },
  },
  looksTitle: "이런 코디는 어때요?", looks: firstLooks, testAfter: 0,
  shelves: [
    { title: "최근 본 하프 코트와 비슷한 옷", note: "길이와 소재가 비슷해요", paired: { label: "최근 본 옷", name: "하프 코트", photo: photo("seen-half-coat") }, products: [woolCoat, make("duffle", four, "더플 코트", 229000, "outer"), make("balmacaan", south, "발마칸 코트", 259000, "outer"), make("peacoat", south, "피코트", 199000, "outer")] },
    warmShelf(longCoat),
  ],
});

export const testedHome = (name: string): HomeSample => ({
  hero: {
    lines: [`${name}님, 찜해둔 니트에`, "어울리는 바지 찾아볼까요?"], backdrop: photo("hero-bg"), light: true,
    left: figure("hero-left", [-48.16, 80, 336.11, 520], [-51.91, 48, 416, 600]), right: heroRight, phone: { height: 172, right: 29 },
  },
  looksTitle: `${name}님을 위한 코디 제안`, looks: testedLooks, testAfter: null,
  shelves: [
    { title: "내 옷장 속 울 슬랙스와 어울리는 니트", note: "함께 입기 좋은 색과 길이로 골랐어요", paired: { label: "내 옷장에 있는 옷", name: "울 슬랙스", photo: photo("owned-slacks") }, products: [cable, make("round", slow, "라운드 니트", 59000, "top"), make("mohair", four, "모헤어 니트", 98000, "top"), make("vneck", south, "브이넥 니트", 69000, "top"), turtle, rib, cardigan] },
    { title: `이번 주 영하 5도, ${name}님 취향에 맞는 겨울옷`, note: "미니멀 취향이라 골랐어요", products: [longCoat, cashmere, slacks, shortPadding, turtle, woolCoat] },
  ],
});
