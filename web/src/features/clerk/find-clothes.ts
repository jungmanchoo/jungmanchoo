import type { GarmentKind, Product } from "@/features/catalog/catalog-types";
import { salePrice, won } from "@/features/catalog/sample-products";
import { bestFit } from "@/features/fit/fit-rules";
import type { Member } from "@/features/shell/shop-store";
import type { Wish } from "./clerk-types";

/* AI를 연결하기 전까지 쓰는 규칙이다. AI를 연결하면 readWish만 언어 모델로 바꾸고, 조건에 맞는 옷은 계속 여기서 거른다. */

const kinds: { words: RegExp; kind: GarmentKind; detail?: Wish["detail"] }[] = [
  { words: /청바지|데님/, kind: "pants", detail: { label: "청바지", value: "denim" } },
  { words: /슬랙스/, kind: "pants", detail: { label: "슬랙스", value: "crease" } },
  { words: /바지|팬츠/, kind: "pants" },
  { words: /치마|스커트/, kind: "skirt" },
  { words: /코트/, kind: "outer", detail: { label: "코트", value: "coat" } },
  { words: /겉옷|재킷|자켓|아우터/, kind: "outer" },
  { words: /니트|스웨터/, kind: "top", detail: { label: "니트", value: "knit" } },
  { words: /(^|[^티])셔츠/, kind: "top", detail: { label: "셔츠", value: "shirt" } },
  { words: /티셔츠|반팔/, kind: "top", detail: { label: "티셔츠", value: "plain" } },
  { words: /상의|윗옷/, kind: "top" },
];
export const kindNames: Record<GarmentKind, string> = { pants: "바지", skirt: "치마", top: "상의", outer: "겉옷" };
const colors: { words: RegExp; label: string; names: string[] }[] = [
  { words: /검정|검은|까만|블랙/, label: "검정", names: ["검정", "블랙"] },
  { words: /흰|하얀|화이트|아이보리|크림/, label: "밝은 색", names: ["크림", "아이보리", "화이트"] },
  { words: /베이지/, label: "베이지", names: ["베이지"] },
  { words: /남색|네이비/, label: "남색", names: ["남색", "네이비"] },
  { words: /회색|그레이|차콜/, label: "회색", names: ["회색", "차콜", "그레이"] },
  { words: /갈색|브라운|카멜/, label: "갈색", names: ["갈색", "브라운", "카멜"] },
];
const moods: { words: RegExp; style: "neat" | "easy" }[] = [
  { words: /소개팅|면접|출근|회사|결혼식|하객|상견례|단정|깔끔/, style: "neat" },
  { words: /편하|편한|여행|산책|집에서|동네/, style: "easy" },
];
const fitsMood: Record<"neat" | "easy", Product["detail"][]> = { neat: ["crease", "shirt", "coat", "jacket", "pleats"], easy: ["plain", "knit", "denim"] };

export const namesClothes = (text: string) => /옷(?!감)/.test(text) || kinds.some(({ words }) => words.test(text));

export function readWish(text: string, before: Wish, shown: Product[]): Wish {
  const next = { ...before };
  const kind = kinds.find(({ words }) => words.test(text));
  if (kind) { next.kind = kind.kind; next.detail = kind.detail; }
  const tenThousands = text.match(/(\d+(?:\.\d+)?)\s*만\s*(?:(\d)\s*천)?/);
  const plain = text.match(/(\d{1,3},?\d{3})\s*원/);
  if (tenThousands) next.maxPrice = Number(tenThousands[1]) * 10000 + Number(tenThousands[2] ?? 0) * 1000;
  else if (plain) next.maxPrice = Number(plain[1].replace(",", ""));
  else if (/더 싼|더 저렴|저렴한(?!가)|싼 거|싼 걸/.test(text) && shown.length > 0) next.maxPrice = Math.min(...shown.map(salePrice)) - 1000;
  const color = colors.find(({ words }) => words.test(text));
  if (color) next.color = color.label;
  const mood = moods.map(({ words, style }) => ({ found: text.match(words)?.[0], style })).find(({ found }) => found);
  if (mood?.found) next.mood = { label: mood.found, style: mood.style };
  return next;
}

export const wishLabels = (wish: Wish): { key: keyof Wish; label: string }[] => [
  ...(wish.mood ? [{ key: "mood" as const, label: wish.mood.label }] : []),
  ...(wish.kind ? [{ key: "kind" as const, label: wish.detail?.label ?? kindNames[wish.kind] }] : []),
  ...(wish.color ? [{ key: "color" as const, label: wish.color }] : []),
  ...(wish.maxPrice ? [{ key: "maxPrice" as const, label: `${won(wish.maxPrice)}까지` }] : []),
];
export const dropWish = (wish: Wish, key: keyof Wish): Wish => ({ ...wish, [key]: undefined, ...(key === "kind" ? { detail: undefined } : {}) });

export const colorOf = (product: Product, wish: Wish) => {
  const names = colors.find(({ label }) => label === wish.color)?.names;
  return names ? product.colors.find(({ name }) => names.includes(name)) : product.colors[0];
};

export function findClothes(products: Product[], wish: Wish, member: Member | null): Product[] {
  const moodScore = (product: Product) => Number(!!wish.mood && fitsMood[wish.mood.style].includes(product.detail));
  return products
    .filter((product) => (!wish.kind || product.sizes[0].kind === wish.kind) && (!wish.detail || product.detail === wish.detail.value)
      && (!wish.maxPrice || salePrice(product) <= wish.maxPrice) && colorOf(product, wish) && (!member || bestFit(member.body, product, member.preference).wearable))
    .sort((a, b) => moodScore(b) - moodScore(a) || b.soldCount - a.soldCount)
    .slice(0, 3);
}
