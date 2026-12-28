import type { ColorFamily } from "@/api/contract";
import type { Product, ProductColor } from "@/features/catalog/catalog-types";
import type { Slot } from "@/features/shell/shop-store";

/*
 * 파는 옷의 이름, 종류, 색을 읽어 추구미를 나누고 한 벌을 맞춘다. 사람이 정한 낱말 규칙이고 언어 모델은 쓰지 않는다.
 * 브랜드가 올린 옷에는 느낌을 적는 칸이 없다. product.detail은 그림 마네킹의 무늬라서, 적혀 있을 때만 보탠다.
 */

export const tastes = {
  neat: { name: "차분한 출근길", text: "선이 곧고 색이 잔잔한 옷" },
  easy: { name: "느긋한 주말", text: "품이 넉넉하고 움직이기 편한 옷" },
  bold: { name: "눈에 띄는 하루", text: "무늬와 소재, 색으로 눈길을 끄는 옷" },
};
export type Taste = keyof typeof tastes;

/** 다른 낱말 속에도 있는 말. 티셔츠, 겨울, 점퍼, 버튼다운 속의 글자는 읽지 않는다. 띄어 쓴 "티 셔츠"는 "멀티 셔츠"와 다르게 읽는다. */
export const word = {
  shirt: String.raw`(?<!티|(?<![가-힣])티 |스웻 ?|스웨트 ?|\bT-?)셔츠|(?<!\bt[- ]?|\bsweat[- ]?)\bshirts?\b`,
  wool: String.raw`(?:(?<![가-힣])|램스|캐시미어|버진|메리노)울 |\bwool\b`,
  fur: String.raw`(?<![가-힣])퍼(?![가-힣])|\bfur\b`,
  down: String.raw`(?<!버튼 ?)다운|(?<!button[- ]?)\bdown\b`,
};
export const reads = (...words: (string | RegExp)[]) => new RegExp(words.map((one) => (typeof one === "string" ? one : one.source)).join("|"), "i");

/** 이름에 있으면 점수를 주는 말. 무늬와 소재는 옷의 종류보다 먼저 눈에 띄어서 두 배로 친다. */
const signs: [Taste, number, RegExp][] = [
  ["neat", 1, reads(word.shirt, /슬랙스|치노|테이퍼드|코트|블레이저|가디건|카디건|헨리넥|하이넥|\b(?:slacks|chino|tapered|coat|blazer|cardigan|henley)\b/)],
  ["neat", 1, reads(word.wool, /니트|스웨터|\b(?:knit|sweater)\b/)],
  ["easy", 1, /후드|후디|맨투맨|스웻|스웨트|티셔츠|(?<![가-힣])티 셔츠|\bT-? ?셔츠|롱슬리브|\b(?:hoody|hoodie|sweat\w*|tee|t[- ]?shirts?)\b/i],
  ["easy", 1, /니트|스웨터|데님|청바지|플리스|기모|와이드|루즈|릴렉스|카고|카펜터|페인터|트레이닝|조거|코듀로이|\b(?:knit|sweater|denim|jeans?|fleece|wide|relaxed|comfort|cargo|corduroy)\b/i],
  ["easy", 1, reads(word.down, /점퍼|파카|패딩|바람막이|윈드브레이커|\b(?:jumper|parka|padded|anorak)\b/)],
  ["bold", 2, reads(word.fur, /레오파드|호피|시어링|무스탕|가죽|스웨이드|벨벳|페이즐리|플라워|페어아일|도트|하트|프린트|그래픽|패치워크|\b(?:leopard|shearling|leather|suede|velvet|floral|fair isle|print|graphic|patch)\b/)],
  ["bold", 2, /크롭|부츠컷|플레어|플리츠|보머|MA-1|트랙 ?탑|트러커|스트라이프|\b(?:cropped|flare|pleats|bomber|track|trucker|stripe)\b/i],
];
const detailTaste: Partial<Record<Product["detail"], Taste>> = { crease: "neat", shirt: "neat", coat: "neat", denim: "easy", pleats: "bold" };
const loud: ColorFamily[] = ["red", "pink", "yellow", "green", "purple"];

