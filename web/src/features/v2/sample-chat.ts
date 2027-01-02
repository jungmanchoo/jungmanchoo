import { photo } from "./sample-home";

/* 임시: 이 파일의 대화, 답, 옷, 치수, 후기는 모두 피그마의 예시다.
   껄룩이 서버를 이을 때 chats, answerTo, moreQuestions를 바꾸고, 옷은 서버의 상품으로 바꾼다(docs/specs/web-v2.md의 "채팅"). */

type Kind = "outer" | "top" | "pants" | "shoes" | "belt";
type Cloth = "padding" | "cotton" | "leather" | "wool" | "cashmere";
type Backdrop = keyof typeof backdrops;
type Detail = {
  /** 3D 아바타, 모델 착용, 상품만의 차례. 없으면 상품 사진을 쓴다. 3D 아바타 자리는 아직 사람 사진이다. */
  views?: { avatar: string; model?: string; only?: string };
  backdrop?: Backdrop;
  colors?: [string, string][];
};
export type ChatProduct = Detail & { id: string; brand: string; name: string; salePrice: number; kind: Kind; cloth: Cloth; photo: string; reason: string };

const wall = (light: string, color: string, dark: string) => `radial-gradient(56% 74% at 50% 40%, ${light}, transparent), linear-gradient(90deg, ${dark} -14%, transparent 30% 72%, ${dark} 118%), ${color}`;
export const backdrops = {
  orange: wall("#e0652c", "#c94a18", "#86290a"),
  wine: wall("#b8445a", "#8a2438", "#4f0f1e"),
  sky: wall("#c0e3f7", "#8cc4e6", "#5f9bc3"),
  green: wall("#8c9958", "#59652f", "#2b3213"),
  camel: wall("#e6bf8a", "#c79558", "#946327"),
};

const products = new Map<string, ChatProduct>();
const add = (id: string, brand: string, name: string, salePrice: number, kind: Kind, cloth: Cloth, reason: string, detail: Detail = {}) => { products.set(id, { id, brand, name, salePrice, kind, cloth, reason, photo: photo(id), ...detail }); return id; };
export const hasProduct = (id: string) => products.has(id);
/** 예시 옷의 상품 상세. 실제 상품의 번호와 겹치지 않게 주소를 나눈다. */
export const samplePage = (id: string) => `/v2/products/sample/${id}`;
export const productOf = (id: string) => products.get(id)!;

