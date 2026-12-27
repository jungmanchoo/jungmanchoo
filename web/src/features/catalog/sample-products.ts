import type { Garment, PantsGarment, Product, Size, SkirtGarment, TopGarment } from "./catalog-types";

/** 연습 후기 한 개 */
export type Review = { name: string; heightCm: number; size: Size; stars: number; text: string };

/* 모두 화면을 보려고 지어낸 상품이다. 브랜드, 가격, 후기, 판매 수는 실제가 아니다. */

const allSizes = ["XS", "S", "M", "L", "XL"];

/** M 치수를 기준으로 한 사이즈마다 일정하게 커지는 치수표를 만든다. */
function grade<T extends Garment>(medium: Omit<T, "size">, step: Partial<Record<keyof T, number>>, sizes = allSizes): T[] {
  return sizes.map((size) => {
    const distance = allSizes.indexOf(size) - 2;
    const row = Object.entries(medium).map(([key, value]) => [
      key,
      typeof value === "number" ? value + distance * (step[key as keyof T] ?? 0) : value,
    ]);
    return { ...Object.fromEntries(row), size } as T;
  });
}

const top = (kind: TopGarment["kind"], shoulderCm: number, chestFlatCm: number, lengthCm: number, sleeveCm: number) =>
  grade<TopGarment>({ kind, estimated: [], shoulderCm, chestFlatCm, lengthCm, sleeveCm } as Omit<TopGarment, "size">, { shoulderCm: 1.5, chestFlatCm: 2.5, lengthCm: 1.5, sleeveCm: 1 });
const pants = (waistFlatCm: number, hipFlatCm: number, hemFlatCm: number, inseamCm: number) =>
  grade<PantsGarment>({ kind: "pants", estimated: [], waistFlatCm, hipFlatCm, thighFlatCm: null, hemFlatCm, frontRiseCm: null, backRiseCm: null, inseamCm, lengthCm: null }, { waistFlatCm: 3, hipFlatCm: 2.5, hemFlatCm: 0.8, inseamCm: 0.5 });
const skirt = (waistFlatCm: number, hipFlatCm: number, hemFlatCm: number, lengthCm: number) =>
  grade<SkirtGarment>({ kind: "skirt", estimated: [], waistFlatCm, hipFlatCm, hemFlatCm, lengthCm }, { waistFlatCm: 2.5, hipFlatCm: 2.5, hemFlatCm: 3, lengthCm: 1 });

const black = { name: "블랙", hex: "#3a3a3e" };
const charcoal = { name: "차콜", hex: "#6c6e74" };
const beige = { name: "베이지", hex: "#cdb797" };
const cream = { name: "크림", hex: "#efe7d6" };
const navy = { name: "네이비", hex: "#33415f" };
const denim = { name: "인디고", hex: "#5a7699" };

const DAY_MS = 86_400_000;
const now = Date.now();
export const daysBefore = (days: number) => new Date(now - days * DAY_MS).toISOString();
/** 할인율로 파는 값을 정한다. 연습 상품에만 쓴다. 서버가 준 상품은 salePrice를 그대로 쓴다. */
export const discounted = (price: number, percent: number) => Math.round((price * (100 - percent)) / 1000) * 10;
/** 연습 후기를 세어 상품에 적을 값으로 바꾼다. */
export const countReviews = (reviews: Review[]) => ({ reviewCount: reviews.length, starAverage: reviews.length ? reviews.reduce((sum, { stars }) => sum + stars, 0) / reviews.length : null });

type Sample = Pick<Product, "id" | "brand" | "name" | "price" | "salePercent" | "fabric" | "note" | "colors" | "sizes" | "detail" | "soldCount"> & { daysAgo: number; reserveShipDate?: string; reviews: Review[] };

