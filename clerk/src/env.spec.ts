import { expect, test } from "vitest";
import { readEnv } from "./env.js";

const good = { DATABASE_URL: "postgres://clerk:x@localhost:5433/clerk", EXAMPLE_SHOPPER: "body", LLM_BASE_URL: "https://api.deepinfra.com/v1/openai", LLM_API_KEY: "key", LLM_MODEL: "some/model" };

test("꼭 필요한 값만 있으면 나머지는 기본값을 쓴다", () => {
  expect(readEnv(good)).toEqual({
    port: 4100, webOrigin: "http://localhost:3000", databaseUrl: good.DATABASE_URL, embed: null, shopper: { example: "body" }, imageOrigins: [],
    chat: { baseUrl: good.LLM_BASE_URL, apiKey: "key", model: "some/model", visionModel: "some/model", extraBody: {} },
  });
});

test("AI 서비스는 .env만 바꿔 고른다", () => {
  for (const LLM_BASE_URL of ["https://api.openai.com/v1", "https://api.anthropic.com/v1/", "https://openrouter.ai/api/v1"]) {
    expect(readEnv({ ...good, LLM_BASE_URL, VISION_MODEL: "eye", LLM_EXTRA_BODY: '{"reasoning_effort":"none"}' }).chat).toEqual({ baseUrl: LLM_BASE_URL, apiKey: "key", model: "some/model", visionModel: "eye", extraBody: { reasoning_effort: "none" } });
  }
  expect(readEnv({ ...good, EMBED_API_KEY: "e", EMBED_BASE_URL: "https://api.deepinfra.com/v1/openai", EMBED_MODEL: "BAAI/bge-m3" }).embed).toEqual({ baseUrl: "https://api.deepinfra.com/v1/openai", apiKey: "e", model: "BAAI/bge-m3" });
});

test("값이 없거나 틀리면 그 이름을 알리고 켜지 않는다", () => {
  const wrong: [string, NodeJS.ProcessEnv][] = [
    ["PORT", { PORT: "abc" }], ["PORT", { PORT: "70000" }], ["WEB_ORIGIN", { WEB_ORIGIN: "http://localhost:3000/" }], ["DATABASE_URL", { DATABASE_URL: "" }],
    ["LLM_API_KEY", { LLM_API_KEY: " " }], ["LLM_MODEL", { LLM_MODEL: undefined }], ["LLM_BASE_URL", { LLM_BASE_URL: "api.openai.com" }], ["LLM_BASE_URL", { LLM_BASE_URL: "file:///etc/passwd" }],
    ["LLM_EXTRA_BODY", { LLM_EXTRA_BODY: "{oops" }], ["LLM_EXTRA_BODY", { LLM_EXTRA_BODY: "[1]" }],
    ["EMBED_BASE_URL", { EMBED_API_KEY: "e", EMBED_MODEL: "m" }], ["EMBED_MODEL", { EMBED_API_KEY: "e", EMBED_BASE_URL: "https://a.example" }],
    ["EXAMPLE_SHOPPER", { EXAMPLE_SHOPPER: "" }], ["EXAMPLE_SHOPPER", { EXAMPLE_SHOPPER: "toString" }], ["EXAMPLE_SHOPPER", { SHOP_API_URL: "http://localhost:4000" }], ["EXAMPLE_SHOPPER", { NODE_ENV: "production" }],
    ["SHOP_API_URL", { EXAMPLE_SHOPPER: "", SHOP_API_URL: "localhost:4000/me" }], ["IMAGE_ORIGINS", { IMAGE_ORIGINS: "https://img.example/photos" }],
  ];
  for (const [name, change] of wrong) expect(() => readEnv({ ...good, ...change }), `${name} ${JSON.stringify(change)}`).toThrow(name);
});

test("오류에 AI 키를 적지 않는다", () => {
  try { readEnv({ ...good, LLM_API_KEY: "sk-secret", LLM_BASE_URL: "x" }); expect.unreachable(); } catch (error) { expect(String(error)).not.toContain("sk-secret"); }
});