const slow = "느린 옷장", four = "오후 네 시", south = "남쪽 창문", edge = "모서리 스튜디오", hill = "산 아래 상점", walk = "걷는 사람";
const creamKnit = add("cream-knit", edge, "캐시미어 니트", 159000, "top", "cashmere", "부드러운 인상을 줘요", { views: { avatar: "hero-left", only: "only-cream-knit" }, backdrop: "wine", colors: [["크림", "#f1ece2"], ["와인", "#7c1f33"], ["먹색", "#3b3a3c"]] });
const cable = add("cable", slow, "케이블 니트", 89000, "top", "wool", "하나만 입어도 포근해요", { views: { avatar: "hero-right", model: "model-cable", only: "only-cable" }, backdrop: "orange", colors: [["주황", "#d9730d"], ["크림", "#ece4d3"], ["먹색", "#3b3a3c"]] });
const blazer = add("blazer", edge, "울 재킷", 189000, "outer", "wool", "니트 위에 걸치면 단정해요", { views: { avatar: "wear-blazer" }, backdrop: "green" });
const halfCoat = add("half-coat", edge, "하프 코트", 239000, "outer", "wool", "키가 커 보이는 길이예요", { views: { avatar: "look1" }, backdrop: "camel" });
const wideSlacks = add("wide-slacks", four, "와이드 슬랙스", 84000, "pants", "wool", "편하면서 깔끔해 보여요", { views: { avatar: "wear-slacks" }, backdrop: "sky" });
const chelsea = add("chelsea", walk, "첼시 부츠", 189000, "shoes", "leather", "전체를 깔끔하게 잡아줘요");
const sweatshirt = add("sweatshirt", slow, "맨투맨", 49000, "top", "cotton", "여러 하의와 잘 어울려요");
const vneck = add("vneck", south, "브이넥 니트", 69000, "top", "wool", "목선이 길어 보여요");
const round = add("round", slow, "라운드 니트", 59000, "top", "wool", "어떤 바지에도 무난해요");
const oxford = add("oxford", south, "옥스퍼드 셔츠", 59000, "top", "cotton", "안에 받쳐 입기 좋아요");
const woolCoat = add("wool-coat", four, "울 코트", 219000, "outer", "wool", "어떤 옷 위에도 잘 어울려요");
const longCoat = add("long-coat", four, "울 롱코트", 289000, "outer", "wool", "세로로 떨어져 날씬해 보여요");
const peacoat = add("peacoat", south, "피코트", 199000, "outer", "wool", "짧아서 가볍게 입기 좋아요");
const fleece = add("fleece", hill, "플리스 재킷", 89000, "outer", "padding", "가볍고 포근해요");
const shortPadding = add("short-padding", hill, "숏 패딩", 179000, "outer", "padding", "허리선이 보여 가벼워 보여요");
const longPadding = add("long-padding", hill, "롱패딩", 249000, "outer", "padding", "무릎까지 덮어 따뜻해요");
const slacks = add("slacks", edge, "울 슬랙스", 98000, "pants", "wool", "니트와 색을 맞추기 쉬워요");
const denim = add("denim", south, "기모 데님", 69000, "pants", "cotton", "한겨울까지 입을 수 있어요");
const rawDenim = add("raw-denim", south, "생지 데님", 79000, "pants", "cotton", "가볍게 입기 좋아요");
const corduroy = add("corduroy", slow, "코듀로이 팬츠", 72000, "pants", "cotton", "겨울에 입기 좋은 두께예요");
const chino = add("chino", south, "치노 팬츠", 59000, "pants", "cotton", "색을 맞추기 쉬워요");
const loafer = add("loafer", walk, "레더 로퍼", 169000, "shoes", "leather", "격식과 편안함을 모두 챙겨요");
const canvas = add("canvas", walk, "캔버스 스니커즈", 69000, "shoes", "cotton", "편하게 매일 신기 좋아요");
const belt = add("belt", walk, "레더 벨트", 49000, "belt", "leather", "허리선을 잡아줘요");
// 홈의 예시에만 나오는 옷
add("cardigan", slow, "니트 가디건", 79000, "top", "wool", "걸치기 쉬워요");
add("turtle", slow, "터틀넥 니트", 72000, "top", "wool", "목까지 따뜻해요");
add("rib", four, "골지 니트", 58000, "top", "wool", "몸을 따라 자연스럽게 떨어져요");
add("cashmere", edge, "캐시미어 니트", 159000, "top", "cashmere", "부드러운 인상을 줘요");
add("mohair", four, "모헤어 니트", 98000, "top", "wool", "포근해 보여요");
add("duffle", four, "더플 코트", 229000, "outer", "wool", "편하게 입기 좋은 코트예요");
add("balmacaan", south, "발마칸 코트", 259000, "outer", "wool", "품이 넉넉해 겹쳐 입기 좋아요");

/** 손님의 말 한 번. about은 그 말을 하며 보던 예시 옷이다. product는 상품 상세에서 물은 실제 상품이고, answer는 그 상품으로 계산한 답이다. */
export type Turn = { text: string; about?: string; product?: { id: string; name: string }; answer?: string };
export type Pick = { id: string; reason: string };
export type Answer = { text: string; picks?: Pick[] };
type Question = { text: string; photo: string };
type Chat = { id: string; title: string; text: string; note: string };

/** 옷마다 까닭이 따로 없으면 옷에 적힌 까닭을 쓴다. */
const pick = (...ids: (string | [id: string, reason: string])[]): Pick[] => ids.map((entry) => (typeof entry === "string" ? { id: entry, reason: productOf(entry).reason } : { id: entry[0], reason: entry[1] }));

