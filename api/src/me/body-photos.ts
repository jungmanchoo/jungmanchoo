import type { ServerResponse } from "node:http";
import { HttpException, Logger } from "@nestjs/common";
import { z } from "zod";
import { changeAlone } from "../cart/cart.js";
import type { Db } from "../db.js";
import type { Env } from "../env.js";
import { describe, type ErrorBody } from "../error.filter.js";
import { type BodyProfile, type BodyProfileInput, limbWidthsSchema, outlineSchema, partNames, toBodyProfile } from "./body.js";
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
  limbWidths: limbWidthsSchema.nullable().optional(),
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

/** 재는 사람까지 줄에 서는 사람 수 */
const MAX_LINE = 20;
/** 줄에 둔 사진의 글자 수. 사진을 메모리에 두는데 이 서버의 메모리 한도가 300MB다. */
const MAX_LINE_CHARS = 40_000_000;
/** 다 잴 때까지 답하지 않는 주소가 설 수 있는 자리. 네 번째는 100초쯤 걸려서 CloudFront가 90초에 먼저 끊는다. */
const MAX_HELD = 3;
/** 이만큼 상태를 묻지 않으면 떠난 것으로 본다. 가려진 탭은 1분에 한 번만 물을 수도 있다. */
const LEFT_MS = 120_000;
const KEEP_RESULT_MS = 600_000;

/** docs/api.md 2번의 PhotoQueue */
export type PhotoQueue =
  | { status: "none" }
  | { status: "waiting" | "measuring"; ahead: number; secondsLeft: number }
  | { status: "done" }
  | { status: "failed"; error: ErrorBody };

type Turn = {
  userId: string;
  /** 재고 저장한 뒤 기록에 남길 결과를 준다. 오류를 던지지 않아야 한다. */
  run: () => Promise<string>;
  chars: number;
  /** 줄에 설 때 앞에 있던 사람 수와 그때 */
  ahead: number;
  enteredAt: number;
  /** 마지막으로 상태를 물은 때. 다 잴 때까지 답을 기다리는 요청이면 없다. */
  seenAt?: number;
};

// shortcut: 줄은 이 서버의 메모리에만 있다. 배포하면 사라지고, api를 여러 대 켜면 줄도 여러 개가 된다. 그때는 DB에 둔다.
/** 맨 앞이 지금 재는 사람이다. */
const line: Turn[] = [];
const results = new Map<string, { at: number; queue: PhotoQueue }>();
let startedAt = 0;
/** 바로 앞에 잰 사람이 걸린 시간. 켠 뒤 처음에는 팀 서버에서 잰 값을 쓴다. */
let usualMs = 25_000;

const unavailable = () => new HttpException({ code: "BODY_SERVER_UNAVAILABLE", message: "지금은 사진을 잴 수 없어요." }, 503);
const bodyRequired = () => new HttpException({ code: "BODY_REQUIRED", message: "키와 몸무게를 먼저 저장해 주세요." }, 409);
const logger = new Logger("BodyPhotos");

async function measure(env: Env, info: BodyProfileInput["info"], front: string, side: string) {
  const sentAt = Date.now();
  let response: Response;
  try {
    response = await fetch(`${env.bodyServerUrl}/measure`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ info, front, side }),
      // 팀 서버에서 한 명에 25초쯤 걸린다. 차례가 된 뒤에 보내므로 기다린 시간은 들지 않는다.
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
  usualMs = Date.now() - sentAt;
  return parsed.data;
}

async function savePhotos(db: Db, env: Env, userId: string, { front, side }: PhotoInput): Promise<BodyProfile> {
  const profile = await db.bodyProfile.findUnique({ where: { userId } });
  if (!profile) throw bodyRequired();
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
      limbWidths: result.limbWidths ?? null,
    };
    await tx.bodyProfile.update({ where: { userId }, data: { updatedAt: now, photoOnly } });
    const { bodyProfile, measurements } = await tx.user.findUniqueOrThrow({ where: { id: userId }, include: withBody });
    return toBodyProfile(bodyProfile!, measurements);
  });
}

/** 행동 데이터와 이어 볼 기록. 사진, 치수, 오류의 문구는 넣지 않는다. 모양은 docs/specs/body-photo-queue.md에 있다. */
function record({ userId, ahead, enteredAt }: Pick<Turn, "userId" | "ahead" | "enteredAt">, result: string, started?: number) {
  const now = Date.now();
  logger.log(`photo ${JSON.stringify({ userId, result, ahead, waitMs: (started ?? now) - enteredAt, measureMs: started === undefined ? null : now - started })}`);
}

