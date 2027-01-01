import { HttpException, Logger } from "@nestjs/common";
import { z } from "zod";
import { changeAlone } from "../cart/cart.js";
import type { Db } from "../db.js";
import type { Env } from "../env.js";
import { type BodyProfile, type BodyProfileInput, outlineSchema, partNames, toBodyProfile } from "./body.js";
import { withBody } from "./me.js";

const photoString = z.string("사진을 보내 주세요.").min(1, "사진을 보내 주세요.");
export const photoSchema = z.object({ front: photoString, side: photoString });
export type PhotoInput = z.infer<typeof photoSchema>;

const photoPartSchema = z.enum(["shoulderCm", "chestGirthCm", "waistGirthCm", "hipGirthCm", "inseamCm", "armLengthCm", "thighGirthCm"]);

// DB가 받는 범위와 같다. 벗어난 값을 넣으면 DB 오류에 치수가 담겨 로그에 남는다.
const cm = z.number().gt(0).lt(300);
const measureResultSchema = z.object({
  body: z.object({
    shoulderCm: cm,
    chestGirthCm: cm,
    waistGirthCm: cm,
    hipGirthCm: cm,
    // 껄룩이 서버(clerk/src/shopper.ts)가 읽는 범위
    inseamCm: z.number().min(15).max(250).nullable(),
    armLengthCm: cm.nullable().optional(),
    thighGirthCm: cm.nullable().optional(),
  }),
  outline: outlineSchema.nullable().optional(),
  photoParts: z.array(photoPartSchema),
}).superRefine(({ body, photoParts }, context) => {
  for (const part of photoParts) {
    if (body[part] === null || body[part] === undefined) context.addIssue({ code: "custom", path: ["body", part], message: "photoParts에 있는 부위의 값이 없어요." });
  }
});

const errorSchema = z.object({
  code: z.string(),
  message: z.string(),
  details: z.unknown().optional(),
});

const MAX_WAITING = 5;
let waiting = 0;

const unavailable = () => new HttpException({ code: "BODY_SERVER_UNAVAILABLE", message: "지금은 사진을 잴 수 없어요." }, 503);
const logger = new Logger("BodyPhotos");

async function measure(env: Env, info: BodyProfileInput["info"], front: string, side: string) {
  if (waiting >= MAX_WAITING) throw new HttpException({ code: "TOO_MANY_REQUESTS", message: "지금 사진을 재는 분이 많아요. 잠시 뒤에 다시 해 주세요." }, 429);
  waiting++;
  try {
    let response: Response;
    try {
      response = await fetch(`${env.bodyServerUrl}/measure`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ info, front, side }),
        // 그래픽카드 없는 서버에서는 한 명에 19초이고, 겹치면 앞 사람이 끝날 때까지 기다린다.
        signal: AbortSignal.timeout(60_000),
      });
    } catch {
      // 사진과 그 내용은 오류에 남기지 않는다.
      logger.warn("unreachable");
      throw unavailable();
    }
    const isBodyError = response.status === 400 || response.status === 413 || response.status === 422;
    if (response.status !== 200 && !isBodyError) {
      await response.body?.cancel().catch(() => {});
      logger.warn("bad_status");
      throw unavailable();
    }
    const given: unknown = await response.json().catch(() => null);
    if (isBodyError) {
      const parsed = errorSchema.safeParse(given);
      if (parsed.success) throw new HttpException(parsed.data, response.status);
      logger.warn("bad_shape");
      throw unavailable();
    }
    const parsed = measureResultSchema.safeParse(given);
    if (!parsed.success) {
      logger.warn("bad_shape");
      throw unavailable();
    }
    return parsed.data;
  } finally {
    waiting--;
  }
}

/** docs/api.md 2번의 POST /me/body/photos */
export async function savePhotos(db: Db, env: Env, userId: string, { front, side }: PhotoInput): Promise<BodyProfile> {
  const profile = await db.bodyProfile.findUnique({ where: { userId } });
  if (!profile) throw new HttpException({ code: "BODY_REQUIRED", message: "키와 몸무게를 먼저 저장해 주세요." }, 409);
  const info: BodyProfileInput["info"] = { sex: profile.sex, heightCm: profile.heightCm, weightKg: profile.weightKg, age: profile.age };
  const result = await measure(env, info, front, side);
  if (result.photoParts.length === 0) {
    throw new HttpException({ code: "PHOTO_NOT_RELIABLE", message: "사진으로 치수를 재기 어려워요. 자세를 확인하고 다시 찍어 주세요.", details: { view: null } }, 422);
  }
  return changeAlone(db, { userId }, async (tx) => {
    // 재는 동안 키나 몸무게를 고쳤으면 옛 값으로 잰 치수라서 저장하지 않는다.
    if (!(await tx.bodyProfile.findFirst({ where: { userId, ...info } }))) {
      throw new HttpException({ code: "BODY_PROFILE_CHANGED", message: "재는 동안 키나 몸무게가 바뀌었어요. 사진을 다시 보내 주세요." }, 409);
    }
    const now = new Date();
    const photoParts = new Set(result.photoParts);
    for (const part of new Set(result.photoParts.filter((part): part is keyof typeof partNames => part in partNames))) {
      const value = result.body[part]!;
      await tx.bodyMeasurement.upsert({
        where: { userId_part_source: { userId, part: partNames[part], source: "photo" } },
        create: { userId, part: partNames[part], source: "photo", cm: value, measuredAt: now },
        update: { cm: value, measuredAt: now },
      });
    }
    const photoOnly = {
      info,
      armLengthCm: photoParts.has("armLengthCm") ? result.body.armLengthCm ?? null : null,
      thighGirthCm: photoParts.has("thighGirthCm") ? result.body.thighGirthCm ?? null : null,
      outline: result.outline ?? null,
    };
    await tx.bodyProfile.update({ where: { userId }, data: { updatedAt: now, photoOnly } });
    const { bodyProfile, measurements } = await tx.user.findUniqueOrThrow({ where: { id: userId }, include: withBody });
    return toBodyProfile(bodyProfile!, measurements);
  });
}
