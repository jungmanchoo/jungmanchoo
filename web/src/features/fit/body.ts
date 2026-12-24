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

export type BasicInfo = { sex: Sex; heightCm: number; weightKg: number; age: number };

/**
 * 화면을 만들어 보려고 넣은 어림 계산이다. 실제 치수는 체형 분석 서버가 준다.
 * 이 함수의 결과를 손님에게 정확한 치수라고 보여 주면 안 된다.
 */
export function estimateBody({ sex, heightCm, weightKg, age }: BasicInfo): Body {
  const bmiGap = weightKg / (heightCm / 100) ** 2 - 22.6;
  const heightGap = heightCm - 176;
  const isFemale = sex === "female";
  const ageGap = Math.max(0, age - 27) * 0.08;
  return {
    heightCm,
    shoulderCm: Math.round(45 + heightGap * 0.12 + bmiGap * 0.3 - (isFemale ? 4.5 : 0)),
    chestGirthCm: Math.round(96 + bmiGap * 2.2 + heightGap * 0.2 - (isFemale ? 5 : 0)),
    waistGirthCm: Math.round(78 + bmiGap * 2.6 + heightGap * 0.1 + ageGap - (isFemale ? 6 : 0)),
    hipGirthCm: Math.round(97 + bmiGap * 1.9 + heightGap * 0.15 + (isFemale ? 1 : 0)),
    inseamCm: Math.round(heightCm * 0.45),
  };
}
