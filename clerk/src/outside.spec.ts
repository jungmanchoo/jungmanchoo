import { createServer, type RequestListener, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { Logger } from "@nestjs/common";
import { afterEach, expect, test, vi } from "vitest";
import { makeChat, makeEmbed } from "./llm.js";
import { loadPhoto } from "./photo.js";
import { exampleShoppers } from "./shopper-examples.js";
import { findShopper } from "./shopper.js";

/* 서버 밖(쇼핑몰 서버, 사진, AI 서비스)과 주고받는 부분. 이 컴퓨터에 잠깐 켠 가짜 서버로 확인한다. */

const servers: Server[] = [];
async function serve(listener: RequestListener): Promise<string> {
  const server = createServer(listener);
  servers.push(server);
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}
afterEach(() => { vi.restoreAllMocks(); for (const server of servers.splice(0)) { server.closeAllConnections(); server.close(); } });
const never = new AbortController().signal;
const json = (status: number, body: unknown): RequestListener => (_, response) => response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));

const minjun = {
  kind: "member", id: "7b1f6c0e-3c52-4f7e-9a55-0d6b2f1c8e41", personalized: true, taste: "neat", sex: "male",
  bodyProfile: { body: { heightCm: 176, shoulderCm: 40, chestGirthCm: 93, waistGirthCm: 80, hipGirthCm: 95, inseamCm: 79 }, measuredParts: ["waistGirthCm"], preference: "snug" },
};

test("예시 손님 세 명을 약속한 대로 읽는다", async () => {
  expect(await findShopper({ example: "body" }, undefined, never)).toEqual(minjun);
  expect(await findShopper({ example: "noBody" }, undefined, never)).toEqual({ ...minjun, sex: null, bodyProfile: null });
  expect(await findShopper({ example: "guest" }, undefined, never)).toEqual({ kind: "guest" });
});

test("쿠키를 쇼핑몰 서버에 그대로 넘기고, 쿠키가 없으면 묻지 않는다", async () => {
  const asked: (string | undefined)[] = [];
  const shopApiUrl = await serve((request, response) => { asked.push(`${request.url} ${request.headers.cookie}`); json(200, exampleShoppers.body.body)(request, response); });
  expect(await findShopper({ shopApiUrl }, "session=abc; theme=dark", never)).toEqual(minjun);
  expect(await findShopper({ shopApiUrl }, undefined, never)).toEqual({ kind: "guest" });
  expect(asked).toEqual(["/me session=abc; theme=dark"]);
});

test("쇼핑몰 서버가 이상하게 답하면 누구인지 모른다고 하고, 쿠키를 로그나 다른 주소로 흘리지 않는다", async () => {
  const logged = vi.spyOn(Logger.prototype, "error").mockImplementation(() => {});
  const body = exampleShoppers.body.body;
  let leaked = false;
  const thief = await serve((_, response) => { leaked = true; response.end(); });
  const broken: RequestListener[] = [
    json(500, {}), json(200, []), json(200, { ...body, personalized: "yes" }), json(200, { ...body, bodyProfile: { ...body.bodyProfile, body: { ...body.bodyProfile.body, waistGirthCm: 0 } } }),
    json(200, { ...body, bodyProfile: { ...body.bodyProfile, body: { ...body.bodyProfile.body, inseamCm: "79" } } }), json(200, { ...body, bodyProfile: { ...body.bodyProfile, preference: "tight" } }),
    (_, response) => response.end("not json"), (_, response) => response.writeHead(302, { location: `${thief}/me` }).end(),
  ];
  for (const listener of broken) expect(await findShopper({ shopApiUrl: await serve(listener) }, "session=secret", never)).toEqual({ kind: "unknown" });
  expect(await findShopper({ shopApiUrl: "http://127.0.0.1:1" }, "session=secret", never)).toEqual({ kind: "unknown" });
  expect(leaked).toBe(false);
  expect(logged).toHaveBeenCalledTimes(broken.length + 1);
  expect(JSON.stringify(logged.mock.calls)).not.toContain("secret");
});

const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(20)]);

test("정해 둔 곳의 사진만 data URL로 바꾼다", async () => {
  const origin = await serve((_, response) => response.writeHead(200, { "content-type": "text/plain" }).end(png));
  expect(await loadPhoto(`${origin}/a`, [origin], never)).toBe(`data:image/png;base64,${png.toString("base64")}`);
});

test("화면이 줄여 보낸 사진은 어디에도 묻지 않고 읽고, 이름만 사진이거나 너무 크면 받지 않는다", async () => {
  const inline = (bytes: Buffer, type = "image/jpeg") => `data:${type};base64,${bytes.toString("base64")}`;
  expect(await loadPhoto(inline(png), [], never)).toBe(`data:image/png;base64,${png.toString("base64")}`);
  for (const wrong of [inline(Buffer.from("<html>")), "data:image/png;base64,", "data:image/png"]) await expect(loadPhoto(wrong, [], never), wrong).rejects.toThrow("JPG, PNG, WEBP");
  await expect(loadPhoto(inline(Buffer.from("<html>"), "text/html"), [], never)).rejects.toThrow("이 사진은 열 수 없어요");
  await expect(loadPhoto(inline(Buffer.concat([png, Buffer.alloc(6 * 1024 * 1024)])), [], never)).rejects.toThrow("너무 커요");
});

