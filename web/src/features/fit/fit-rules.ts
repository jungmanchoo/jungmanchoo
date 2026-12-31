import type { Garment, Product } from "@/features/catalog/catalog-types";
import type { Body, FitPreference } from "./body";

export type FitLine = { label: string; text: string; warn: boolean; /** 판매자가 적지 않아 추정한 치수로 계산했으면 true */ guessed: boolean };
export type SizeFit = {
  garment: Garment;
  /** 치수를 몰라 계산하지 못했으면 false. 이때 lines는 비어 있다. */
  known: boolean;
  lines: FitLine[];
  /** 입을 수 있으면 true. 작아서 못 입거나 허리가 흘러내리면 false */
  wearable: boolean;
  /** 밑단을 줄여야 하는 길이(cm). 줄일 필요가 없으면 0 */
  hemCutCm: number;
  /** 바지가 다리보다 긴 길이(cm). 밑단은 MAX_HEM_CUT_CM까지만 줄일 수 있어 hemCutCm보다 클 수 있다. */
  tooLongCm: number;
  score: number;
};

export const MAX_HEM_CUT_CM = 6;
/** 반바지로 보는 총장(cm). 이보다 짧으면 밑단 줄이기를 권하지 않는다. 임시 값. 팀 서버의 바지는 50cm보다 짧거나 90cm보다 길어서 그 사이로 정했다. */
const SHORTS_LENGTH_CM = 70;
export const isShorts = (garment: Garment) => garment.kind === "pants" && garment.lengthCm !== null && garment.lengthCm < SHORTS_LENGTH_CM;

/** 사이즈 비교 화면(public/fitting/)의 핏 이름과 같은 말을 쓴다. 비교 화면의 "붙는 핏"은 여기서 "작음"이라 고르는 핏에는 없다. */
export const preferenceNames: Record<FitPreference, string> = {
  snug: "딱 맞는 핏",
  relaxed: "여유 있는 핏",
  oversized: "넉넉한 핏",
};

/**
 * 몇 cm 여유가 있으면 "딱 맞음"인지는 아직 팀이 정하지 않았다.
 * 정해지면 이 표의 숫자만 바꾸면 모든 화면에 반영된다. (단위: 옷 둘레에서 몸 둘레를 뺀 cm)
 */
const chestSteps: [number, string][] = [[3, "작음"], [10, "딱 맞음"], [18, "여유 있음"], [Infinity, "넉넉함"]];
const hipSteps: [number, string][] = [[1, "작음"], [8, "딱 맞음"], [15, "여유 있음"], [Infinity, "넉넉함"]];
/**
 * 바지 허리는 몸보다 2cm 작아도 "딱 맞음"으로 본다. 사이즈 이름을 몸 허리둘레(cm)로 적은 바지 105벌에서, 옷 허리는 그 이름보다 2cm 작은 것부터 3cm 큰 것까지가 흔했다.
 * WAIST_TARGET_CM은 그 바지들에서 브랜드가 정한 사이즈와 가장 자주 같아지는 여유다. 껄룩이 서버(clerk/src/fit/room.ts)와 같은 숫자다.
 */
const WAIST_TARGET_CM = 0.5;
const waistSteps: [number, string][] = [[-2, "작음"], [4, "딱 맞음"], [8, "조금 큼"], [Infinity, "큼"]];
const chestTarget: Record<FitPreference, number> = { snug: 7, relaxed: 14, oversized: 22 };
const hipTarget: Record<FitPreference, number> = { snug: 5, relaxed: 10, oversized: 16 };

/** 겉옷은 안에 옷을 껴입으므로 이만큼 더 넉넉해야 한다. 임시 값 (cm) */
const OUTER_EXTRA_CM = 8;

/**
 * 몸의 어깨너비는 양쪽 어깨뼈 끝 사이를 곧게 잰 값이고, 옷의 어깨너비는 등을 따라 잰 값이라 이만큼 더하고 견준다. (cm)
 * 사이즈코리아 8차 조사의 20~34세 평균에서 등을 따라 잰 어깨(어깨가쪽사이길이)가 곧게 잰 어깨(어깨사이너비)보다 3.3~4.2cm 길다.
 */
export const SHOULDER_EASE_CM = 4;

const nameOf = (steps: [number, string][], ease: number) =>
  steps.find(([limit]) => ease < limit)?.[1] ?? steps[steps.length - 1][1];

/** 치수가 비어 있거나 식이 없는 옷에 쓰는 말 */
export const UNKNOWN_FIT = "핏을 계산할 수 없어요";
const unknownFit = (garment: Garment): SizeFit => ({ garment, known: false, lines: [], wearable: false, hemCutCm: 0, tooLongCm: 0, score: Infinity });

/** 한 부위의 치수만 비어 있을 때 그 부위에 쓰는 말 */
export const UNKNOWN_PART = "모름";
export const knowsLength = (fit: SizeFit) => fit.known && fit.lines.every(({ label, text }) => label !== "길이" || text !== UNKNOWN_PART);

/** 추정한 안쪽 기장으로 바지 길이를 쟀는지 */
export const guessesLength = ({ garment }: SizeFit) => garment.kind === "pants" && garment.estimated.includes("inseamCm");
/** 줄이라고 권할 길이(cm). 잘라 낸 밑단은 되돌릴 수 없어서, 추정한 치수로 잰 길이는 권하지 않는다. */
export const hemToSuggest = (fit: SizeFit) => (guessesLength(fit) ? 0 : fit.hemCutCm);

