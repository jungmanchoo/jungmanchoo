import { sizeParts, type BodyProfile, type Garment, type Kind, type SizeRow } from "../garment.js";

export const row = (size: string, values: Partial<SizeRow> = {}): SizeRow =>
  ({ ...Object.fromEntries(sizeParts.map((part) => [part, null])), inseamIsEstimate: false, ...values, size }) as SizeRow;

export const garment = (kind: Kind, sizes: SizeRow[]): Garment => ({
  id: "t", name: "t", brand: "t", target: "유니섹스", price: 39000, kind, type: "", colors: [], colorNames: [], material: "", description: "", soldOut: false, facts: {}, sizes,
});

/* 화면 견본 "일자 슬랙스": M은 허리 단면 40, 엉덩이 단면 51.5, 안쪽 길이 83이고 한 사이즈마다 3, 2.5, 0.5씩 커진다. */
export const slacks = (change: (made: SizeRow) => Partial<SizeRow> = () => ({})): Garment =>
  garment("pants", ["XS", "S", "M", "L", "XL"].map((size, index) => {
    const made = row(size, { waistFlatCm: 40 + (index - 2) * 3, hipFlatCm: 51.5 + (index - 2) * 2.5, inseamCm: 83 + (index - 2) * 0.5 });
    return { ...made, ...change(made) };
  }));

export const shopper = (body: Partial<BodyProfile["body"]> = {}, measuredParts: BodyProfile["measuredParts"] = ["waistGirthCm"]): BodyProfile => ({
  body: { heightCm: 176, shoulderCm: 45, chestGirthCm: 96, waistGirthCm: 80, hipGirthCm: 97, inseamCm: 79, ...body },
  measuredParts,
  preference: "snug",
});
