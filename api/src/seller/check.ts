import type { GarmentKind } from "../generated/prisma/enums.js";
import { cmName, partLabels, partsOf } from "../products/product.js";
import { kindNames } from "../products/product-query.js";
import { findOddCells } from "./odd-values.js";

type Sized = { size: string; estimated: string[] } & Record<string, unknown>;
/** docs/api.md 8번의 OddMeasure */
export type OddMeasure = { size: string; part: string; label: string; cm: number; nearSize: string; nearCm: number; suggestedCm: number | null };

/** 다른 사이즈와 크게 어긋나서 판매자에게 되물을 치수. 추정한 치수는 판매자가 적은 것이 아니라서 뺀다. */
export function oddMeasures(kind: GarmentKind, sizes: Sized[], confirmed: string[] = []): OddMeasure[] {
  const parts = partsOf[kind];
  const rows = sizes.map((garment) => ({
    size: garment.size,
    values: Object.fromEntries(parts.map(cmName).map((name) => [name, garment.estimated.includes(name) ? null : (garment[name] as number | null)])),
  }));
  return findOddCells(rows, parts.map(cmName), confirmed).map(({ size, key, value, nearSize, nearValue, fix }) => ({
    size, part: key, label: partLabels[parts.find((part) => cmName(part) === key)!], cm: value, nearSize, nearCm: nearValue, suggestedCm: fix,
  }));
}

export const sayOdd = ({ size, label, cm, nearSize, nearCm }: OddMeasure) => `${size} ${label} 치수가 ${cm}cm예요. ${nearSize} 사이즈는 ${nearCm}cm예요.`;

/** 판매자가 맞다고 해서 올라온 이상한 치수. 운영자가 다른 옷보다 먼저 본다. */
export function riskOf(kind: GarmentKind, sizes: Sized[]) {
  const [odd, ...rest] = oddMeasures(kind, sizes);
  if (!odd) return { risk: null, evidence: null };
  const side = (size: string, cm: number) => ({ label: `판매자가 적은 ${size} ${odd.label}`, value: `${cm}cm`, imageUrl: null });
  const others = [...new Set(rest.map(({ label }) => label))].filter((label) => label !== odd.label);
  const risk = `${odd.size} ${odd.label} 치수가 다른 사이즈와 크게 달라요${others.length > 0 ? `. ${others.join(", ")}도 확인해 주세요` : ""}`;
  return { risk, evidence: { left: side(odd.nearSize, odd.nearCm), right: side(odd.size, odd.cm) } };
}

/**
 * 설명 초안. 없는 내용을 지어내지 않도록 AI를 부르지 않고 판매자가 넣은 값만 잇는다. 이름도 옷감도 없으면 null
 * 치수는 넣지 않는다. 나중에 치수를 고치면 설명에 틀린 값이 남고, 손님은 사이즈표에서 볼 수 있다.
 */
export function writeNote({ name, kind, fabric, colors }: { name: string; kind: GarmentKind; fabric: string; colors: { name: string }[] }): string | null {
  if (!name && !fabric) return null;
  return [`${name || kindNames[kind]}입니다.`, fabric && `옷감은 ${fabric}입니다.`, colors.length > 0 && `색은 ${colors.map((color) => color.name).join(", ")}입니다.`].filter(Boolean).join("\n");
}
