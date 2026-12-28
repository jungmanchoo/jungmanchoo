import { BadRequestException, HttpException } from "@nestjs/common";
import { z } from "zod";
import type { Connection } from "../db.js";
import { GarmentGender, GarmentKind, type GarmentPart, type ProductStatus } from "../generated/prisma/enums.js";
import { textSchema } from "../page.js";
import { familyOfColor } from "../products/color-family.js";
import { cmName, partsOf, type Product, readProducts } from "../products/product.js";
import { oddMeasures, riskOf, sayOdd } from "./check.js";

/** docs/api.md 8번의 Listing. model은 3D 서버를 이을 때 채운다. */
export type Listing = {
  id: string;
  shopName: string;
  product: Product;
  stock: { size: string; colorName: string; left: number | null }[];
  status: ProductStatus;
  /** 옷이나 재고가 마지막으로 바뀐 시각. 운영자가 승인할 때 본 것과 같은지 견준다. */
  updatedAt: string;
  /** 운영자가 고쳐 달라고 적은 말 */
  requestNote: string | null;
  /** 운영자가 먼저 봐야 하는 이유 */
  risk: string | null;
  evidence: ReturnType<typeof riskOf>["evidence"];
  model: null;
};

const label = (missing: string, max: number) => z.string(missing).trim().min(1, missing).max(max, `${max}자까지 적을 수 있어요.`).regex(/^[^\p{Cc}\p{Cf}]*$/u, "쓸 수 없는 글자가 있어요.");
const size = label("사이즈를 적어 주세요.", 20);
const colorName = label("색 이름을 적어 주세요.", 20);
export const leftSchema = z.int("재고는 정수로 적어 주세요.").min(0, "재고는 0부터예요.").max(9999, "재고는 9,999벌까지예요.");
const cm = z.number("치수는 숫자로 적고, 모르면 null로 보내 주세요.").positive("치수는 0보다 커야 해요.").lt(300, "치수는 300cm보다 작아야 해요.").nullable();
const unique = <T>(items: T[]) => new Set(items).size === items.length;

/** 옷 종류마다 받는 치수가 다르다. 빠진 치수를 모르는 치수로 넘겨짚지 않도록 칸은 모두 있어야 한다. */
type GarmentInput = { size: string; estimated: string[] } & Record<string, number | null>;
const garmentOf = (kind: GarmentKind) => z.object({ size, estimated: z.array(z.enum(partsOf[kind].map(cmName))), ...Object.fromEntries(partsOf[kind].map((part) => [cmName(part), cm])) });
const sizesOf = Object.fromEntries(Object.values(GarmentKind).map((kind) => [kind, z.array(garmentOf(kind))])) as unknown as Record<GarmentKind, z.ZodType<GarmentInput[]>>;

/** 옷 종류를 알아야 치수 칸을 확인할 수 있어서 나머지를 다 읽은 뒤에 본다. */
function readSizes<T extends { kind: GarmentKind; sizes: unknown[] }>({ sizes, ...rest }: T, context: z.RefinementCtx): Omit<T, "sizes"> & { sizes: GarmentInput[] } {
  const read = sizesOf[rest.kind].safeParse(sizes);
  if (read.success) return { ...rest, sizes: read.data };
  for (const { path, message } of read.error.issues) context.addIssue({ code: "custom", path: ["sizes", ...path], message });
  return z.NEVER;
}

/** 이상해 보이지만 판매자가 맞다고 한 칸. "L.waistFlatCm" */
const confirmedSchema = z.array(z.string().max(60)).max(400).default([]);

