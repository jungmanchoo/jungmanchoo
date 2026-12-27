import { Logger } from "@nestjs/common";
import { isRecord } from "./contract.js";
import type { Env } from "./env.js";
import { type Body, type BodyPart, bodyParts, type BodyProfile, type FitPreference } from "./garment.js";
import { exampleShoppers } from "./shopper-examples.js";

export type Shopper =
  | { kind: "member"; id: string; personalized: boolean; taste: Taste | null; sex: "male" | "female" | null; bodyProfile: BodyProfile | null }
  | { kind: "guest" }
  /** 쇼핑몰 서버가 답하지 않아 누구인지 모르는 손님. "로그인해 주세요"라고 말하면 안 된다. */
  | { kind: "unknown" };
export type Taste = "neat" | "easy" | "bold";

const WAIT_MS = 3_000;
const tastes: Taste[] = ["neat", "easy", "bold"];
const preferences: FitPreference[] = ["snug", "relaxed", "oversized"];
const logger = new Logger("Shopper");

/** 누가 입을지 말하지 않았을 때 찾을 대상. 맞춤 추천을 끈 손님의 성별은 쓰지 않는다. */
export const wearerOf = (shopper: Shopper) =>
  shopper.kind === "member" && shopper.personalized && shopper.sex ? (shopper.sex === "male" ? "남성" : "여성") : undefined;

/** 받은 쿠키를 쇼핑몰 서버에만 그대로 넘겨 누구인지 묻는다. 쿠키는 다른 곳에 보내거나 로그에 남기지 않는다. */
export async function findShopper(source: Env["shopper"], cookie: string | undefined, signal: AbortSignal): Promise<Shopper> {
  if ("example" in source) return readShopper(exampleShoppers[source.example]);
  if (!cookie) return { kind: "guest" };
  try {
    const response = await fetch(`${source.shopApiUrl}/me`, { headers: { cookie }, redirect: "error", signal: AbortSignal.any([signal, AbortSignal.timeout(WAIT_MS)]) });
    return readShopper({ status: response.status, body: response.ok ? await response.json() : null });
  } catch (error) {
    signal.throwIfAborted();
    logger.error(`손님을 확인하지 못함: ${error instanceof Error ? error.message : "알 수 없는 오류"}`);
    return { kind: "unknown" };
  }
}

export function readShopper({ status, body }: { status: number; body: unknown }): Shopper {
  if (status === 401) return { kind: "guest" };
  if (status !== 200) throw new Error(`GET /me가 ${status}를 답함`);
  if (!isRecord(body) || typeof body.id !== "string" || body.id === "" || typeof body.personalized !== "boolean") throw new Error("GET /me의 id나 personalized가 약속과 다름");
  const profile = body.bodyProfile;
  const sex = isRecord(profile) && isRecord(profile.info) ? profile.info.sex : null;
  return {
    kind: "member",
    id: body.id,
    personalized: body.personalized,
    taste: tastes.find((one) => one === body.taste) ?? null,
    sex: sex === "male" || sex === "female" ? sex : null,
    bodyProfile: profile === null || profile === undefined ? null : readBodyProfile(profile),
  };
}

function readBodyProfile(profile: unknown): BodyProfile {
  if (!isRecord(profile) || !isRecord(profile.body)) throw new Error("GET /me의 bodyProfile이 약속과 다름");
  const body = Object.fromEntries(bodyParts.map((part) => {
    const cm = (profile.body as Record<string, unknown>)[part];
    // 사람 몸에서 나올 수 없는 값으로 사이즈를 말하느니 치수를 못 불러왔다고 하는 편이 낫다.
    if (typeof cm !== "number" || !(cm >= 15 && cm <= 250)) throw new Error(`GET /me의 ${part}가 치수가 아님`);
    return [part, cm];
  })) as Body;
  const preference = preferences.find((one) => one === profile.preference);
  if (!preference || !Array.isArray(profile.measuredParts)) throw new Error("GET /me의 preference나 measuredParts가 약속과 다름");
  return { body, preference, measuredParts: bodyParts.filter((part): part is BodyPart => (profile.measuredParts as unknown[]).includes(part)) };
}
