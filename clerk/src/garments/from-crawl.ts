import { DatabaseSync } from "node:sqlite";
import { isRecord } from "../contract.js";
import { sizeParts, type Color, type Garment, type Kind, type SizePart, type SizeRow, type Target } from "../garment.js";
import { colors as allowedColors } from "../search/conditions.js";
import { typeRules } from "../search/words.js";

/* 크롤링 결과(crawl.db)를 옷의 모양으로 바꾼다. 색과 자세한 종류는 칸이 없어서 상품명과 상품 번호에서 읽는다. */

type Row = { mall: string; id: string; name: string; price: number; sale_price: number | null; tab: string | null; material: string | null; thickness: string | null; stretch: string | null; lining: string | null; status?: string | null; waist_banding?: string | null; /** 쇼핑몰에 없어서 사람이나 AI가 짐작해 채운 칸의 이름 */ estimated?: string | null };
type SizeSource = { mall?: string; product_id: string | number; size: string | number; part: string; cm: unknown; measure?: string | null; estimated?: string | null };

const colorRules: [RegExp, Color][] = [
  [/블랙|black/i, "black"], [/그레이|차콜|gr[ae]y|charcoal/i, "gray"], [/화이트|아이보리|에크루|크림|ivory|white/i, "white"], [/베이지|beige/i, "beige"],
  [/브라운|러스트|brown/i, "brown"], [/레드|\bred\b/i, "red"], [/핑크|pink/i, "pink"], [/카키|올리브|khaki|olive/i, "khaki"], [/그린|멜론|green/i, "green"], [/옐로우|yellow/i, "yellow"], [/퍼플|purple/i, "purple"],
  [/네이비|다크 블루|인디고|navy/i, "navy"], [/중청|블루|\bblue|sky\b/i, "blue"],
];
/** 코오롱스포츠와 시리즈는 상품 번호 끝에 색을 줄여 적는다. 뜻이 분명한 것만 읽는다. */
const colorCodes: Record<string, Color> = { BLK: "black", BKX: "black", LGY: "gray", GYX: "gray", CHA: "gray", CHX: "gray", GRX: "gray", OWH: "white", CRE: "white", BEI: "beige", BEX: "beige", BED: "beige", CMX: "brown", REX: "red", KHX: "khaki", INX: "navy", NYD: "navy", BUX: "blue" };
const targets: Record<string, Target> = { 남성: "남성", 여성: "여성", 우먼: "여성", 유니섹스: "유니섹스", 키즈: "키즈" };

/** 언어 모델이 사진을 보고 채운 값. 지금 값은 Claude가 사진 149장을 보고 채웠다. */
export type SeenInPhoto = { colors: Color[]; mood: string; fit: string; when: string[]; detail: string };

const isText = (value: unknown): value is string => typeof value === "string";

export function readPhotos(raw: unknown): Record<string, SeenInPhoto> {
  if (!isRecord(raw)) throw new Error("사진 값 파일은 {\"몰:번호\": {...}} 모양이어야 합니다.");
  for (const [key, seen] of Object.entries(raw)) {
    const ok = isRecord(seen) && isText(seen.mood) && isText(seen.fit) && isText(seen.detail) && Array.isArray(seen.when) && seen.when.every(isText)
      && Array.isArray(seen.colors) && seen.colors.every((color) => (allowedColors as unknown[]).includes(color));
    if (!ok) throw new Error(`사진 값 ${key}가 잘못됐습니다. colors(정해 둔 색), mood, fit, when, detail이 있어야 합니다.`);
  }
  return raw as Record<string, SeenInPhoto>;
}

