import type { Garment, Product } from "./catalog-types";
import { sampleProducts } from "./sample-products";

/* 이어서 불러오기를 볼 수 있게 예시 상품을 바탕으로 늘린 옷 60벌. 모두 지어낸 값이다. */
const brands = ["느린오후", "모퉁이집", "달밤옷방", "두번째서랍", "파랑새상회"];
const words = ["데일리", "소프트", "클래식", "미니멀", "빈티지"];
const palettes = [
  [{ name: "블랙", hex: "#3a3a3e" }, { name: "크림", hex: "#efe7d6" }], [{ name: "올리브", hex: "#7e8260" }, { name: "차콜", hex: "#6c6e74" }],
  [{ name: "네이비", hex: "#33415f" }, { name: "베이지", hex: "#cdb797" }], [{ name: "브라운", hex: "#79573f" }, { name: "연회색", hex: "#c4c6ca" }],
  [{ name: "와인", hex: "#6f2f3a" }, { name: "하늘", hex: "#b5cbe2" }],
];

const widen = (garment: Garment, by: number): Garment => ("chestFlatCm" in garment ? { ...garment, chestFlatCm: garment.chestFlatCm + by } : { ...garment, hipFlatCm: garment.hipFlatCm + by });

export const moreProducts: Product[] = words.flatMap((word, group) => sampleProducts.map((base, index): Product => ({
  ...base, id: `${base.id}-${group + 2}`, name: `${word} ${base.name}`, brand: brands[(index + group) % brands.length], colors: palettes[(index + group) % palettes.length],
  detail: base.detail === "denim" ? "plain" : base.detail, price: base.price + (group - 2) * 3000, salePercent: (index + group) % 6 === 0 ? 10 : 0,
  sizes: base.sizes.map((garment) => widen(garment, (group % 3) - 1)), daysAgo: 16 + group * 9 + index, soldCount: Math.max(3, 58 - group * 9 - index), reviews: group > 2 ? [] : base.reviews.slice(0, 1),
})));