/** 지난 대화. 오늘, 지난 7일, 지난 30일로 나눈다. */
export const chats: { when: string; items: Chat[] }[] = [
  { when: "오늘", items: [
    { id: "date", title: "소개팅 첫인상 코디", text: "소개팅 첫인상 좋게", note: "캐시미어 니트, 울 재킷 외 3벌" },
    { id: "work-coat", title: "출근용 울 코트", text: "출근할 때 입을 울 코트", note: "하프 코트, 울 코트 외 2벌" },
  ] },
  { when: "지난 7일", items: [
    { id: "jeju", title: "제주도 여행 옷", text: "제주도 여행 옷 추천", note: "코듀로이 팬츠, 옥스퍼드 셔츠 외 3벌" },
    { id: "knit-pants", title: "찜한 니트에 맞는 바지", text: "찜한 니트에 어울리는 바지", note: "코듀로이 팬츠, 와이드 슬랙스 외 3벌" },
    { id: "party", title: "연말 모임 코디", text: "연말 모임에 입을 옷", note: "코듀로이 팬츠, 옥스퍼드 셔츠 외 3벌" },
  ] },
  { when: "지난 30일", items: [
    { id: "interview", title: "단정한 면접 코디", text: "면접 때 단정해 보이고 싶어", note: "울 재킷, 옥스퍼드 셔츠 외 3벌" },
    { id: "padding", title: "키 커 보이는 패딩", text: "키 커 보이는 패딩 찾아줘", note: "숏 패딩, 롱패딩 외 1벌" },
  ] },
];
const allChats = chats.flatMap(({ items }) => items);
export const chatOf = (id: string) => allChats.find((chat) => chat.id === id);
/** 새 대화에는 번호가 없어서 첫 질문으로 구분한다. */
export const newChatKey = (text: string) => `new ${text}`;
export const titleOf = (text: string) => allChats.find((chat) => chat.text === text)?.title ?? text;

const pantsPicks = pick(wideSlacks, [slacks, "니트에도 재킷에도 어울려요"], rawDenim, corduroy, chino);
const other: Answer = { text: "말씀하신 내용에 맞춰 골라봤어요. 마음에 드는 옷을 누르면 자세히 볼 수 있어요.", picks: pick(halfCoat, cable, corduroy, oxford) };
const cheaper: Answer = { text: "가격대를 낮춰서 다시 골랐어요.", picks: pick(sweatshirt, round, oxford, corduroy) };
const answers: Record<string, Answer> = {
  "소개팅 첫인상 좋게": { text: "부담스럽지 않으면서 단정해 보이는 옷으로 골랐어요.", picks: pick(creamKnit, blazer, wideSlacks, halfCoat, chelsea) },
  "커플룩인데 티 안 나게": { text: "똑같은 옷 대신 색과 소재만 맞춘 조합이에요.", picks: pick([vneck, "상대는 네이비 코트로 맞춰요"], [denim, "함께 입어도 자연스러워요"], cable, woolCoat) },
  "면접 때 단정해 보이고 싶어": { text: "차분한 색과 깔끔한 선 위주로 골랐어요.", picks: pick([blazer, "어떤 면접에도 무난해요"], [oxford, "얼굴이 밝아 보여요"], [slacks, "앉아도 주름이 덜 가요"], loafer, [halfCoat, "재킷 위에 입기 좋아요"]) },
  "출근할 때 입을 울 코트": { text: "출근길에 입기 좋은 울 코트로 골랐어요.", picks: pick(halfCoat, woolCoat, longCoat, peacoat) },
  "제주도 여행 옷 추천": { text: "바람이 불어도 편하게 입을 옷으로 골랐어요.", picks: pick(corduroy, oxford, cable, fleece, canvas) },
  "찜한 니트에 어울리는 바지": { text: "찜한 니트와 색을 맞추기 쉬운 바지예요.", picks: pick(corduroy, wideSlacks, slacks, denim, chino) },
  "연말 모임에 입을 옷": { text: "꾸민 티는 덜 나고 단정한 옷으로 골랐어요.", picks: pick(corduroy, oxford, cable, blazer, chelsea) },
  "키 커 보이는 패딩 찾아줘": { text: "허리선이 높아 보이는 패딩이에요.", picks: pick(shortPadding, longPadding, fleece) },
  "바지 위주로 추천해줘": { text: "어디에나 맞추기 쉬운 바지로 골랐어요.", picks: pantsPicks },
  "어울리는 바지 추천해줘": { text: "어디에나 맞추기 쉬운 바지로 골랐어요.", picks: pantsPicks },
  "더 저렴하게 보여줘": cheaper,
  "비슷한데 더 저렴한 옷 있어?": cheaper,
  "한 벌로 맞춰줘": { text: "겉옷부터 신발까지 한 벌로 맞췄어요.", picks: pick(halfCoat, creamKnit, slacks, loafer) },
  "저녁 식사 자리예요": other, "색만 맞추고 싶어": other, "소품으로만 맞춰줘": other, "정장까지는 아니어도 돼요": other, "신발도 추천해줘": other, "다른 스타일도 추천해줘": other,
};