/** 허리(윗옷은 가슴)를 모르면 계산하지 않는다. 다른 부위를 모르면 짐작하지 않고 그 부위만 모른다고 답한다. 껄룩이 서버(clerk/src/fit/room.ts)와 같은 규칙이다. 원피스는 재는 식을 팀이 아직 정하지 않았다. */
export function measureFit(body: Body, garment: Garment, preference: FitPreference): SizeFit {
  if (garment.kind === "dress") return unknownFit(garment);
  const guessed = (part: string) => garment.estimated.includes(part);
  if (garment.kind === "top" || garment.kind === "outer") {
    if (garment.chestFlatCm === null) return unknownFit(garment);
    const chestEase = garment.chestFlatCm * 2 - body.chestGirthCm - (garment.kind === "outer" ? OUTER_EXTRA_CM : 0);
    const shoulderEase = garment.shoulderCm === null ? null : garment.shoulderCm - body.shoulderCm - SHOULDER_EASE_CM;
    const chestText = nameOf(chestSteps, chestEase);
    return {
      garment,
      known: true,
      wearable: chestText !== "작음",
      hemCutCm: 0,
      tooLongCm: 0,
      score: Math.abs(chestEase - chestTarget[preference]) + (chestText === "작음" ? 50 : 0),
      lines: [
        { label: "가슴", text: chestText, warn: chestText === "작음", guessed: guessed("chestFlatCm") },
        {
          label: "어깨",
          text: shoulderEase === null ? UNKNOWN_PART : shoulderEase < -2 ? "좁음" : shoulderEase <= 3 ? "딱 맞음" : `${Math.round(shoulderEase)}cm 내려옴`,
          warn: shoulderEase !== null && shoulderEase < -2, guessed: guessed("shoulderCm"),
        },
        { label: "길이", text: garment.lengthCm === null ? UNKNOWN_PART : garment.lengthCm / body.heightCm > 0.42 ? "엉덩이를 덮음" : "골반까지", warn: false, guessed: guessed("lengthCm") },
      ],
    };
  }

  const legCm = garment.kind === "pants" ? garment.inseamCm : garment.lengthCm;
  if (garment.waistFlatCm === null) return unknownFit(garment);
  const waistEase = garment.waistFlatCm * 2 - body.waistGirthCm;
  const hipEase = garment.hipFlatCm === null ? null : garment.hipFlatCm * 2 - body.hipGirthCm;
  const waistText = nameOf(waistSteps, waistEase);
  const hipText = hipEase === null ? UNKNOWN_PART : nameOf(hipSteps, hipEase);
  const tooLongCm = garment.kind === "pants" && legCm !== null ? Math.round(legCm - body.inseamCm) : 0;
  const lengthText =
    legCm === null ? UNKNOWN_PART
    : garment.kind === "skirt"
      ? legCm / body.heightCm > 0.42 ? "종아리까지" : "무릎 위"
      : tooLongCm >= 2 ? `${tooLongCm}cm 김` : tooLongCm < -5 ? "발목이 보임" : "딱 맞음";
  const wearable = waistText !== "작음" && waistText !== "큼" && hipText !== "작음";
  return {
    garment,
    known: true,
    wearable,
    hemCutCm: tooLongCm >= 2 ? Math.min(tooLongCm, MAX_HEM_CUT_CM) : 0,
    tooLongCm: Math.max(0, tooLongCm),
    score: Math.abs(waistEase - WAIST_TARGET_CM) * 2 + (hipEase === null ? 0 : Math.abs(hipEase - hipTarget[preference])) + (wearable ? 0 : 50),
    lines: [
      { label: "허리", text: waistText, warn: waistText === "작음" || waistText === "큼", guessed: guessed("waistFlatCm") },
      { label: "엉덩이", text: hipText, warn: hipText === "작음", guessed: guessed("hipFlatCm") },
      { label: "길이", text: lengthText, warn: tooLongCm >= 2, guessed: guessed(garment.kind === "pants" ? "inseamCm" : "lengthCm") },
    ],
  };
}

export function bestFit(body: Body, product: Product, preference: FitPreference): SizeFit {
  return product.sizes
    .map((garment) => measureFit(body, garment, preference))
    .reduce((best, next) => (next.score < best.score ? next : best));
}

export function fitLabel(fit: SizeFit): string {
  if (!fit.known) return UNKNOWN_FIT;
  if (!fit.wearable) return "맞는 사이즈가 없어요";
  // 껄룩이 서버처럼 추정한 길이에는 "약"을 붙인다.
  if (guessesLength(fit) && fit.hemCutCm > 0) return `${fit.garment.size}, 약 ${fit.tooLongCm}cm 길어요`;
  if (fit.tooLongCm > MAX_HEM_CUT_CM) return `${fit.garment.size}, ${fit.tooLongCm}cm 길어요`;
  if (fit.hemCutCm > 0) return `${fit.garment.size}, ${fit.hemCutCm}cm 줄이면 맞아요`;
  return `${fit.garment.size} 맞아요`;
}
