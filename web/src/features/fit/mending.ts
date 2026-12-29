import type { Garment, Product } from "@/features/catalog/catalog-types";
import type { Choice } from "@/features/shell/shop-store";
import type { Body, FitPreference } from "./body";
import { bestFit, hemToSuggest, MAX_HEM_CUT_CM, measureFit } from "./fit-rules";

const pantsHem = /바지 기장 줄임 ([\d.]+)cm/;

/** 비교 화면이 보낸 "허리 줄임 2.4cm, 바지 기장 줄임 3cm"를 나눈다. 바지의 밑단은 장바구니와 주문이 이미 받는 hemCutCm으로 옮겨서 두 번 줄이지 않게 하고, 나머지만 mend로 남긴다. */
export function splitMend(text: string, kind: Product["kind"]): Pick<Choice, "hemCutCm" | "mend"> {
  const hem = kind === "pants" ? text.match(pantsHem) : null;
  const rest = text.split(", ").filter((part) => part && !(hem && pantsHem.test(part))).join(", ");
  return { hemCutCm: hem ? Math.min(MAX_HEM_CUT_CM, Math.round(Number(hem[1]))) : 0, ...(rest && { mend: rest }) };
}

/** 주소에 적을 고친 곳. 줄인 길이로 손님의 몸 치수를 알 수 있어서, 서버의 접속 기록에 남지 않게 길이를 뺀다. */
export const mendNames = (text: string) => text.replace(/ [\d.]+cm/g, "");

type Part = "waist" | "hip" | "chest";
/** 손님의 몸으로 잰 한 사이즈. fit은 부위마다 몸 둘레와 여유(cm), hemCm은 줄일 밑단, hemLeftCm은 그만큼 줄여도 남는 길이다. 모르는 부위는 뺀다. */
export type MyFit = { fit: Partial<Record<Part, { body: number; ease: number }>>; hemCm: number; hemLeftCm: number };

export function myFit(body: Body, garment: Garment, preference: FitPreference): MyFit {
  const parts: [Part, number | null, number][] = garment.kind === "pants" || garment.kind === "skirt"
    ? [["waist", garment.waistFlatCm, body.waistGirthCm], ["hip", garment.hipFlatCm, body.hipGirthCm]]
    : garment.kind === "dress" ? [] : [["chest", garment.chestFlatCm, body.chestGirthCm]];
  const fit = measureFit(body, garment, preference), hemCm = hemToSuggest(fit);
  return {
    fit: Object.fromEntries(parts.flatMap(([part, flatCm, girthCm]) => (flatCm === null ? [] : [[part, { body: girthCm, ease: Math.round((flatCm * 2 - girthCm) * 10) / 10 }]]))),
    hemCm,
    hemLeftCm: hemCm && fit.tooLongCm - hemCm,
  };
}

/** 비교 화면이 사이즈마다 정한 수선. waistCm은 줄인 뒤의 허리둘레고, isOut은 늘려야 하는 곳이 있다는 뜻이다. */
export type Mends = Record<string, { waistCm: number | null; isOut: boolean }>;

/** 줄이는 수선까지 하면 가장 잘 맞는 사이즈. 늘리는 수선은 시접이 있어야 할 수 있어서, 늘려야 입는 사이즈는 권하지 않는다. 없으면 null */
export function bestMended(body: Body, product: Product, preference: FitPreference, mendOf: (garment: Garment) => Mends[string] | undefined): Garment["size"] | null {
  const sizes = product.sizes.flatMap((garment) => {
    const mend = mendOf(garment);
    if (!mend || mend.isOut) return [];
    return [mend.waistCm !== null && (garment.kind === "pants" || garment.kind === "skirt") ? { ...garment, waistFlatCm: mend.waistCm / 2 } : garment];
  });
  if (!sizes.length) return null;
  const best = bestFit(body, { ...product, sizes }, preference);
  return best.wearable ? best.garment.size : null;
}

/** 화면에 적을 고친 곳. 밑단까지 모두 적는다. */
export const mendText = ({ mend, hemCutCm }: Choice) => [mend, hemCutCm > 0 && `바지 기장 줄임 ${hemCutCm}cm`].filter(Boolean).join(", ");
