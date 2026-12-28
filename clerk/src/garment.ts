/* 서버의 모든 부분이 함께 쓰는 옷과 손님의 모양. */

export type Kind = "pants" | "skirt" | "top" | "outer" | "dress";
export type Target = "남성" | "여성" | "유니섹스" | "키즈";
export type Color = "black" | "gray" | "white" | "beige" | "brown" | "red" | "pink" | "khaki" | "blue" | "navy" | "yellow" | "green" | "purple";

/** 손님이 물어볼 수 있는 상품 정보. 값이 없는 칸은 "적혀 있지 않다"고 답한다. */
export const factNames = {
  material: "소재",
  thickness: "두께",
  stretch: "신축성",
  lining: "안감",
  waistBanding: "허리 밴딩",
  washing: "세탁 방법",
  reviews: "후기",
  note: "상품 설명",
  other: "그 밖의 정보",
} as const;
export type FactField = keyof typeof factNames;

/** 사이즈표의 치수 이름. 단면(Flat)은 펴 놓고 잰 한쪽 폭이다. */
export const sizeParts = ["waistFlatCm", "hipFlatCm", "hemFlatCm", "inseamCm", "shoulderCm", "chestFlatCm", "lengthCm", "sleeveCm"] as const;
export type SizePart = (typeof sizeParts)[number];
/** 적혀 있지 않은 치수는 0이 아니라 null이다. */
export type SizeRow = { size: string; /** 안쪽 길이를 총장에서 밑위를 빼서 어림했으면 true */ inseamIsEstimate: boolean; /** 단면인지 둘레인지 적혀 있지 않아 짐작한 부위 */ guessed?: SizePart[]; /** 판매자가 어림잡았다고 적은 부위. 안쪽 길이는 inseamIsEstimate에 적는다. */ estimated?: SizePart[] } & Record<SizePart, number | null>;

export type Garment = {
  id: string;
  name: string;
  brand: string;
  target: Target;
  /** 지금 파는 값(원) */
  price: number;
  kind: Kind;
  /** 슬랙스, 니트처럼 자세한 종류. 모르면 빈 글 */
  type: string;
  colors: Color[];
  /** 장바구니에 담을 때 쓰는, 판매자가 적은 색 이름. 모르면 빈 배열 */
  colorNames: string[];
  material: string;
  /** 검색에 쓰는 설명 */
  description: string;
  soldOut: boolean;
  facts: Partial<Record<FactField, string>>;
  /** 작은 사이즈부터 */
  sizes: SizeRow[];
};

/** 손님의 말에서 뽑은, 꼭 지켜야 하는 조건 */
export type Conditions = {
  kinds?: Kind[];
  types?: string[];
  colors?: Color[];
  notColors?: Color[];
  minPrice?: number;
  maxPrice?: number;
  target?: Target;
  /** 이 계절에 못 입는 종류를 뺀다. 여름이면 패딩, 겨울이면 반팔이 빠진다. */
  season?: "summer" | "winter";
};
/** rest는 조건을 빼고 남은 말. 뜻으로 찾을 때 쓴다. */
export type ReadQuery = { conditions: Conditions; rest: string };

export const bodyParts = ["heightCm", "shoulderCm", "chestGirthCm", "waistGirthCm", "hipGirthCm", "inseamCm"] as const;
export type BodyPart = (typeof bodyParts)[number];
export type Body = Record<BodyPart, number>;
export type FitPreference = "snug" | "relaxed" | "oversized";
/** 쇼핑몰 서버의 GET /me가 주는 몸 치수. measuredParts에 없는 치수는 키와 몸무게로 짐작한 값이다. */
export type BodyProfile = { body: Body; measuredParts: BodyPart[]; preference: FitPreference };