const materials: Record<Cloth, { name: string; wash: string; say: string }> = {
  padding: { name: "폴리에스터 100%", wash: "30도 이하 물에 세탁기로", say: "30도 이하 물에 세탁기로 빨아주세요." },
  cotton: { name: "면 100%", wash: "30도 이하 물에 세탁기로", say: "30도 이하 물에 세탁기로 빨아주세요." },
  leather: { name: "소가죽", wash: "마른 천으로 닦기", say: "마른 천으로 닦아주세요." },
  wool: { name: "울 80%, 나일론 20%", wash: "찬물 손세탁, 드라이클리닝", say: "찬물에 손으로 빨거나 드라이클리닝해주세요." },
  cashmere: { name: "캐시미어 100%", wash: "찬물 손세탁, 드라이클리닝", say: "찬물에 손으로 빨거나 드라이클리닝해주세요." },
};

export const needsBody = "키와 몸무게를 입력하면 사이즈를 추천해드려요";
export const productQuestions = ["내 체형에 잘 맞을까?", "세탁은 어떻게 해?", "어울리는 바지 추천해줘", "비슷한데 더 저렴한 옷 있어?"];
/** 실제 상품은 세탁 방법을 몰라서 권하지 않는다. */
export const realProductQuestions = productQuestions.filter((text) => text !== "세탁은 어떻게 해?");

/** 정해 둔 질문에만 답한다. 알아들은 척하지 않는다. knowsBody는 몸을 아는 손님인지이고, 모르면 사이즈를 추천하지 않는다. */
export function answerTo({ text, about, answer }: Turn, knowsBody = false): Answer {
  if (answer) return { text: answer };
  if (about) {
    const { kind, cloth } = productOf(about);
    if (text === "내 체형에 잘 맞을까?" && !knowsBody) return { text: needsBody };
    if (text === "내 체형에 잘 맞을까?") return { text: kind === "outer" || kind === "top" ? "M을 추천해요. 어깨에 여유가 있어요." : `${sizesOf(kind)[1] ?? "FREE"} 사이즈를 추천해요.` };
    if (text === "세탁은 어떻게 해?") return { text: `${materials[cloth].name}예요. ${materials[cloth].say}` };
  }
  return answers[text] ?? { text: "아직 예시 화면이라 정해 둔 질문에만 답할 수 있어요." };
}

const next: Question[] = [{ text: "더 저렴하게 보여줘", photo: photo(sweatshirt) }, { text: "다른 스타일도 추천해줘", photo: photo("rib") }, { text: "한 벌로 맞춰줘", photo: photo(halfCoat) }];
const nextAfter: Record<string, Question[]> = {
  "소개팅 첫인상 좋게": [{ text: "저녁 식사 자리예요", photo: photo(chelsea) }, next[0], { text: "바지 위주로 추천해줘", photo: photo(slacks) }, next[2]],
  "커플룩인데 티 안 나게": [{ text: "색만 맞추고 싶어", photo: photo("rib") }, { text: "소품으로만 맞춰줘", photo: photo(belt) }, next[0]],
  "면접 때 단정해 보이고 싶어": [{ text: "정장까지는 아니어도 돼요", photo: photo("cardigan") }, next[0], { text: "신발도 추천해줘", photo: photo(loafer) }, next[2]],
};
/** "이어서 물어보기". 이미 물은 것은 뺀다. */
export const moreQuestions = (turns: Turn[]) => (nextAfter[turns.find(({ about }) => !about)?.text ?? ""] ?? next).filter(({ text }) => !turns.some((turn) => turn.text === text));