/** 부위 이름. 폭(width)은 단면인지 둘레인지 알아야 쓸 수 있다. */
const parts: [RegExp, SizePart | "rise", boolean][] = [
  [/^허리(단면|둘레)?$/, "waistFlatCm", true], [/^(엉덩이|힙)(단면|둘레)?$/, "hipFlatCm", true], [/^밑단(단면|둘레|너비)?$/, "hemFlatCm", true],
  [/^가슴(단면|둘레|너비)?$/, "chestFlatCm", true], [/^앞?밑위(길이)?$/, "rise", false], [/^(총장|총길이|총기장)$/, "lengthCm", false],
  [/^어깨(너비|단면|길이)?$/, "shoulderCm", false], [/^소매(길이|기장)?$/, "sleeveCm", false],
];
const round = (value: number) => Math.round(value * 10) / 10;
/** 작은 사이즈부터 놓을 때 쓰는 순서. "M(30)"과 "WM"은 M과 같고, "2XL"은 "XXL"과 같다. */
function rankOf(size: string): number {
  const letter = size.toUpperCase().replace(/\(.*$/, "").trim().replace(/^W(?=[SML]$)/, "");
  if (letter === "M") return 3;
  const [, count, xs = "", end] = letter.match(/^(?:(\d)X|(X*))([SL])$/) ?? [];
  const steps = count ? Number(count) : xs.length;
  return end === "S" ? 2 - steps : end === "L" ? 4 + steps : Number.parseFloat(letter) || 0;
}

/** 한 옷의 치수 줄들을 사이즈별 한 줄로 모은다. */
function sizesOf(sources: SizeSource[], kind: Kind): SizeRow[] {
  const bySize = new Map<string, { row: SizeRow; rise: number | null }>();
  for (const source of sources) {
    const size = String(source.size);
    const one = bySize.get(size) ?? { row: { size, inseamIsEstimate: false, ...(Object.fromEntries(sizeParts.map((part) => [part, null])) as Record<SizePart, null>) }, rise: null };
    bySize.set(size, one);
    const name = String(source.part).replace(/\s+/g, "");
    const match = parts.find(([rule]) => rule.test(name));
    if (!match || source.cm === null || source.cm === "") continue;
    const [, part, isWidth] = match;
    // 숫자가 아닌 값은 NaN으로 남겨 load가 까닭을 알리며 빼게 한다.
    let value: number | null = Number(source.cm);
    if (isWidth) {
      const measure = /단면|둘레/.exec(source.measure ?? "")?.[0] ?? /단면|둘레/.exec(name)?.[0];
      value = measure === "단면" ? value : measure === "둘레" ? round(value / 2) : null;
    }
    // 밑위가 앞뒤로 따로 적혀 있으면 앞밑위를 쓴다.
    if (part === "rise") { if (one.rise === null || name.startsWith("앞")) one.rise = value; }
    else if (value !== null) {
      one.row[part] = value;
      if (isWidth && source.estimated?.includes("measure")) one.row.guessed = [...(one.row.guessed ?? []), part];
    }
  }
  return [...bySize.values()].map(({ row, rise }) => (kind === "pants" && row.lengthCm !== null && rise !== null
    ? { ...row, inseamCm: round(row.lengthCm - rise), inseamIsEstimate: true } : row)).sort((a, b) => rankOf(a.size) - rankOf(b.size));
}

/** 치수표는 이름을 몰라서 칸으로 찾는다. 열쇠는 mall 칸이 있으면 "몰:번호", 없으면 번호다. */
function readSizes(db: DatabaseSync): { sizes: Map<string, SizeSource[]>; hasMall: boolean } {
  const names = db.prepare("select name from sqlite_master where type in ('table', 'view') and name not like 'sqlite_%'").all().map((one) => String(one.name));
  const quoted = (name: string) => `"${name.replaceAll('"', '""')}"`;
  for (const name of names) {
    const columns = db.prepare(`pragma table_info(${quoted(name)})`).all().map((one) => String(one.name));
    if (!["product_id", "size", "part", "cm"].every((column) => columns.includes(column))) continue;
    const hasMall = columns.includes("mall");
    const sizes = new Map<string, SizeSource[]>();
    for (const row of db.prepare(`select * from ${quoted(name)}`).all() as unknown as SizeSource[]) {
      const key = hasMall ? `${row.mall}:${row.product_id}` : String(row.product_id);
      sizes.set(key, [...(sizes.get(key) ?? []), row]);
    }
    return { sizes, hasMall };
  }
  throw new Error(`치수표(product_id, size, part, cm 칸)를 찾지 못했습니다. 있는 표: ${names.join(", ")}`);
}

/** 종류를 알 수 없는 옷은 짐작하지 않고 kind를 비워 둔다. load가 까닭을 알리며 뺀다. */
export function readCrawl(path: string, photos: Record<string, SeenInPhoto> = {}): Garment[] {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    const rows = db.prepare("select * from products where name is not null").all() as unknown as Row[];
    const { sizes, hasMall } = readSizes(db);
    const keyOf = (row: Row) => (hasMall ? `${row.mall}:${row.id}` : String(row.id));
    // 번호가 다른 값을 가리키면 모든 옷이 치수 없이 들어가므로 멈춘다.
    if (sizes.size > 0 && rows.length > 0 && !rows.some((row) => sizes.has(keyOf(row)))) throw new Error("치수표의 product_id와 상품 번호가 하나도 맞지 않습니다.");
    return rows.map((row) => toGarment(row, sizes.get(keyOf(row)) ?? [], photos[`${row.mall}:${row.id}`]));
  } finally {
    db.close();
  }
}

