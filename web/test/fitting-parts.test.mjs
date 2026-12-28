import assert from "node:assert/strict";
import { mock, test } from "node:test";

// 아바타 창이 쓰는 바깥 화면을 흉내 낸다.
const sent = [];
let asked;
let answer = () => new Response("ok");
const page = { Map, location: { origin: "http://shop" }, fetch: async (url, how) => { sent.push(url); asked = how; return answer(); } };
Object.assign(globalThis, { parent: page, window: page, location: { origin: "http://shop", href: "http://shop/fitting/" } });
// 30초짜리 타이머가 테스트를 붙잡지 않게 한다. 여기서는 부를 때 비우는 것을 본다.
globalThis.setTimeout = () => 0;
const { once } = await import("../public/fitting/parts.js");
const text = async (url) => (await once(url)).text();

test("같은 파일을 함께 부르면 한 번만 받는다", async () => {
  assert.deepEqual(await Promise.all([text("/a"), text("/a"), text("/a")]), ["ok", "ok", "ok"]);
  assert.equal(sent.length, 1);
});

test("받다가 끊긴 파일은 다시 부르면 새로 받는다", async () => {
  sent.length = 0;
  answer = () => new Response(new ReadableStream({ start(half) { half.enqueue(new Uint8Array(3)); half.error(new Error("끊김")); } }));
  await assert.rejects(once("/b"));
  answer = () => new Response("ok");
  assert.equal(await text("/b"), "ok");
  assert.equal(sent.length, 2);
});

test("받은 지 30초가 지난 파일은 다음에 부를 때 비운다", async () => {
  await text("/c");
  const later = Date.now() + 31_000;
  mock.method(Date, "now", () => later);
  await text("/d");
  assert.deepEqual([...page.__fittingFiles.keys()], ["http://shop/d"]);
  mock.restoreAll();
});

test("옷 목록은 새것인지 묻는 설정을 붙여 받는다", async () => {
  await once("/list", { cache: "no-cache" });
  assert.deepEqual(asked, { cache: "no-cache" });
});