const samples: Sample[] = [
  {
    id: "slacks", brand: "느린오후", name: "일자 슬랙스", price: 39000, salePercent: 0, fabric: "폴리에스터 68%, 레이온 28%, 스판 4%",
    note: "앞주름을 잡아 다리 선이 곧게 떨어지는 바지예요.", detail: "crease", colors: [charcoal, black, beige],
    sizes: pants(40, 51.5, 20, 83), daysAgo: 0, soldCount: 128,
    reviews: [
      { name: "지훈", heightCm: 175, size: "M", stars: 5, text: "허리는 딱 맞는데 길어서 4cm 줄였어요. 줄이니까 발목에 딱 떨어져요." },
      { name: "민준", heightCm: 176, size: "M", stars: 4, text: "앉았다 일어나도 앞주름이 그대로예요. 밑단은 4cm 줄였어요." },
      { name: "서연", heightCm: 166, size: "S", stars: 4, text: "천이 얇지 않아서 겨울에도 괜찮아요. 기장은 꼭 확인하세요." },
    ],
  },
  {
    id: "knit", brand: "모퉁이집", name: "라운드 니트", price: 39900, salePercent: 0, fabric: "울 30%, 아크릴 70%",
    note: "목이 편하고 어깨선이 자연스럽게 떨어지는 기본 니트예요.", detail: "knit", colors: [cream, { name: "올리브", hex: "#7e8260" }, navy],
    sizes: top("top", 46, 53, 66, 60), daysAgo: 1, soldCount: 342,
    reviews: [
      { name: "하린", heightCm: 163, size: "S", stars: 5, text: "까끌거리지 않고 따뜻해요." },
      { name: "민재", heightCm: 178, size: "L", stars: 4, text: "넉넉하게 입으려고 한 사이즈 크게 샀어요." },
    ],
  },
  {
    id: "shirt-jacket", brand: "달밤옷방", name: "셔츠 재킷", price: 59000, salePercent: 10, fabric: "면 100%",
    note: "셔츠처럼 가볍게 걸치는 겉옷이에요.", detail: "jacket", colors: [{ name: "카멜", hex: "#a87b51" }, navy],
    sizes: top("outer", 48, 57, 70, 61), daysAgo: 3, soldCount: 96,
    reviews: [{ name: "유나", heightCm: 168, size: "S", stars: 5, text: "니트 위에 입어도 끼지 않아요." }],
  },
  {
    id: "wide-slacks", brand: "두번째서랍", name: "와이드 슬랙스", price: 42000, salePercent: 0, fabric: "폴리에스터 95%, 스판 5%",
    note: "허벅지부터 밑단까지 넓게 떨어지는 바지예요.", detail: "crease", colors: [beige, black],
    sizes: pants(39.5, 54, 28, 80), daysAgo: 2, soldCount: 211,
    reviews: [{ name: "수아", heightCm: 164, size: "S", stars: 4, text: "구두를 신으면 길이가 딱이에요. 운동화면 줄이세요." }],
  },
  {
    id: "tapered", brand: "느린오후", name: "테이퍼드 슬랙스", price: 45000, salePercent: 20, fabric: "폴리에스터 70%, 레이온 30%",
    note: "아래로 갈수록 좁아지는 바지예요.", detail: "crease", colors: [navy, black],
    sizes: pants(39.5, 50.5, 16.5, 77), daysAgo: 9, soldCount: 187,
    reviews: [{ name: "준서", heightCm: 174, size: "M", stars: 5, text: "따로 안 줄여도 맞았어요." }],
  },
  {
    id: "pleats-skirt", brand: "파랑새상회", name: "플리츠 스커트", price: 36000, salePercent: 0, fabric: "폴리에스터 100%",
    note: "주름이 풀리지 않는 가벼운 치마예요.", detail: "pleats", colors: [{ name: "장미", hex: "#b7707a" }, charcoal],
    sizes: skirt(35.5, 50, 72, 74), daysAgo: 1, soldCount: 154,
    reviews: [{ name: "지우", heightCm: 161, size: "S", stars: 5, text: "걸을 때 찰랑거려요." }],
  },
  {
    id: "crop-jacket", brand: "파랑새상회", name: "크롭 재킷", price: 52000, salePercent: 15, fabric: "울 50%, 폴리에스터 50%",
    note: "허리 위에서 끝나 다리가 길어 보이는 재킷이에요.", detail: "jacket", colors: [{ name: "체리", hex: "#94383f" }, black],
    sizes: top("outer", 42, 50, 54, 58), daysAgo: 5, soldCount: 73, reserveShipDate: "2027-01-08",
    reviews: [{ name: "예린", heightCm: 159, size: "S", stars: 4, text: "안에 얇은 옷을 입으면 딱 맞아요." }],
  },
  {
    id: "oxford", brand: "모퉁이집", name: "옥스퍼드 셔츠", price: 34000, salePercent: 0, fabric: "면 100%",
    note: "도톰해서 한 장만 입어도 비치지 않아요.", detail: "shirt", colors: [{ name: "하늘", hex: "#b5cbe2" }, { name: "화이트", hex: "#f4f4f1" }],
    sizes: top("top", 45, 52, 72, 61), daysAgo: 12, soldCount: 405,
    reviews: [{ name: "태현", heightCm: 180, size: "L", stars: 5, text: "빨아도 줄지 않았어요." }],
  },
  {
    id: "wide-denim", brand: "두번째서랍", name: "와이드 데님", price: 44000, salePercent: 0, fabric: "면 100%",
    note: "빳빳한 청이라 모양이 오래 살아 있어요.", detail: "denim", colors: [denim, { name: "진청", hex: "#36455f" }],
    sizes: pants(38, 53, 25, 81), daysAgo: 4, soldCount: 268,
    reviews: [{ name: "소율", heightCm: 167, size: "S", stars: 4, text: "처음엔 뻣뻣한데 입을수록 편해요." }],
  },
  {
    id: "long-coat", brand: "달밤옷방", name: "싱글 롱 코트", price: 129000, salePercent: 25, fabric: "울 70%, 나일론 30%",
    note: "무릎까지 덮는 겨울 코트예요.", detail: "coat", colors: [beige, charcoal],
    sizes: top("outer", 47, 58, 108, 62), daysAgo: 15, soldCount: 61,
    reviews: [{ name: "현우", heightCm: 177, size: "M", stars: 5, text: "무겁지 않고 따뜻해요." }],
  },
  {
    id: "vneck", brand: "느린오후", name: "브이넥 니트", price: 34900, salePercent: 0, fabric: "면 60%, 아크릴 40%",
    note: "셔츠 위에 겹쳐 입기 좋은 얇은 니트예요.", detail: "knit", colors: [{ name: "연회색", hex: "#c4c6ca" }, { name: "와인", hex: "#6f2f3a" }],
    sizes: top("top", 43, 49, 60, 57), daysAgo: 7, soldCount: 139,
    reviews: [{ name: "채원", heightCm: 165, size: "M", stars: 4, text: "얇아서 여러 겹 입기 좋아요." }],
  },
  {
    id: "corduroy", brand: "모퉁이집", name: "코듀로이 팬츠", price: 41000, salePercent: 10, fabric: "면 98%, 스판 2%",
    note: "골이 굵은 천이라 겨울에 어울려요.", detail: "plain", colors: [{ name: "브라운", hex: "#79573f" }, cream],
    sizes: pants(40.5, 53, 21, 82), daysAgo: 6, soldCount: 88,
    reviews: [{ name: "건우", heightCm: 173, size: "M", stars: 4, text: "기장이 길어서 3cm 줄였어요." }],
  },
];

export const sampleProducts = samples.map(({ daysAgo, reviews, reserveShipDate = null, ...product }): Product => ({
  ...product, kind: product.sizes[0].kind, gender: "unisex", salePrice: discounted(product.price, product.salePercent), imageUrls: [], wornUrl: null, createdAt: daysBefore(daysAgo), reserveShipDate, ...countReviews(reviews),
}));
/** 상품 번호마다 연습 후기 */
export const sampleReviews: Record<string, Review[]> = Object.fromEntries(samples.map(({ id, reviews }) => [id, reviews]));

export const won = (amount: number) => `${amount.toLocaleString("ko-KR")}원`;
