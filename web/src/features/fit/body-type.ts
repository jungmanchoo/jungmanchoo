import type { Body, Sex } from "./body";

/** 체형 이름. 막대의 왼쪽부터 이 순서로 놓는다. */
export const bodyTypes = ["A", "X", "H", "O", "V"] as const;
export type BodyType = (typeof bodyTypes)[number];

/** 대표 체형의 가슴, 허리, 엉덩이 둘레(cm). 3D로 보여 주는 대표 체형 10개와 같은 값이다. */
const representatives: Record<Sex, Record<BodyType, readonly [number, number, number]>> = {
  female: { X: [88, 66, 91], V: [96, 74, 87], O: [98, 97, 99], A: [80, 70, 98], H: [84, 73, 89] },
  male: { X: [100, 73, 98], V: [108, 84, 95], O: [106, 104, 104], A: [92, 84, 103], H: [98, 84, 97] },
};

export type BodyTypeFit = {
  /** 막대의 왼쪽 체형 */
  left: BodyType;
  /** 막대의 오른쪽 체형 */
  right: BodyType;
  /** 더 가까운 체형 */
  nearest: BodyType;
  /** 0이면 왼쪽, 1이면 오른쪽 */
  position: number;
};

/** 가슴과 허리를 엉덩이로 나눈 두 비율의 직선거리로 가까운 두 체형을 찾는다. */
export function bodyTypeOf(sex: Sex, body: Pick<Body, "chestGirthCm" | "waistGirthCm" | "hipGirthCm">): BodyTypeFit {
  const targetChest = body.chestGirthCm / body.hipGirthCm;
  const targetWaist = body.waistGirthCm / body.hipGirthCm;
  const near = bodyTypes.map((type) => {
    const [chest, waist, hip] = representatives[sex][type];
    return { type, distance: Math.hypot(targetChest - chest / hip, targetWaist - waist / hip) };
  }).sort((a, b) => a.distance - b.distance).slice(0, 2);
  const [first, second] = near;
  const [left, right] = bodyTypes.indexOf(first.type) < bodyTypes.indexOf(second.type) ? [first, second] : [second, first];
  return {
    left: left.type,
    right: right.type,
    nearest: first.type,
    position: left.distance / (left.distance + right.distance),
  };
}