/** 입어본 옷. 함께 입은 옷이 모두 이 대화에 나왔을 때만 보인다. */
export const triedOn = [
  { ids: [creamKnit, wideSlacks], note: "어깨 여유 있어요", photo: photo("hero-left"), backdrop: backdrops.orange, style: { height: "104%", top: "9%" } },
  { ids: [halfCoat, chelsea], note: "저녁 자리에도 단정해요", photo: photo("look1"), backdrop: backdrops.wine, style: { height: "92%", top: "5%" } },
];

/* 상품 상세 창 */
export const sizesOf = (kind: Kind) => (kind === "shoes" ? ["250", "260", "270", "280"] : kind === "belt" ? ["FREE"] : ["S", "M", "L", "XL"]);
export const fitNotes: Record<Kind, string> = { outer: "M 추천, 어깨 여유 있음", top: "M 추천, 어깨 여유 있음", pants: "M 추천, 허리 여유 있음", shoes: "260 추천, 발볼 여유 있음", belt: "한 가지 사이즈예요" };
export const colorsOf = ({ colors }: ChatProduct) => colors ?? [["기본", "#8b7f72"], ["크림", "#ece4d3"], ["먹색", "#3b3a3c"]];

const sizeTables: Record<Kind, [string, ...number[]][]> = {
  outer: [["어깨 단면", 46, 48, 50, 52], ["가슴 단면", 55, 58, 61, 64], ["총장", 98, 100, 102, 104]],
  top: [["어깨 단면", 54, 56, 58, 60], ["가슴 단면", 55, 58, 61, 64], ["총장", 54, 56, 58, 60]],
  pants: [["허리 단면", 35, 37, 39, 41], ["엉덩이 단면", 50, 52, 54, 56], ["총장", 101, 102, 103, 104]],
  shoes: [["굽 높이", 3, 3, 3, 3], ["발볼", 9.8, 10, 10.2, 10.4]],
  belt: [["길이", 105], ["폭", 3]],
};
export const sizeTableOf = (kind: Kind) => sizeTables[kind];

/** 고를 것이 여럿인 줄은 그중 맞는 것에 표시한다. */
export function materialOf({ cloth, kind }: ChatProduct): [string, string | { options: string[]; at: number }][] {
  const isKnit = kind === "top" && (cloth === "wool" || cloth === "cashmere");
  return [["소재", materials[cloth].name], ["두께", { options: ["얇음", "보통", "두꺼움"], at: cloth === "padding" ? 2 : 1 }], ["비침", { options: ["없음", "약간", "있음"], at: 0 }], ["밑단", isKnit ? "골지 마감" : "박음질 마감"], ["세탁", materials[cloth].wash]];
}

export const reviewsOf = (kind: Kind) => kind === "outer" || kind === "top"
  ? [{ who: "165cm · 54kg · M", text: "어깨가 여유 있게 떨어져서 셔츠 위에 입기 편해요." }, { who: "172cm · 63kg · M", text: "색이 사진과 비슷하고 생각보다 가벼워요." }]
  : [{ who: `165cm · 54kg · ${sizesOf(kind)[1] ?? "FREE"}`, text: "사진으로 본 색과 비슷해요." }, { who: `172cm · 63kg · ${sizesOf(kind)[1] ?? "FREE"}`, text: "추천받은 사이즈가 잘 맞아요." }];

const byKind: Record<Kind, string[]> = { outer: [blazer, halfCoat, woolCoat, peacoat], top: [creamKnit, cable, oxford, sweatshirt], pants: [wideSlacks, slacks, denim, corduroy], shoes: [chelsea, loafer, canvas], belt: [belt] };
export const similarTo = ({ id, kind }: ChatProduct) => byKind[kind].filter((other) => other !== id).slice(0, 3);
export const goesWith = ({ kind }: ChatProduct) => (Object.keys(byKind) as Kind[]).filter((other) => other !== kind).slice(0, 3).map((other) => byKind[other][0]);