export function tasteScore({ name, detail }: Pick<Product, "name" | "detail">, family: ColorFamily, taste: Taste): number {
  const words = signs.reduce((sum, [of, point, word]) => sum + (of === taste && word.test(name) ? point : 0), 0);
  return words + (detailTaste[detail] === taste ? 1 : 0) + (loud.includes(family) ? { neat: -2, easy: 0, bold: 1 }[taste] : 0);
}
/** 점수가 가장 높은 추구미. 니트처럼 두 쪽에 다 어울리면 둘 다 준다. 읽을 말이 없으면 비어 있다. */
export function tastesOf(product: Pick<Product, "name" | "detail">, family: ColorFamily): Taste[] {
  const scores = (Object.keys(tastes) as Taste[]).map((taste) => [taste, tasteScore(product, family, taste)] as const);
  const best = Math.max(...scores.map(([, score]) => score));
  return best <= 0 ? [] : scores.filter(([, score]) => score === best).map(([taste]) => taste);
}

/** 한 벌에 넣을 수 있는 옷 하나. canDress는 이 손님에게 권할 사이즈를 3D 아바타가 입을 수 있는지 */
export type Piece = { product: Product; color: ProductColor; family: ColorFamily; slot: Slot; canDress: boolean };
export type Look = Partial<Record<Slot, Piece>>;
/** wants의 말이 이름에 있는 옷을 먼저 고른다. */
export type LookRule = { taste: Taste; slots: Slot[]; wants?: Partial<Record<Slot, RegExp>> };

const summer = /반팔|하프 ?팬츠|쇼츠|반바지|민소매|슬리브리스|\b(?:shorts|sleeveless|short sleeve)\b/i;
const calm: ColorFamily[] = ["black", "white", "gray"];

const goesWith = (piece: Piece, others: Piece[]) => others.every((other) => {
  const sexes = [piece.product.gender, other.product.gender];
  if (sexes.includes("female") && sexes.includes("male")) return false;
  // 눈에 띄는 색은 한 벌에 하나만 넣는다.
  return !(loud.includes(piece.family) && loud.includes(other.family));
});

/** 규칙마다 그 추구미의 옷으로 한 벌을 맞춘다. 앞에서 쓴 옷은 되도록 다시 쓰지 않는다. 한 벌이 안 되면 null */
export function makeLooks(pieces: Piece[], rules: LookRule[]): (Look | null)[] {
  const used = new Set<string>();
  /** 앞에서 함께 맞춘 두 벌. 옷이 모자라 다시 쓸 때도 똑같은 한 벌은 나오지 않게 한다. */
  const paired = new Set<string>();
  const pairOf = (a: Piece, b: Piece) => [a.product.id, b.product.id].toSorted().join(" ");
  return rules.map(({ taste, slots, wants }) => {
    const look: Look = {};
    const isSuited = ({ product, family }: Piece) => tastesOf(product, family).includes(taste);
    for (const slot of slots) {
      const others = Object.values(look);
      const scoreOf = (piece: Piece) => {
        const { product, family } = piece;
        const taken = others.some((other) => other.family === family) && !calm.includes(family);
        return tasteScore(product, family, taste) * 2 + (wants?.[slot]?.test(product.name) ? 4 : 0) + (piece.canDress ? 1.5 : 0) - (summer.test(product.name) ? 6 : 0) - (taken ? 1 : 0) - (used.has(product.id) ? 20 : 0);
      };
      const usable = pieces.filter((piece) => piece.slot === slot && goesWith(piece, others) && !others.some((other) => paired.has(pairOf(piece, other))));
      const suited = usable.filter(isSuited);
      // 맞는 상의나 하의가 없으면 추구미가 없는 옷으로 채운다. 눈에 띄는 한 벌은 한 점만 눈에 띄어도 되므로 무난한 옷이면 된다. 아우터는 걸치지 않는다.
      const plain = usable.filter(({ product, family }) => { const found = tastesOf(product, family); return taste === "bold" ? !found.includes("bold") : found.length === 0; });
      const [best] = (suited.length > 0 || slot === "outer" ? suited : plain).map((piece) => ({ piece, score: scoreOf(piece) })).toSorted((a, b) => b.score - a.score);
      if (best) look[slot] = best.piece;
    }
    if (!look.top || !look.bottom || !Object.values(look).some(isSuited)) return null;
    for (const { product } of Object.values(look)) used.add(product.id);
    paired.add(pairOf(look.top, look.bottom));
    return look;
  });
}

/** 다섯 번 고른 것 가운데 가장 많이 고른 추구미. 같으면 나중에 고른 쪽 */
export const mostPicked = (picked: Taste[]): Taste => picked.toReversed().toSorted((a, b) => picked.filter((one) => one === b).length - picked.filter((one) => one === a).length)[0];
