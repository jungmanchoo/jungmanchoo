import { isRecord } from "../contract.js";
import { sizeParts, type Garment, type Kind, type SizePart, type SizeRow, type Target } from "../garment.js";
import { kinds, types } from "../search/conditions.js";
import { typeRules, typeWords } from "../search/words.js";
import { familyOfColor } from "./color-family.js";

/* 쇼핑몰 서버의 상품(docs/api.md 3번의 Product)을 껄룩이의 옷으로 바꾼다. 모양이 약속과 다르면 오류를 내고, 오류의 글에는 옷의 내용을 적지 않는다. */

const targets: Record<string, Target> = { male: "남성", female: "여성", unisex: "유니섹스" };

/** 이 옷만 넣지 않을 까닭. 로그에 남으므로 이름이나 설명을 적지 않는다. */
export class Refused extends Error {}
const wrong = (what: string) => new Refused(`${what}: 약속과 다른 모양`);
function text(value: unknown, what: string): string {
  if (typeof value !== "string") throw wrong(what);
  return value.trim();
}

/** 사람이 넣은 옷도 쇼핑몰을 따르는 것. 재고를 모르면(null) 품절이 아니다. */
export function readSale(product: unknown, stock: unknown): Pick<Garment, "price" | "soldOut"> {
  if (!isRecord(product) || typeof product.salePrice !== "number") throw wrong("판매가");
  if (!Array.isArray(stock)) throw wrong("재고");
  const lefts = stock.map((row: unknown) => {
    if (!isRecord(row) || !(row.left === null || typeof row.left === "number")) throw wrong("재고");
    return row.left;
  });
  return { price: product.salePrice, soldOut: lefts.length > 0 && lefts.every((left) => left === 0) };
}

export function readGarment(product: unknown, stock: unknown): Garment {
  const sale = readSale(product, stock);
  if (!isRecord(product)) throw wrong("상품");
  const kind = kinds.find((one) => one === product.kind);
  if (!kind) throw wrong("종류");
  if (!(product.gender === null || (typeof product.gender === "string" && Object.hasOwn(targets, product.gender)))) throw wrong("성별");
  if (!Array.isArray(product.colors) || !Array.isArray(product.sizes)) throw wrong("색이나 사이즈");
  const name = text(product.name, "이름"), material = text(product.fabric, "옷감"), note = text(product.note, "설명");
  return {
    id: text(product.id, "번호"), name, brand: text(product.brand, "브랜드"), target: product.gender === null ? "유니섹스" : targets[product.gender as string]!, kind, type: typeOf(name, kind),
    colors: [...new Set(product.colors.map((color: unknown) => {
      if (!isRecord(color) || typeof color.name !== "string" || typeof color.hex !== "string") throw wrong("색");
      return familyOfColor({ name: color.name, hex: color.hex });
    }))],
    // 비워 두어야 사이즈를 잴 때 쇼핑몰 서버에 지금의 색과 재고를 묻는다(tools.ts). 적어 두면 품절인 색에도 담기 단추가 나온다.
    colorNames: [],
    material, description: note, ...sale,
    facts: { ...(material && { material }), ...(note && { note }) },
    sizes: product.sizes.map(readSize),
  };
}

function readSize(row: unknown): SizeRow {
  if (!isRecord(row) || !Array.isArray(row.estimated)) throw wrong("사이즈");
  const { estimated } = row;
  const parts = Object.fromEntries(sizeParts.map((part) => {
    // 옷 종류마다 있는 칸이 달라서, 없는 칸은 모르는 치수로 둔다.
    const cm = row[part] ?? null;
    if (!(cm === null || typeof cm === "number")) throw wrong("치수");
    return [part, cm];
  })) as Record<SizePart, number | null>;
  const guesses = sizeParts.filter((part) => part !== "inseamCm" && estimated.includes(part));
  return { size: text(row.size, "사이즈"), inseamIsEstimate: estimated.includes("inseamCm"), ...(guesses.length > 0 && { estimated: guesses }), ...parts };
}

/**
 * 사람이 넣은 옷의 빈 총장을 쇼핑몰의 총장으로 채운다. 크롤링한 치수표에 총장이 없는 옷은 쇼핑몰에만 뒤 총장으로 어림한 값이 있다.
 * 어림한 총장은 쇼핑몰에서 온 것뿐이라(from-crawl.ts는 총장을 어림하지 않는다), 쇼핑몰에서 고치거나 지우면 따라간다.
 */
export function fillLengths(sizes: SizeRow[], product: unknown): SizeRow[] {
  if (!isRecord(product) || !Array.isArray(product.sizes)) throw wrong("사이즈");
  const shop = new Map(product.sizes.map(readSize).map((row) => [row.size, row]));
  return sizes.map((row) => {
    const found = shop.get(row.size);
    if (!found || !(row.lengthCm === null || row.estimated?.includes("lengthCm"))) return row;
    const { estimated: _, ...own } = row;
    return { ...own, lengthCm: found.lengthCm, ...(found.estimated?.includes("lengthCm") && { estimated: ["lengthCm"] }) };
  });
}

/**
 * 이름에서 자세한 종류를 읽는다. typeRules는 크롤링한 이름에 맞춘 표라 "청바지", "후드티"를 모른다.
 * 그대로 두면 다른 청바지가 있을 때 "청바지"로 찾아도 이 옷이 나오지 않아서, 손님의 말을 읽는 표(typeWords)로 한 번 더 본다.
 */
export function typeOf(name: string, kind: Kind): string {
  const type = typeRules.find(([word, , of]) => of === kind && word.test(name))?.[1] ?? "";
  if (types.includes(type)) return type;
  const [spoken] = typeWords
    .filter((one) => one.kind === kind && types.includes(one.type))
    // 손님이 "점퍼"라고 하면 패딩을 찾지만, 이름이 점퍼인 옷이 모두 패딩은 아니다.
    .flatMap((one) => one.words.filter((word) => word !== "점퍼" && name.includes(word)).map((word) => ({ word, type: one.type })))
    .sort((a, b) => b.word.length - a.word.length);
  return spoken?.type ?? type;
}
