import type { Cm, Garment, Product } from "./catalog-types";
import { countReviews, daysBefore, discounted, type Review, sampleProducts, sampleReviews } from "./sample-products";

/* 이어서 불러오기를 볼 수 있게 예시 상품을 바탕으로 늘린 옷 60벌. 모두 지어낸 값이다. */
const brands = ["느린오후", "모퉁이집", "달밤옷방", "두번째서랍", "파랑새상회"];
const words = ["데일리", "소프트", "클래식", "미니멀", "빈티지"];
const palettes = [
  [{ name: "블랙", hex: "#3a3a3e" }, { name: "크림", hex: "#efe7d6" }], [{ name: "올리브", hex: "#7e8260" }, { name: "차콜", hex: "#6c6e74" }],
  [{ name: "네이비", hex: "#33415f" }, { name: "베이지", hex: "#cdb797" }], [{ name: "브라운", hex: "#79573f" }, { name: "연회색", hex: "#c4c6ca" }],
  [{ name: "와인", hex: "#6f2f3a" }, { name: "하늘", hex: "#b5cbe2" }],
];

const add = (cm: Cm, by: number) => (cm === null ? null : cm + by);
const widen = (garment: Garment, by: number): Garment => ("chestFlatCm" in garment ? { ...garment, chestFlatCm: add(garment.chestFlatCm, by) } : { ...garment, hipFlatCm: add(garment.hipFlatCm, by) });

const made = words.flatMap((word, group) => sampleProducts.map((base, index): { product: Product; reviews: Review[] } => {
  const price = base.price + (group - 2) * 3000;
  const salePercent = (index + group) % 6 === 0 ? 10 : 0;
  const reviews = group > 2 ? [] : sampleReviews[base.id].slice(0, 1);
  return { reviews, product: {
    ...base, id: `${base.id}-${group + 2}`, name: `${word} ${base.name}`, brand: brands[(index + group) % brands.length], colors: palettes[(index + group) % palettes.length],
    detail: base.detail === "denim" ? "plain" : base.detail, price, salePercent, salePrice: discounted(price, salePercent), reserveShipDate: null,
    sizes: base.sizes.map((garment) => widen(garment, (group % 3) - 1)), createdAt: daysBefore(16 + group * 9 + index), soldCount: Math.max(3, 58 - group * 9 - index), ...countReviews(reviews),
  } };
}));
export const moreProducts: Product[] = made.map(({ product }) => product);
export const moreReviews: Record<string, Review[]> = Object.fromEntries(made.map(({ product, reviews }) => [product.id, reviews]));