/** 기다리던 사람을 줄에서 뺀다. 재고 있는 맨 앞은 체형 서버가 멈출 수 없어 그대로 둔다. */
function leave(turn: Turn) {
  const at = line.indexOf(turn);
  if (at < 1) return;
  line.splice(at, 1);
  record(turn, "LEFT");
}

/** 한동안 묻지 않은 사람을 줄에서 뺀다. */
function dropLeft() {
  const now = Date.now();
  for (let i = line.length - 1; i > 0; i--) {
    const turn = line[i]!;
    if (turn.seenAt !== undefined && now - turn.seenAt > LEFT_MS) leave(turn);
  }
  for (const [userId, { at }] of results) if (now - at > KEEP_RESULT_MS) results.delete(userId);
}

async function work() {
  while (line[0]) {
    startedAt = Date.now();
    record(line[0], await line[0].run(), startedAt);
    dropLeft();
    line.shift();
  }
}

/** 줄 끝에 선다. 한 사람은 한 번만 선다. */
function enter(given: Omit<Turn, "ahead" | "enteredAt">, maxLine: number) {
  dropLeft();
  if (line.some(({ userId }) => userId === given.userId)) {
    throw new HttpException({ code: "PHOTO_IN_QUEUE", message: "먼저 보낸 사진을 재고 있어요. 끝난 뒤에 다시 보내 주세요." }, 409);
  }
  const turn: Turn = { ...given, ahead: line.length, enteredAt: Date.now() };
  const chars = line.reduce((sum, each) => sum + each.chars, turn.chars);
  if (line.length >= maxLine || chars > MAX_LINE_CHARS) {
    record(turn, "TOO_MANY_REQUESTS");
    throw new HttpException({ code: "TOO_MANY_REQUESTS", message: "지금 사진을 재는 분이 많아요. 잠시 뒤에 다시 해 주세요." }, 429);
  }
  line.push(turn);
  if (line.length === 1) void work();
  return turn;
}

/** 체형이 없는 사람이 줄을 다 기다린 뒤에야 알게 되지 않도록 먼저 본다. */
async function needBody(db: Db, userId: string) {
  if (!(await db.bodyProfile.findUnique({ where: { userId }, select: { userId: true } }))) throw bodyRequired();
}

const charsOf = ({ front, side }: PhotoInput) => front.length + side.length;

/** docs/api.md 2번의 POST /me/body/photos. 차례를 기다려 다 잰 뒤에 답한다. 기다리다 연결이 끊기면 줄에서 뺀다. */
export async function savePhotosInTurn(db: Db, env: Env, userId: string, photos: PhotoInput, response: ServerResponse): Promise<BodyProfile> {
  await needBody(db, userId);
  return new Promise((resolve, reject) => {
    const run = () => savePhotos(db, env, userId, photos).then((profile) => {
      resolve(profile);
      return "DONE";
    }, (error: unknown) => {
      reject(error);
      return describe(error).body.code;
    });
    const turn = enter({ userId, run, chars: charsOf(photos) }, MAX_HELD);
    // 줄에 서기 전에 이미 끊겼으면 close가 다시 오지 않는다.
    if (response.destroyed) leave(turn);
    else response.once("close", () => leave(turn));
  });
}

/** docs/api.md 2번의 POST /me/body/photos/queue */
export async function queuePhotos(db: Db, env: Env, userId: string, photos: PhotoInput): Promise<PhotoQueue> {
  await needBody(db, userId);
  const finish = (queue: PhotoQueue) => void results.set(userId, { at: Date.now(), queue });
  const run = () => savePhotos(db, env, userId, photos).then(() => {
    finish({ status: "done" });
    return "DONE";
  }, (error: unknown) => {
    const { status, body } = describe(error);
    // 503의 까닭은 measure가 이미 남겼다.
    if (status >= 500 && !(error instanceof HttpException)) logger.error(error instanceof Error ? error.stack : error);
    finish({ status: "failed", error: body });
    return body.code;
  });
  enter({ userId, run, chars: charsOf(photos), seenAt: Date.now() }, MAX_LINE);
  results.delete(userId);
  return readQueue(userId);
}

/** docs/api.md 2번의 GET /me/body/photos/queue. 물을 때마다 아직 기다린다고 적어 둔다. */
export function readQueue(userId: string): PhotoQueue {
  dropLeft();
  const ahead = line.findIndex((turn) => turn.userId === userId && turn.seenAt !== undefined);
  if (ahead < 0) return results.get(userId)?.queue ?? { status: "none" };
  const now = Date.now();
  line[ahead]!.seenAt = now;
  const secondsLeft = Math.max(1, Math.ceil(((ahead + 1) * usualMs - (now - startedAt)) / 1000));
  return { status: ahead === 0 ? "measuring" : "waiting", ahead, secondsLeft };
}