export const listingSchema = z
  .object({
    name: label("옷 이름을 적어 주세요.", 50),
    kind: z.enum(GarmentKind),
    gender: z.enum(GarmentGender, "누가 입는 옷인지 골라 주세요."),
    price: z.int("가격은 정수로 적어 주세요.").min(1, "가격을 적어 주세요.").max(999_999_999, "가격이 너무 커요."),
    fabric: textSchema("옷감을 적어 주세요.").trim(),
    note: z.string("설명 칸이 없어요.").trim().max(1000, "설명은 1,000자까지예요.").regex(/^[\P{Cc}\n]*$/u, "쓸 수 없는 글자가 있어요."),
    detail: z.enum(["plain", "knit", "shirt", "jacket", "coat", "crease", "pleats", "denim"]),
    colors: z.array(z.object({ name: colorName, hex: z.string().regex(/^#[\da-f]{6}$/i, "색은 #3a3a3e처럼 적어 주세요.").toLowerCase() })).min(1, "색을 하나는 넣어 주세요.").max(20, "색은 20개까지예요."),
    sizes: z.array(z.unknown()).min(1, "사이즈를 하나는 넣어 주세요.").max(20, "사이즈는 20개까지예요."),
    stock: z.array(z.object({ size, colorName, left: leftSchema })).max(400),
    imageUrls: z.array(z.string()).max(20, "사진은 20장까지예요."),
    confirmed: confirmedSchema,
  })
  .transform(readSizes)
  .superRefine(({ colors, sizes, stock }, context) => {
    const refuse = (path: string, message: string) => context.addIssue({ code: "custom", path: [path], message });
    if (!unique(colors.map(({ name }) => name))) refuse("colors", "같은 이름의 색이 두 번 있어요.");
    if (!unique(sizes.map(({ size }) => size))) refuse("sizes", "같은 사이즈가 두 번 있어요.");
    const wanted = sizes.flatMap(({ size }) => colors.map(({ name }) => JSON.stringify([size, name])));
    const given = stock.map(({ size, colorName }) => JSON.stringify([size, colorName]));
    if (!unique(given) || given.length !== wanted.length || wanted.some((key) => !given.includes(key))) refuse("stock", "사이즈와 색마다 재고를 하나씩 적어 주세요.");
  });
export type ListingInput = z.output<typeof listingSchema>;

/** 올리기 전에 살펴보는 옷. 아직 적지 않은 이름과 옷감은 빈 글자로 보낸다. */
export const checkSchema = z
  .object({ name: z.string().trim().max(50), kind: z.enum(GarmentKind), fabric: z.string().trim().max(100), colors: z.array(z.object({ name: colorName })).max(20), sizes: z.array(z.unknown()).max(20), confirmed: confirmedSchema })
  .transform(readSizes);

/** 판매자가 맞다고 하지 않은 이상한 치수가 있으면 올리지 않는다. */
export function refuseOdd(items: ListingInput[]) {
  const lines = items.flatMap(({ name, kind, sizes, confirmed }) => oddMeasures(kind, sizes, confirmed).map((odd) => `${name}: ${sayOdd(odd)}`));
  if (lines.length > 0) throw new HttpException({ code: "ODD_MEASURES", message: "다른 사이즈와 크게 다른 치수가 있어요. 맞는지 확인해 주세요.", details: lines }, 409);
}

/** 번호 순서대로 읽는다. */
export async function readListings(db: Connection, ids: string[]): Promise<Listing[]> {
  const [products, rows] = await Promise.all([
    readProducts(db, ids),
    db.product.findMany({
      where: { id: { in: ids } },
      select: { id: true, status: true, requestNote: true, updatedAt: true, variants: { include: { size: true, color: true }, orderBy: [{ size: { sortOrder: "asc" } }, { color: { sortOrder: "asc" } }] } },
    }),
  ]);
  return products.map((product) => {
    const { status, requestNote, updatedAt, variants } = rows.find(({ id }) => id === product.id)!;
    return {
      id: product.id, shopName: product.brand, product, status, requestNote, updatedAt: updatedAt.toISOString(), ...riskOf(product.kind, product.sizes), model: null,
      stock: variants.map(({ size, color, stock }) => ({ size: size.label, colorName: color.name, left: stock })),
    };
  });
}

/**
 * 옷 한 벌을 새로 넣거나(id가 없음) 고친다. 어느 쪽이든 운영자가 다시 확인할 때까지 팔지 않는다.
 * 고칠 때 이미 있던 색과 사이즈의 재고는 건드리지 않는다. 고치는 사이에 팔린 옷이 되살아나기 때문이다. 재고는 PATCH /:id/stock으로 고친다.
 * 고칠 때는 색과 사이즈의 번호를 그대로 둔다. 장바구니와 주문이 그 번호를 가리킨다.
 */
export async function saveListing(tx: Connection, brandId: string, input: ListingInput, id?: string): Promise<string> {
  const { name, kind, gender, price, fabric, note, detail, colors, sizes, stock, imageUrls } = input;
  const data = { name, kind, gender, price, fabric, note, detail, status: "review" as const, requestNote: null };
  if (id) {
    // 주문이 재고를 먼저 잡고 상품을 고치므로 같은 순서로 잡는다. 순서가 다르면 서로 기다리다 멈춘다(prisma/README.md).
    await tx.$queryRaw`SELECT id FROM product_variants WHERE product_id = ${id}::uuid ORDER BY id FOR UPDATE`;
  }
  const old = id ? await tx.product.findUnique({ where: { id, brandId }, include: { images: true } }) : null;
  if (id && !old) throw noListing();
  // 사진을 올리는 주소(13번)가 아직 없다. 아무 주소나 받으면 남의 사진을 걸 수 있어서, 이미 있던 사진만 남길 수 있다.
  if (imageUrls.some((url) => !old?.images.some((image) => image.url === url))) throw new BadRequestException(["imageUrls: 사진 올리기는 아직 준비하고 있어요. 빈 목록으로 보내 주세요."]);

  const productId = old
    ? (await tx.product.update({ where: { id: old.id }, data: { ...data, ...(old.price !== price && { salePrice: price }) } })).id
    : (await tx.product.create({ data: { ...data, brandId, salePrice: price } })).id;

  const gone = { productId, OR: [{ color: { name: { notIn: colors.map(({ name }) => name) } } }, { size: { label: { notIn: sizes.map(({ size }) => size) } } }] };
  if (await tx.orderItem.count({ where: { variant: gone } })) throw new HttpException({ code: "ALREADY_SOLD", message: "이미 팔린 색이나 사이즈는 뺄 수 없어요. 재고를 0으로 적어 주세요." }, 409);
  await tx.productImage.deleteMany({ where: { productId, url: { notIn: imageUrls } } });
  await tx.productColor.deleteMany({ where: { productId, name: { notIn: colors.map(({ name }) => name) } } });
  await tx.productSize.deleteMany({ where: { productId, label: { notIn: sizes.map(({ size }) => size) } } });

  const colorIds = new Map<string, string>();
  for (const [sortOrder, { name, hex }] of colors.entries()) {
    const values = { hex, family: familyOfColor({ name, hex }), sortOrder };
    colorIds.set(name, (await tx.productColor.upsert({ where: { productId_name: { productId, name } }, update: values, create: { productId, name, ...values } })).id);
  }
  for (const [sortOrder, garment] of sizes.entries()) {
    const { id: sizeId } = await tx.productSize.upsert({ where: { productId_label: { productId, label: garment.size } }, update: { sortOrder }, create: { productId, label: garment.size, sortOrder } });
    await tx.garmentMeasurement.deleteMany({ where: { sizeId } });
    await tx.garmentMeasurement.createMany({
      data: partsOf[kind].flatMap((part: GarmentPart) => {
        const cm = garment[cmName(part)];
        return cm === null ? [] : [{ sizeId, part, cm, isEstimated: garment.estimated.includes(cmName(part)) }];
      }),
    });
    for (const { colorName, left } of stock.filter((each) => each.size === garment.size)) {
      const colorId = colorIds.get(colorName)!;
      await tx.productVariant.upsert({ where: { colorId_sizeId: { colorId, sizeId } }, update: {}, create: { productId, colorId, sizeId, stock: left } });
    }
  }
  return productId;
}

export const noListing = () => new HttpException({ code: "PRODUCT_NOT_FOUND", message: "내 가게에 없는 옷이에요." }, 404);
