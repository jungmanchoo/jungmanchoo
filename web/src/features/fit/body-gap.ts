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

/** 둘레를 모르는 부위는 이만큼 다르다고 본다. 빼고 재면 둘레를 모르는 체형이 아는 체형보다 비슷하다고 나온다. 임시 값 (cm) */
const UNKNOWN_CM = 10;
/** 이 체형과 손님의 치수 차이(cm). 키와 세 둘레를 따로 답한다. */
const gapsTo = ({ heightCm, girths }: Sized, { info, body }: Guest) => {
  const mine = { waist: body.waistGirthCm, hip: body.hipGirthCm, chest: body.chestGirthCm };
  return { height: Math.abs(heightCm - info.heightCm), girths: (["waist", "hip", "chest"] as const).map((part) => { const cm = girths[part]; return cm === undefined ? UNKNOWN_CM : Math.abs(cm - mine[part]); }) };
};
/** 손님과 얼마나 다른 몸인지. 작을수록 비슷하다. 키를 세 둘레의 평균과 똑같이 무겁게 본다. 그러지 않으면 둘레 셋이 키 하나를 이겨 키가 15cm 다른 몸도 고른다. */
export const farFrom = (body: Sized, guest: Guest) => { const { height, girths } = gapsTo(body, guest); return (height + girths.reduce((sum, cm) => sum + cm, 0) / girths.length) / 2; };

/** 키나 둘레 가운데 하나라도 차이가 이보다 크거나 둘레를 모르면 "비슷한 체형"이라고 하지 않는다. 임시 값 (cm) */
export const SIMILAR_CM = 5;
export const isNear = (body: Sized, guest: Guest) => { const { height, girths } = gapsTo(body, guest); return [height, ...girths].every((cm) => cm <= SIMILAR_CM); };
