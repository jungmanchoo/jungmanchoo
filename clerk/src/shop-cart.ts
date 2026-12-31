import { Logger } from "@nestjs/common";
import { isRecord } from "./contract.js";
import type { Env } from "./env.js";

export type CartLine = { productId: string; name: string; size: string; colorName: string; /** 줄이기로 한 밑단. 줄이지 않으면 0 */ hemCutCm: number; checked: boolean; quantity: number; left: number | null };

const WAIT_MS = 1_000;
const logger = new Logger("ShopCart");

/**
 * 받은 쿠키를 쇼핑몰 서버에만 넘겨 장바구니를 읽는다. 쿠키가 없으면 담은 옷도 없다.
 * 쇼핑몰 서버가 없거나 답을 못 받으면 null. 비었다고 말하면 안 된다.
 */
export async function findCart(source: Env["shopper"], cookie: string | undefined, signal: AbortSignal): Promise<CartLine[] | null> {
  if ("example" in source) return null;
  if (!cookie) return [];
  /* 오류의 글에는 응답이나 쿠키가 섞일 수 있어, 로그에는 여기서 쓴 글과 오류의 이름만 남긴다. */
  const failed = (why: string) => { logger.error(`장바구니를 확인하지 못함: ${why}`); return null; };
  try {
    const response = await fetch(`${source.shopApiUrl}/cart`, { headers: { cookie }, redirect: "error", signal: AbortSignal.any([signal, AbortSignal.timeout(WAIT_MS)]) });
    if (!response.ok) return failed(`GET /cart가 ${response.status}를 답함`);
    return readCart(await response.json()) ?? failed("GET /cart의 모양이 약속과 다름");
  } catch (error) {
    signal.throwIfAborted();
    return failed(error instanceof Error ? error.name : "알 수 없는 오류");
  }
}

const isName = (value: unknown): value is string => typeof value === "string" && value.trim() !== "";
const isCount = (value: unknown, least: number): value is number => typeof value === "number" && Number.isInteger(value) && value >= least;

/** 한 줄이라도 모양이 다르면 null. 일부만 읽으면 "다 맞아요"가 거짓이 된다. */
function readCart(body: unknown): CartLine[] | null {
  if (!isRecord(body) || !Array.isArray(body.items)) return null;
  const lines = body.items.map((item: unknown): CartLine | null => {
    if (!isRecord(item) || !isRecord(item.product)) return null;
    const { size, colorName, hemCutCm, checked, quantity, left } = item;
    const { id, name } = item.product;
    if (!isName(id) || !isName(name) || !isName(size) || !isName(colorName) || !isCount(hemCutCm, 0) || typeof checked !== "boolean" || !isCount(quantity, 1) || !(left === null || isCount(left, 0))) return null;
    return { productId: id, name, size, colorName, hemCutCm, checked, quantity, left };
  });
  return lines.every((line) => line !== null) ? lines : null;
}
