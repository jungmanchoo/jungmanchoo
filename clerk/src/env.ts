import { isRecord } from "./contract.js";
import { exampleShoppers, type ExampleShopper } from "./shopper-examples.js";

export type ChatSettings = { baseUrl: string; apiKey: string; model: string; visionModel: string; extraBody: Record<string, unknown> };
export type EmbedSettings = { baseUrl: string; apiKey: string; model: string };
export type Env = {
  port: number;
  webOrigin: string;
  databaseUrl: string;
  chat: ChatSettings;
  /** 없으면 뜻으로 찾기를 빼고 낱말로만 찾는다. */
  embed: EmbedSettings | null;
  /** 쇼핑몰 서버 주소나, 그 서버가 생기기 전에 쓰는 예시 손님 */
  shopper: { shopApiUrl: string } | { example: ExampleShopper };
  /** 손님 사진을 받아 올 수 있는 주소. 비어 있으면 사진을 받지 않는다. */
  imageOrigins: string[];
};

/** 서버를 켤 때 한 번 읽는 설정. 값이 틀리면 서버를 켜지 않고 어느 값이 틀렸는지 알린다. */
export function readEnv(env: NodeJS.ProcessEnv): Env {
  const port = Number(env.PORT || 4100);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error(`PORT는 1부터 65535까지의 정수여야 합니다: ${env.PORT}`);

  const example = env.EXAMPLE_SHOPPER || "";
  if (!!env.SHOP_API_URL === !!example) throw new Error("SHOP_API_URL과 EXAMPLE_SHOPPER 가운데 하나만 적어야 합니다.");
  if (example && !Object.hasOwn(exampleShoppers, example)) throw new Error(`EXAMPLE_SHOPPER는 ${Object.keys(exampleShoppers).join(", ")} 가운데 하나여야 합니다: ${example}`);
  if (example && env.NODE_ENV === "production") throw new Error("EXAMPLE_SHOPPER는 실제 서비스에서 쓸 수 없습니다. SHOP_API_URL을 적어야 합니다.");

  const model = required(env, "LLM_MODEL");
  return {
    port,
    webOrigin: origin("WEB_ORIGIN", env.WEB_ORIGIN || "http://localhost:3000"),
    ...readDataEnv(env),
    chat: { baseUrl: url(env, "LLM_BASE_URL"), apiKey: required(env, "LLM_API_KEY"), model, visionModel: env.VISION_MODEL || model, extraBody: jsonObject(env, "LLM_EXTRA_BODY") },
    shopper: example ? { example: example as ExampleShopper } : { shopApiUrl: origin("SHOP_API_URL", env.SHOP_API_URL!) },
    imageOrigins: (env.IMAGE_ORIGINS || "").split(",").map((one) => one.trim()).filter(Boolean).map((one) => origin("IMAGE_ORIGINS", one)),
  };
}

/** 옷을 DB에 넣는 명령은 이 값만 있으면 된다. */
export function readDataEnv(env: NodeJS.ProcessEnv): Pick<Env, "databaseUrl" | "embed"> {
  return {
    databaseUrl: required(env, "DATABASE_URL"),
    embed: env.EMBED_API_KEY ? { baseUrl: url(env, "EMBED_BASE_URL"), apiKey: env.EMBED_API_KEY, model: required(env, "EMBED_MODEL") } : null,
  };
}

function required(env: NodeJS.ProcessEnv, name: string): string {
  const value = env[name]?.trim();
  if (!value) throw new Error(`${name}이 비어 있습니다. .env에 적어야 합니다.`);
  return value;
}
function origin(name: string, value: string): string {
  if (!URL.canParse(value) || new URL(value).origin !== value) throw new Error(`${name}은 http://localhost:3000처럼 끝에 / 없이 적어야 합니다: ${value}`);
  return value;
}
function url(env: NodeJS.ProcessEnv, name: string): string {
  const value = required(env, name);
  if (!URL.canParse(value) || !/^https?:$/.test(new URL(value).protocol)) throw new Error(`${name}은 https://로 시작하는 주소여야 합니다: ${value}`);
  return value;
}
function jsonObject(env: NodeJS.ProcessEnv, name: string): Record<string, unknown> {
  if (!env[name]) return {};
  try {
    const value: unknown = JSON.parse(env[name]);
    if (isRecord(value)) return value;
  } catch { /* 아래에서 함께 알린다 */ }
  throw new Error(`${name}은 {"reasoning_effort":"none"} 같은 JSON이어야 합니다.`);
}
