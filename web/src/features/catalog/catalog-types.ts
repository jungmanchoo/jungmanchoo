/* 상품 값의 모양은 docs/api.md 3번과 같다. */

/** 판매자가 쓴 이름 그대로. "M", "95", "FREE" */
export type Size = string;
/** 모르는 치수는 null */
export type Cm = number | null;

type Labeled<Kind extends string> = {
  kind: Kind;
  size: Size;
  /** 판매자가 적지 않아 추정한 치수의 이름 */
  estimated: string[];
};
type Upper = { shoulderCm: Cm; chestFlatCm: Cm; sleeveCm: Cm; lengthCm: Cm };
export type TopGarment = (Labeled<"top"> | Labeled<"outer">) & Upper;
export type DressGarment = Labeled<"dress"> & Upper & { hemFlatCm: Cm };
export type PantsGarment = Labeled<"pants"> & {
  waistFlatCm: Cm;
  hipFlatCm: Cm;
  thighFlatCm: Cm;
  hemFlatCm: Cm;
  frontRiseCm: Cm;
  backRiseCm: Cm;
  inseamCm: Cm;
  lengthCm: Cm;
};
export type SkirtGarment = Labeled<"skirt"> & { waistFlatCm: Cm; hipFlatCm: Cm; hemFlatCm: Cm; lengthCm: Cm };
export type Garment = TopGarment | DressGarment | PantsGarment | SkirtGarment;
export type GarmentKind = Garment["kind"];

export type ProductColor = { name: string; hex: string };

export type Product = {
  id: string;
  brand: string;
  name: string;
  kind: GarmentKind;
  /** 누가 입는 옷인지. 모르면 null */
  gender: "female" | "male" | "unisex" | null;
  /** 할인 전 가격 */
  price: number;
  /** 지금 파는 값. salePercent로 다시 계산하지 않는다. */
  salePrice: number;
  /** 보여 주기만 하는 정수 */
  salePercent: number;
  fabric: string;
  note: string;
  colors: ProductColor[];
  sizes: Garment[];
  imageUrls: string[];
  /** 모델이 입은 사진. imageUrls에도 들어 있다. 없으면 null */
  wornUrl: string | null;
  detail: "plain" | "knit" | "shirt" | "jacket" | "coat" | "crease" | "pleats" | "denim";
  /** 팔기 시작한 때 */
  createdAt: string;
  soldCount: number;
  reviewCount: number;
  starAverage: number | null;
  /** 예약 판매면 보내는 날. "2027-01-08" */
  reserveShipDate: string | null;
};
