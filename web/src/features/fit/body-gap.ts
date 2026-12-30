import type { Body } from "./body";

/* 준비한 체형(3D 아바타)이 손님과 얼마나 다른지 잰다. 옆에 적는 핏은 손님의 치수로 계산하므로, 다른 몸이 입은 모습을 내 모습처럼 보여 주지 않으려고 쓴다. */
export type Part = "waist" | "hip" | "chest";
export type Girths = Partial<Record<Part, number>>;
type Items = Record<string, { fit?: Partial<Record<Part, { body?: unknown }>> }>;
type Sized = { heightCm: number; girths: Girths };
type Guest = { info: { heightCm: number }; body: Pick<Body, "waistGirthCm" | "hipGirthCm" | "chestGirthCm"> };

/** 준비한 체형의 몸 둘레. 그 체형에 입혀 둔 옷마다 함께 적혀 있다. 재는 높이가 옷마다 조금 달라서 가운데 값을 쓴다. */
export function girthsOf(items: Items, bodyId: string): Girths {
  const worn = Object.entries(items).filter(([name]) => name.startsWith(`${bodyId}/`));
  return Object.fromEntries((["waist", "hip", "chest"] as const).flatMap((part) => {
    const all = worn.map(([, item]) => item?.fit?.[part]?.body).filter((cm) => typeof cm === "number").toSorted((a, b) => a - b);
    return all.length > 0 ? [[part, all[Math.floor(all.length / 2)]]] : [];
  }));
}

/** 이 체형과 손님의 치수 차이(cm). 키를 먼저 적고, 둘레를 모르는 부위는 뺀다. */
const gapsTo = ({ heightCm, girths }: Sized, { info, body }: Guest) => {
  const mine = { waist: body.waistGirthCm, hip: body.hipGirthCm, chest: body.chestGirthCm };
  const girthGaps = (["waist", "hip", "chest"] as const).flatMap((part) => { const cm = girths[part]; return cm === undefined ? [] : [Math.abs(cm - mine[part])]; });
  return [Math.abs(heightCm - info.heightCm), ...girthGaps];
};
/** 손님과 얼마나 다른 몸인지. 아는 치수의 차이를 평균 낸다. 작을수록 비슷하다. */
export const farFrom = (body: Sized, guest: Guest) => { const gaps = gapsTo(body, guest); return gaps.reduce((sum, cm) => sum + cm, 0) / gaps.length; };

/** 키나 아는 둘레 가운데 하나라도 차이가 이보다 크면 "비슷한 체형"이라고 하지 않는다. 임시 값 (cm) */
export const SIMILAR_CM = 5;
export const isNear = (body: Sized, guest: Guest) => gapsTo(body, guest).every((cm) => cm <= SIMILAR_CM);
