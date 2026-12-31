import type { Body, FitPreference, Garment, Kind, SizeRow } from "../garment.js";

/* 화면의 web/src/features/fit/fit-rules.ts와 같은 규칙이다. 화면과 다른 사이즈를 말하면 안 되므로 함께 고친다(room.spec.ts가 견준다). */

export type RoomPart = "waist" | "hip" | "chest" | "shoulder";
export type SizeFit = {
  size: string; wearable: boolean; score: number;
  /** 밑단을 줄여야 하는 길이. 줄일 필요가 없으면 0 */ hemCutCm: number;
  tooLongCm: number; lengthIsEstimate: boolean;
  /** 옷에서 몸을 뺀 값(cm, 소수 첫째 자리). 단면은 두 배로 해서 뺀다. */ rooms: { part: RoomPart; cm: number }[];
  /** 적혀 있지 않아 견주지 못한 부위 */ missing: (RoomPart | "length")[];
};
export const MAX_HEM_CUT_CM = 6;

const chestTarget: Record<FitPreference, number> = { snug: 7, relaxed: 14, oversized: 22 };
const hipTarget: Record<FitPreference, number> = { snug: 5, relaxed: 10, oversized: 16 };
/** 고를 때 가장 좋게 보는 허리 여유. 까닭은 화면의 fit-rules.ts에 적었다. */
const WAIST_TARGET_CM = 0.5;
/** 바지와 치마의 허리는 몸보다 이만큼 작은 것까지 딱 맞는다고 본다. 화면의 waistSteps와 같다. */
export const WAIST_LOW_CM = -2;
/** 겉옷은 안에 옷을 껴입으므로 고를 때만 이만큼 더 본다. */
const OUTER_EXTRA_CM = 8;
/** 몸의 어깨는 뼈 끝 사이를 곧게 잰 값이고 옷의 어깨는 등을 따라 잰 값이라 이만큼 더하고 견준다. 까닭은 화면의 fit-rules.ts에 적었다. */
const SHOULDER_EASE_CM = 4;
/** 점수 차이가 이만큼까지면 어느 사이즈가 맞는지 애매하다고 본다. 허리를 1cm 잘못 재면 답이 바뀔 수 있는 차이다. 임시 값이고, 화면에는 아직 없는 규칙이다. */
const UNSURE_SCORE = 2;

const partsOf: Record<Kind, RoomPart[]> = { pants: ["waist", "hip"], skirt: ["waist", "hip"], top: ["chest", "shoulder"], outer: ["chest", "shoulder"], dress: ["chest", "hip"] };
export const mainPart = (kind: Kind): "waist" | "chest" => (kind === "pants" || kind === "skirt" ? "waist" : "chest");

const less = (flat: number | null, girth: number) => (flat === null ? null : flat * 2 - girth);
function gap(body: Body, row: SizeRow, part: RoomPart): number | null {
  if (part === "waist") return less(row.waistFlatCm, body.waistGirthCm);
  if (part === "hip") return less(row.hipFlatCm, body.hipGirthCm);
  if (part === "chest") return less(row.chestFlatCm, body.chestGirthCm);
  return row.shoulderCm === null ? null : row.shoulderCm - body.shoulderCm - SHOULDER_EASE_CM;
}
function easeOf(body: Body, row: SizeRow, kind: Kind, part: RoomPart): number | null {
  const cm = partsOf[kind].includes(part) ? gap(body, row, part) : null;
  return cm !== null && kind === "outer" && part === "chest" ? cm - OUTER_EXTRA_CM : cm;
}

/** 이 사이즈를 못 입게 하는 부위. 입을 수 있으면 null */
export function blockerOf(body: Body, row: SizeRow, kind: Kind): "waist" | "hip" | "chest" | null {
  const waist = easeOf(body, row, kind, "waist"), chest = easeOf(body, row, kind, "chest"), hip = easeOf(body, row, kind, "hip");
  if (waist !== null && (waist < WAIST_LOW_CM || waist >= 8)) return "waist";
  if (chest !== null && chest < 3) return "chest";
  return hip !== null && hip < 1 ? "hip" : null;
}

/** 사이즈마다 하나씩, 같은 순서로. 허리(윗옷은 가슴)가 적혀 있지 않은 사이즈는 판단할 수 없어 뺀다. */
export function fitSizes(body: Body, garment: Garment, preference: FitPreference): SizeFit[] {
  const { kind } = garment;
  return garment.sizes.flatMap((row) => {
    if (easeOf(body, row, kind, mainPart(kind)) === null) return [];
    const waist = easeOf(body, row, kind, "waist"), chest = easeOf(body, row, kind, "chest"), hip = easeOf(body, row, kind, "hip");
    const rooms: SizeFit["rooms"] = [];
    const missing: SizeFit["missing"] = [];
    for (const part of partsOf[kind]) {
      const cm = gap(body, row, part);
      if (cm === null) missing.push(part);
      else rooms.push({ part, cm: Math.round(cm * 10) / 10 || 0 });
    }
    if (kind === "pants" && row.inseamCm === null) missing.push("length");
    const long = kind === "pants" && row.inseamCm !== null ? Math.round(row.inseamCm - body.inseamCm) : 0;
    const wearable = blockerOf(body, row, kind) === null;
    const score =
      (waist === null ? 0 : Math.abs(waist - WAIST_TARGET_CM) * 2) +
      (chest === null ? 0 : Math.abs(chest - chestTarget[preference])) +
      (hip === null ? 0 : Math.abs(hip - hipTarget[preference])) +
      (wearable ? 0 : 50);
    return [{
      size: row.size, wearable, score,
      hemCutCm: long >= 2 ? Math.min(long, MAX_HEM_CUT_CM) : 0,
      tooLongCm: Math.max(0, long),
      lengthIsEstimate: kind === "pants" && row.inseamCm !== null && row.inseamIsEstimate,
      rooms, missing,
    }];
  });
}

export function bestOf(fits: SizeFit[]): SizeFit | null {
  return fits.reduce<SizeFit | null>((best, next) => (best === null || next.score < best.score ? next : best), null);
}

/** best만큼 잘 맞아서 함께 권할 사이즈. best가 뚜렷하게 맞으면 null */
export function rivalOf(fits: SizeFit[], best: SizeFit): SizeFit | null {
  const rival = bestOf(fits.filter((fit) => fit !== best && fit.wearable));
  return rival && rival.score - best.score <= UNSURE_SCORE ? rival : null;
}
