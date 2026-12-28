import { type GuessedPart, guessCm } from "./size-model";

export type Sex = "female" | "male";
export type FitPreference = "snug" | "relaxed" | "oversized";

export type Body = {
  heightCm: number;
  shoulderCm: number;
  chestGirthCm: number;
  waistGirthCm: number;
  hipGirthCm: number;
  inseamCm: number;
};

/** 단추로 치수를 고친다. 짐작한 값이 범위 밖이어도 누른 쪽으로만 움직인다. */
export const stepCm = (value: number, by: 1 | -1) => (by > 0 ? Math.min(Math.max(200, value), value + 1) : Math.max(Math.min(20, value), value - 1));

export type BasicInfo = { sex: Sex; heightCm: number; weightKg: number; age: number };

/**
 * 키와 몸무게로 짐작한 치수다. 체형 분석 서버(body-3d)가 사진 없이 짐작하는 식과 같다. 다리 안쪽 길이는 그쪽에 식이 없어 키로 어림한다.
 * 이 함수의 결과를 손님에게 정확한 치수라고 보여 주면 안 된다.
 */
export function estimateBody(info: BasicInfo): Body {
  const guess = (part: GuessedPart) => Math.round(guessCm(part, info));
  return {
    heightCm: info.heightCm,
    shoulderCm: guess("shoulderCm"), chestGirthCm: guess("chestGirthCm"), waistGirthCm: guess("waistGirthCm"), hipGirthCm: guess("hipGirthCm"),
    inseamCm: Math.round(info.heightCm * 0.45),
  };
}

/** 핏을 재는 둘레 가운데 키와 몸무게로 짐작한 값이 있는지 */
export const guessesGirth = ({ measuredParts = [], photoParts = [] }: { measuredParts?: string[]; photoParts?: string[] }) =>
  ["chestGirthCm", "waistGirthCm", "hipGirthCm"].some((part) => !measuredParts.includes(part) && !photoParts.includes(part));