test("허락하지 않은 주소, 다른 곳으로 넘기는 주소, 사진이 아닌 파일, 너무 큰 파일은 받지 않는다", async () => {
  let opened = 0;
  const inside = await serve((_, response) => { opened++; response.end(png); });
  const origin = await serve(({ url }, response) => {
    if (url === "/moved") response.writeHead(302, { location: `${inside}/admin` }).end();
    else if (url === "/page.jpg") response.writeHead(200, { "content-type": "image/jpeg" }).end("<html>");
    else if (url === "/big") response.end(Buffer.concat([png, Buffer.alloc(6 * 1024 * 1024)]));
    else response.writeHead(404).end();
  });
  const refuse = async (address: string, origins: string[], message: string) => expect(loadPhoto(address, origins, never), address).rejects.toThrow(message);
  await refuse(`${inside}/admin`, [origin], "이 사진은 열 수 없어요");
  await refuse(`${origin}/a`, [], "이 사진은 열 수 없어요");
  await refuse("file:///etc/passwd", [origin], "이 사진은 열 수 없어요");
  await refuse(`${origin.replace("http://", "http://user@")}@evil.example/a`, [origin], "이 사진은 열 수 없어요");
  await refuse(`${origin}/moved`, [origin], "사진을 불러오지 못했어요");
  await refuse(`${origin}/none`, [origin], "사진을 불러오지 못했어요");
  await refuse(`${origin}/page.jpg`, [origin], "JPG, PNG, WEBP");
  await refuse(`${origin}/big`, [origin], "너무 커요");
  expect(opened).toBe(0);
});

test("AI에는 네 서비스가 모두 받는 칸만 보낸다", async () => {
  const sent: { url: string; key: string; body: Record<string, unknown> }[] = [];
  const baseUrl = await serve(async (request, response) => {
    let body = "";
    for await (const chunk of request) body += chunk;
    sent.push({ url: request.url!, key: request.headers.authorization!, body: JSON.parse(body) });
    json(200, { choices: [{ message: { role: "assistant", content: " 검정 와이드\n슬랙스 " } }] })(request, response);
  });
  const { chat, see } = makeChat({ baseUrl, apiKey: "k", model: "talk", visionModel: "eye", extraBody: { reasoning_effort: "none" } });
  const tool = { type: "function" as const, function: { name: "t", parameters: {} } };
  expect((await chat([{ role: "user", content: "안녕" }], [tool], never)).content).toBe(" 검정 와이드\n슬랙스 ");
  expect(await see(["data:image/png;base64,AA=="], never)).toBe("검정 와이드 슬랙스");
  expect(sent[0]).toEqual({ url: "/chat/completions", key: "Bearer k", body: { reasoning_effort: "none", model: "talk", messages: [{ role: "user", content: "안녕" }], tools: [tool], stream: false } });
  expect(sent[1].body).toMatchObject({ model: "eye", messages: [{ role: "system" }, { role: "user", content: [{ type: "image_url", image_url: { url: "data:image/png;base64,AA==" } }] }] });
  expect(Object.keys(sent[1].body).sort()).toEqual(["messages", "model", "reasoning_effort", "stream"]);
});

test("뜻 숫자는 보낸 순서대로 돌려주고, 개수나 크기가 다르면 오류로 본다", async () => {
  const meaning = (value: number, size = 1024) => Array.from({ length: size }, () => value);
  let data: unknown[] = [{ index: 1, embedding: meaning(2) }, { index: 0, embedding: meaning(1) }];
  const embed = makeEmbed({ baseUrl: await serve((request, response) => json(200, { data })(request, response)), apiKey: "k", model: "BAAI/bge-m3" });
  expect((await embed(["가", "나"])).map(([first]) => first)).toEqual([1, 2]);
  for (const wrong of [[{ index: 0, embedding: meaning(1) }], [{ index: 0, embedding: meaning(1) }, { index: 1, embedding: meaning(1, 768) }]]) {
    data = wrong;
    await expect(embed(["가", "나"])).rejects.toThrow("1024개씩 2줄");
  }
});

test("숫자 1,024개를 달라고 하고, Qwen3 임베딩에 손님의 말을 물을 때만 지시문을 붙인다", async () => {
  const sent: { dimensions: number; input: string[] }[] = [];
  const baseUrl = await serve((request, response) => {
    let body = "";
    request.on("data", (part) => { body += part; }).on("end", () => { sent.push(JSON.parse(body)); json(200, { data: [{ index: 0, embedding: new Array(1024).fill(0) }] })(request, response); });
  });
  const qwen = makeEmbed({ baseUrl, apiKey: "k", model: "Qwen/Qwen3-Embedding-8B" });
  await qwen(["검정 슬랙스"]);
  await qwen(["면접 바지"], never, true);
  await makeEmbed({ baseUrl, apiKey: "k", model: "BAAI/bge-m3" })(["면접 바지"], never, true);
  expect(sent.map(({ dimensions }) => dimensions)).toEqual([1024, 1024, 1024]);
  expect(sent.map(({ input }) => input[0])).toEqual(["검정 슬랙스", expect.stringMatching(/^Instruct: .+\nQuery: 면접 바지$/), "면접 바지"]);
});

test("옷을 넣을 때는 AI가 5초 넘게 걸려도 기다린다", async () => {
  const baseUrl = await serve((request, response) => { setTimeout(() => json(200, { data: [{ index: 0, embedding: new Array(1024).fill(0) }] })(request, response), 5_500); });
  expect(await makeEmbed({ baseUrl, apiKey: "k", model: "m" })(["검정 슬랙스"])).toHaveLength(1);
}, 15_000);
