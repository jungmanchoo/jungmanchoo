import type { Connection } from "../db.js";
import { Prisma } from "../generated/prisma/client.js";
import type { GarmentGender, GarmentKind, GarmentPart, ProductStatus, ShopStatus } from "../generated/prisma/enums.js";

/** 손님이 볼 수 있고 살 수 있는 옷. 가게의 입점 승인을 되돌리면 그 가게의 옷도 멈춘다. */
export const onSale = { status: "selling", brand: { status: "approved" } } as const;
export const isOnSale = ({ status, brand }: { status: ProductStatus; brand: { status: ShopStatus } }) => status === onSale.status && brand.status === onSale.brand.status;

/** 한 사이즈의 치수. 어느 칸이 있는지는 partsOf에 있다. */
export type Garment = { size: string; estimated: string[]; kind: GarmentKind } & Record<string, unknown>;

/** docs/api.md 3번의 Product */
export type Product = {
  id: string;
  brand: string;
  name: string;
  kind: GarmentKind;
  gender: GarmentGender | null;
  price: number;
  salePrice: number;
  salePercent: number;
  fabric: string;
  note: string;
  colors: { name: string; hex: string }[];
  sizes: Garment[];
  imageUrls: string[];
  wornUrl: string | null;
  detail: string;
  createdAt: string;
  soldCount: number;
  reviewCount: number;
  starAverage: number | null;
  reserveShipDate: string | null;
};

const upper: GarmentPart[] = ["shoulder", "chest_flat", "sleeve", "length"];
/** 옷 종류마다 답에 넣는 치수. 모르는 치수도 칸은 있고 값이 null이다. */
export const partsOf: Record<GarmentKind, GarmentPart[]> = {
  top: upper,
  outer: upper,
  dress: [...upper, "hem_flat"],
  skirt: ["waist_flat", "hip_flat", "hem_flat", "length"],
  pants: ["waist_flat", "hip_flat", "thigh_flat", "hem_flat", "front_rise", "back_rise", "inseam", "length"],
};
/** 판매자와 운영자에게 보여 주는 치수 이름 */
export const partLabels: Record<GarmentPart, string> = {
  shoulder: "어깨", chest_flat: "가슴", sleeve: "소매", length: "총장", hem_flat: "밑단", waist_flat: "허리", hip_flat: "엉덩이", thigh_flat: "허벅지", front_rise: "앞밑위", back_rise: "뒤밑위", inseam: "안쪽 기장",
};
/** waist_flat을 waistFlatCm으로 바꾼다. */
export const cmName = (part: GarmentPart) => `${part.replace(/_(.)/g, (_, letter: string) => letter.toUpperCase())}Cm`;

/** 상품 p가 팔린 수, 후기 수, 별점 평균. 취소한 주문은 세지 않는다. */
export const counts = {
  sold: Prisma.sql`(SELECT coalesce(sum(i.quantity), 0) FROM order_items i JOIN shipments s ON s.id = i.shipment_id JOIN orders o ON o.id = s.order_id WHERE i.product_id = p.id AND o.canceled_at IS NULL AND s.canceled_at IS NULL)`,
  reviews: Prisma.sql`(SELECT count(*) FROM reviews r WHERE r.product_id = p.id)`,
  stars: Prisma.sql`(SELECT avg(r.stars) FROM reviews r WHERE r.product_id = p.id)`,
};

/** 번호 순서대로 상품을 읽는다. 없는 번호는 빠진다. */
export async function readProducts(db: Connection, ids: string[]): Promise<Product[]> {
  if (ids.length === 0) return [];
  const [rows, countRows] = await Promise.all([
    db.product.findMany({
      where: { id: { in: ids } },
      include: {
        brand: true,
        colors: { orderBy: { sortOrder: "asc" } },
        sizes: { orderBy: { sortOrder: "asc" }, include: { measurements: true } },
        images: { orderBy: [{ sortOrder: "asc" }, { id: "asc" }] },
      },
    }),
    db.$queryRaw<{ id: string; sold: number; reviews: number; stars: number | null }[]>`
      SELECT p.id, ${counts.sold}::int AS sold, ${counts.reviews}::int AS reviews, ${counts.stars}::float8 AS stars
      FROM products p WHERE p.id = ANY(${ids}::uuid[])`,
  ]);
  return ids.flatMap((id) => {
    const row = rows.find((each) => each.id === id);
    const count = countRows.find((each) => each.id === id);
    if (!row || !count) return [];
    const { brand, name, kind, gender, price, salePrice, fabric, note, detail, reserveShipDate } = row;
    return {
      id, brand: brand.name, name, kind, gender, price, salePrice, fabric, note, detail,
      // 1%가 안 되는 할인도 0으로 적으면 할인이 없는 옷과 같아 보인다.
      salePercent: salePrice === price ? 0 : Math.max(1, Math.floor(((price - salePrice) * 100) / price)),
      colors: row.colors.map(({ name, hex }) => ({ name, hex })),
      sizes: row.sizes.map(({ label, measurements }) => ({
        size: label,
        kind,
        estimated: partsOf[kind].filter((part) => measurements.some((each) => each.part === part && each.isEstimated)).map(cmName),
        ...Object.fromEntries(partsOf[kind].map((part) => [cmName(part), measurements.find((each) => each.part === part)?.cm ?? null])),
      })),
      imageUrls: row.images.map(({ url }) => url),
      wornUrl: row.images.find(({ kind }) => kind === "worn")?.url ?? null,
      createdAt: (row.listedAt ?? row.createdAt).toISOString(),
      soldCount: count.sold,
      reviewCount: count.reviews,
      starAverage: count.stars,
      reserveShipDate: reserveShipDate?.toISOString().slice(0, 10) ?? null,
    };
  });
}
