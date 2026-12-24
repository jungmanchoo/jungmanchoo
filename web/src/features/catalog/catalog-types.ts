export type Size = "XS" | "S" | "M" | "L" | "XL";

type UpperGarment<Kind extends string> = {
  kind: Kind;
  size: Size;
  shoulderCm: number;
  chestFlatCm: number;
  lengthCm: number;
  sleeveCm: number;
};
export type TopGarment = UpperGarment<"top"> | UpperGarment<"outer">;
export type PantsGarment = {
  kind: "pants";
  size: Size;
  waistFlatCm: number;
  hipFlatCm: number;
  hemFlatCm: number;
  inseamCm: number;
};
export type SkirtGarment = {
  kind: "skirt";
  size: Size;
  waistFlatCm: number;
  hipFlatCm: number;
  hemFlatCm: number;
  lengthCm: number;
};
export type Garment = TopGarment | PantsGarment | SkirtGarment;
export type GarmentKind = Garment["kind"];

export type ProductColor = { name: string; hex: string };
export type Review = { name: string; heightCm: number; size: Size; stars: number; text: string };

export type Product = {
  id: string;
  brand: string;
  name: string;
  price: number;
  salePercent: number;
  fabric: string;
  note: string;
  colors: ProductColor[];
  sizes: Garment[];
  detail: "plain" | "knit" | "shirt" | "jacket" | "coat" | "crease" | "pleats" | "denim";
  daysAgo: number;
  soldCount: number;
  reviews: Review[];
};
