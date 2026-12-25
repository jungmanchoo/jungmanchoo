import { z } from "zod";
import type { Connection } from "../db.js";
import type { BodyMeasurement, BodyProfile as SavedProfile } from "../generated/prisma/client.js";
import { FitPreference, Sex } from "../generated/prisma/enums.js";

/** docs/api.md의 이름과 DB의 이름 */
export const partNames = { shoulderCm: "shoulder", chestGirthCm: "chest_girth", waistGirthCm: "waist_girth", hipGirthCm: "hip_girth", inseamCm: "inseam" } as const;
type BodyPart = keyof typeof partNames;
const parts = Object.keys(partNames) as BodyPart[];

const cm = z.number("숫자로 적어 주세요.");
// 가입 화면이 받는 범위와 같다.
const info = z.object({
  sex: z.enum(Sex, "성별은 female, male 중 하나예요."),
  heightCm: z.number("키를 적어 주세요.").min(130, "키는 130부터 210까지예요.").max(210, "키는 130부터 210까지예요."),
  weightKg: z.number("몸무게를 적어 주세요.").min(30, "몸무게는 30부터 180까지예요.").max(180, "몸무게는 30부터 180까지예요."),
  age: z.int("나이는 정수예요.").min(14, "나이는 14부터 100까지예요.").max(100, "나이는 14부터 100까지예요."),
});
export const bodySchema = z.object({
  info,
  body: z.object({ heightCm: cm, shoulderCm: cm, chestGirthCm: cm, waistGirthCm: cm, hipGirthCm: cm, inseamCm: cm }),
  measuredParts: z.array(z.enum(parts, "직접 잰 부위의 이름이 아니에요.")),
  preference: z.enum(FitPreference, "preference는 snug, relaxed, oversized 중 하나예요."),
}).superRefine(({ body, measuredParts }, context) => {
  // 직접 재지 않은 부위의 숫자는 쓰지 않으므로 범위를 보지 않는다.
  // 껄룩이 서버(clerk/src/shopper.ts)는 이 범위를 벗어난 치수를 읽지 못한다.
  for (const part of new Set(measuredParts)) {
    if (body[part] < 15 || body[part] > 250) context.addIssue({ code: "custom", path: ["body", part], message: "15부터 250까지예요." });
  }
});
export type BodyProfileInput = z.infer<typeof bodySchema>;
/** docs/api.md 2번의 BodyProfile. photoParts는 body의 값이 사진으로 잰 값인 부위 */
export type BodyProfile = BodyProfileInput & { photoParts: BodyPart[]; updatedAt: string };

/** 키와 몸무게로 짐작한 치수. 화면이 보여 준 값과 같게 web/src/features/fit/body.ts의 estimateBody와 같은 식을 쓴다. 고칠 때 함께 고친다. */
function estimate({ sex, heightCm, weightKg, age }: BodyProfileInput["info"]): Record<BodyPart, number> {
  const bmiGap = weightKg / (heightCm / 100) ** 2 - 22.6;
  const heightGap = heightCm - 176;
  const isFemale = sex === "female";
  const ageGap = Math.max(0, age - 27) * 0.08;
  return {
    shoulderCm: Math.round(45 + heightGap * 0.12 + bmiGap * 0.3 - (isFemale ? 4.5 : 0)),
    chestGirthCm: Math.round(96 + bmiGap * 2.2 + heightGap * 0.2 - (isFemale ? 5 : 0)),
    waistGirthCm: Math.round(78 + bmiGap * 2.6 + heightGap * 0.1 + ageGap - (isFemale ? 6 : 0)),
    hipGirthCm: Math.round(97 + bmiGap * 1.9 + heightGap * 0.15 + (isFemale ? 1 : 0)),
    inseamCm: Math.round(heightCm * 0.45),
  };
}

/** 직접 잰 값을 새로 적는다. 사진으로 잰 값은 info가 바뀔 때만 지운다. 짐작한 값은 식을 고치면 바로 바뀌도록 저장하지 않고 줄 때마다 계산한다. 한 손님의 저장이 겹치지 않게 changeAlone 안에서 부른다. */
export async function saveBody(tx: Connection, userId: string, { info, body, measuredParts, preference }: BodyProfileInput) {
  const profile = { ...info, preference };
  const old = await tx.bodyProfile.findUnique({ where: { userId } });
  // 사진 치수는 그때의 성별, 키, 몸무게, 나이를 함께 써서 구한 값이라, 하나라도 바뀌면 맞지 않는다.
  if (old && (Object.keys(info) as (keyof typeof info)[]).some((key) => old[key] !== info[key])) {
    await tx.bodyMeasurement.deleteMany({ where: { userId, source: "photo" } });
  }
  await tx.bodyProfile.upsert({ where: { userId }, create: { userId, ...profile }, update: profile });

  const next = [...new Set(measuredParts)].map((part) => ({ userId, part: partNames[part], source: "tape" as const, cm: body[part] }));
  // 값이 그대로인 줄은 남겨서 잰 때(measured_at)를 지킨다.
  const saved = await tx.bodyMeasurement.findMany({ where: { userId, source: "tape" } });
  const same = (a: { part: string; cm: number }, b: typeof a) => a.part === b.part && a.cm === b.cm;
  const gone = saved.filter((old) => !next.some((line) => same(old, line))).map(({ part }) => part);
  await tx.bodyMeasurement.deleteMany({ where: { userId, source: "tape", part: { in: gone } } });
  await tx.bodyMeasurement.createMany({ data: next.filter((line) => !saved.some((old) => same(old, line))) });
}

/** 부위마다 직접 잰 값, 사진으로 잰 값, 짐작한 값 순서로 먼저 있는 것을 준다. */
export function toBodyProfile({ sex, heightCm, weightKg, age, preference, updatedAt }: SavedProfile, measurements: BodyMeasurement[]): BodyProfile {
  const info = { sex, heightCm, weightKg, age };
  const find = (part: BodyPart, source: BodyMeasurement["source"]) => measurements.find((line) => line.part === partNames[part] && line.source === source)?.cm;
  const guessed = estimate(info);
  const body = Object.fromEntries(parts.map((part) => [part, find(part, "tape") ?? find(part, "photo") ?? guessed[part]])) as Record<BodyPart, number>;
  const measuredParts = parts.filter((part) => find(part, "tape") !== undefined);
  return {
    info, body: { heightCm, ...body }, measuredParts, preference,
    photoParts: parts.filter((part) => !measuredParts.includes(part) && find(part, "photo") !== undefined),
    updatedAt: updatedAt.toISOString(),
  };
}