function toGarment(row: Row, sizeRows: SizeSource[], seen: SeenInPhoto | undefined): Garment {
  // "[사나착용]"처럼 입은 연예인을 적은 말은 옷을 설명하지 않고, 남의 이름이라 우리 화면에 쓰지 않는다.
  const name = String(row.name).replace(/\[[^\]]*착용\]/g, "").replace(/\s+/g, " ").trim();
  const rule = typeRules.find(([word]) => word.test(name));
  const code = colorCodes[String(row.id).slice(-3)];
  // "블루"는 "다크 블루"에도 들어 있어서, 남색으로 읽었으면 파랑은 더하지 않는다.
  const named = colorRules.filter(([word]) => word.test(name)).map(([, color]) => color);
  const colors = named.includes("navy") ? named.filter((color) => color !== "blue") : named;
  // 판매자가 이름에 적은 색과 사진에 보이는 색을 모두 받는다. 상품 번호의 줄임말은 둘 다 없을 때만 쓴다.
  for (const color of seen?.colors ?? []) if (!colors.includes(color)) colors.push(color);
  if (colors.length === 0 && code) colors.push(code);
  const description = [seen && `${seen.mood} 느낌, ${seen.fit} 옷, ${seen.detail}. ${seen.when.join(", ")}에 어울림`, row.thickness && `두께 ${row.thickness}`, row.stretch && `신축성 ${row.stretch}`, row.lining && `안감 ${row.lining}`].filter(Boolean).join(", ");
  const facts: Garment["facts"] = Object.fromEntries((["material", "thickness", "stretch", "lining"] as const).flatMap((field) => (row[field] ? [[field, String(row[field])]] : [])));
  if (row.waist_banding) facts.waistBanding = row.waist_banding + (row.estimated?.includes("waist_banding") ? " (사진을 보고 짐작함)" : "");
  const kind = rule?.[2] ?? ("" as Kind);
  return {
    id: `${row.mall}:${row.id}`, name, brand: row.mall, target: targets[row.tab ?? ""] ?? "유니섹스", price: row.sale_price ?? row.price, material: row.material ?? "",
    kind, type: rule?.[1] ?? "", colors, colorNames: [], description,
    // "목록 밖", "페이지 없음", "확인 필요"는 지금 파는 옷인지 알 수 없어서 보여 주지 않는다.
    soldOut: Boolean(row.status) && row.status !== "페이지 있음", facts, sizes: sizesOf(sizeRows, kind),
  };
}
