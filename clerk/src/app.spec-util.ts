import { readFileSync } from "node:fs";
import { createServer, type IncomingHttpHeaders, type RequestListener, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import type { NestExpressApplication } from "@nestjs/platform-express";
import { createApp } from "./app.module.js";
import type { ClerkEvent } from "./contract.js";
import type { Db } from "./db.js";
import type { Garment } from "./garment.js";
import { load } from "./garments/load.js";
import type { Answer, Message } from "./llm.js";
import { exampleShoppers } from "./shopper-examples.js";

/* 가짜 AI, 가짜 쇼핑몰 서버, 메모리 속 PostgreSQL로 서버 전체를 켠다. */

export const samples = JSON.parse(readFileSync(new URL("../data/samples.json", import.meta.url), "utf8")) as Garment[];
/** 후기가 없는 가짜 옷 저장소에 붙인다. */
export const noReviews = { reviewsOf: async () => null, reviewed: async () => new Map() };
export const garment = (id: string) => samples.find((one) => one.id === id)!;

async function sampleDb(): Promise<PGlite> {
  const db = await PGlite.create({ extensions: { vector } });
  await load(db as Db, null, samples);
  return db;
}

let calls = 0;
export const calling = (...asked: [name: string, args: unknown][]): Answer => ({
  role: "assistant", content: null, refusal: null,
  tool_calls: asked.map(([name, args]) => ({ id: `call-${++calls}`, type: "function", function: { name, arguments: typeof args === "string" ? args : JSON.stringify(args) } })),
});
export const saying = (content: string): Answer => ({ role: "assistant", content, refusal: null });

export async function serve(listener: RequestListener): Promise<{ origin: string; server: Server }> {
  const server = createServer(listener);
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  return { origin: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, server };
}

type Step = Answer | Error | ((messages: Message[], signal: AbortSignal) => Promise<Answer>);

export async function startClerk() {
  const memory = await sampleDb();
  /** GET /products/:id의 답과 받은 부름 */
  const products = { answer: ((_, response) => { response.writeHead(404).end(); }) as RequestListener, asked: [] as { url: string; headers: IncomingHttpHeaders }[] };
  /** GET /me/memories의 답과 받은 쿠키. 주소가 생기기 전처럼 404를 답해 둔다. */
  const memories = { answer: ((_, response) => { response.writeHead(404).end(); }) as RequestListener, asked: [] as (string | undefined)[] };
  /** GET /cart의 답과 받은 머리글 */
  const cart = { answer: ((_, response) => { response.writeHead(404).end(); }) as RequestListener, asked: [] as IncomingHttpHeaders[] };
  /** GET /me의 답을 쿠키로 고른다. */
  const shop = await serve((request, response) => {
    const { url = "", headers } = request;
    if (url === "/cart") { cart.asked.push(headers); cart.answer(request, response); return; }
    if (url === "/me/memories") { memories.asked.push(headers.cookie); memories.answer(request, response); return; }
    if (url.startsWith("/products/")) { products.asked.push({ url, headers }); products.answer(request, response); return; }
    const who = headers.cookie?.match(/who=(\w+)/)?.[1] ?? "";
    const { status, body } = who === "down" ? { status: 500, body: {} }
      : who === "private" ? { status: 200, body: { ...exampleShoppers.body.body, id: "private", personalized: false } }
      : who === "large" ? { status: 200, body: { ...exampleShoppers.body.body, id: "large", bodyProfile: { ...exampleShoppers.body.body.bodyProfile, body: { ...exampleShoppers.body.body.bodyProfile.body, waistGirthCm: 90, hipGirthCm: 104 } } } }
      : who === "other" ? { status: 200, body: { ...exampleShoppers.body.body, id: "other" } }
      : exampleShoppers[who as keyof typeof exampleShoppers] ?? exampleShoppers.guest;
    response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
  });
  const state = {
    /** AI가 차례로 할 답 */
    script: [] as Step[],
    /** AI가 받은 글 */
    heard: [] as Message[][],
    seeing: "검정 슬랙스" as string | Error,
    dbIsDown: false,
  };
  const db: Db = { query: async (sql, values) => { if (state.dbIsDown) throw new Error("DB가 꺼진 척"); return memory.query(sql, values as unknown[]); } };
  const imageOrigins: string[] = [];
  const app: NestExpressApplication = await createApp({ webOrigin: "http://localhost:3000", shopper: { shopApiUrl: shop.origin }, imageOrigins }, {
    db, embed: null,
    ai: {
      chat: async (messages, _, signal) => {
        state.heard.push(structuredClone(messages));
        const step = state.script.shift();
        if (!step) throw new Error("AI가 할 답을 정하지 않음");
        if (step instanceof Error) throw step;
        return typeof step === "function" ? step(messages, signal) : step;
      },
      see: async () => { if (state.seeing instanceof Error) throw state.seeing; return state.seeing; },
    },
  }, { logger: false });
  await app.listen(0, "127.0.0.1");
  const url = `${await app.getUrl()}/clerk/messages`;

  const send = (body: unknown, { who = "body", signal }: { who?: string; signal?: AbortSignal } = {}) =>
    fetch(url, { method: "POST", headers: { "content-type": "application/json", cookie: `who=${who}` }, body: JSON.stringify(body), signal });
  /** 말을 걸고 답이 끝날 때까지 받은 이벤트 */
  const talk = async (text: string, { page = {}, imageUrls = [], conversationId = crypto.randomUUID(), who }: { page?: object; imageUrls?: string[]; conversationId?: string; who?: string } = {}) => {
    const response = await send({ conversationId, text, imageUrls, page: { path: "/", visibleProductIds: [], ...page } }, { who });
    return readEvents(await response.text());
  };
  const stop = async () => { await app.close(); shop.server.closeAllConnections(); shop.server.close(); await memory.close(); };
  return { state, memory, products, cart, memories, imageOrigins, url, shopOrigin: shop.origin, send, talk, stop };
}

/** AI가 들은 말. 도구를 부른 번호는 무작위라 우연히 "176"이 들어갈 수 있어서 뺀다. 손님 번호는 글 안에 있으므로 그대로 남는다. */
export const heardText = (heard: unknown) => JSON.stringify(heard).replace(/"(?:tool_call_)?id":"[0-9a-f-]{36}"/g, "");

export const readEvents = (stream: string): ClerkEvent[] => stream.split("\n\n").filter(Boolean).map((part) => JSON.parse(part.replace(/^data: /, "")));
export const typesOf = (events: ClerkEvent[]) => events.map(({ type }) => type);
export const saidIn = (events: ClerkEvent[]) => events.flatMap((event) => (event.type === "say" ? [event.text] : []));
export const shownIn = (events: ClerkEvent[]) => events.flatMap((event) => (event.type === "products" ? event.productIds : []));
