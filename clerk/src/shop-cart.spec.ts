import type { RequestListener, Server } from "node:http";
import { Logger } from "@nestjs/common";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { serve } from "./app.spec-util.js";
import { findCart } from "./shop-cart.js";

let shop: { origin: string; server: Server };
let answer: RequestListener;
const asked: (string | undefined)[] = [];
beforeAll(async () => {
  shop = await serve((request, response) => { asked.push(request.headers.cookie); answer(request, response); });
});
afterAll(() => { shop.server.closeAllConnections(); shop.server.close(); });

const item = { id: "line-1", product: { id: "slacks", name: "일자 슬랙스" }, size: "M", colorName: "블랙", hemCutCm: 0, quantity: 2, checked: true, left: null };
const answering = (status: number, body: unknown): RequestListener => (_, response) => { response.writeHead(status, { "content-type": "application/json" }).end(typeof body === "string" ? body : JSON.stringify(body)); };
const find = (cookie: string | undefined = "guest=secret-cookie") => findCart({ shopApiUrl: shop.origin }, cookie, new AbortController().signal);

test("쿠키를 넘겨 장바구니의 줄을 읽는다", async () => {
  answer = answering(200, { items: [item, { ...item, left: 0 }], nextCursor: null, total: 2 });
  const line = { productId: "slacks", name: "일자 슬랙스", size: "M", colorName: "블랙", hemCutCm: 0, checked: true, quantity: 2 };
  expect(await find()).toEqual([{ ...line, left: null }, { ...line, left: 0 }]);
  expect(asked.at(-1)).toBe("guest=secret-cookie");
});

test("쿠키가 없으면 묻지 않고 빈 장바구니, 쇼핑몰 서버가 없으면 모름", async () => {
  const before = asked.length;
  expect(await findCart({ shopApiUrl: shop.origin }, undefined, new AbortController().signal)).toEqual([]);
  expect(await findCart({ example: "body" }, "guest=secret-cookie", new AbortController().signal)).toBeNull();
  expect(asked).toHaveLength(before);
});

test("답이 없거나 틀리면 비었다고 하지 않고, 쿠키와 답은 로그에 남기지 않는다", async () => {
  const error = vi.spyOn(Logger.prototype, "error").mockImplementation(() => {});
  const bad: [string, RequestListener][] = [
    ["500", answering(500, { items: [] })],
    ["JSON이 아님", answering(200, "secret-body")],
    ["items가 없음", answering(200, { secret: "secret-body" })],
    ["다른 곳으로 넘김", (_, response) => { response.writeHead(302, { location: `${shop.origin}/elsewhere` }).end(); }],
    ["늦음", () => {}],
    ...([["left", -1], ["left", "2"], ["left", undefined], ["hemCutCm", undefined], ["hemCutCm", -1], ["quantity", 0], ["quantity", 1.5], ["size", ""], ["colorName", null], ["checked", "true"], ["product", { id: "slacks" }]] as const)
      .map(([field, value]): [string, RequestListener] => [`${field} ${String(value)}`, answering(200, { items: [item, { ...item, name: "secret-body", [field]: value }] })]),
  ];
  for (const [name, listener] of bad) {
    answer = listener;
    expect(await find(), name).toBeNull();
  }
  expect(error).toHaveBeenCalledTimes(bad.length);
  expect(JSON.stringify(error.mock.calls)).not.toContain("secret");
  error.mockRestore();
});
