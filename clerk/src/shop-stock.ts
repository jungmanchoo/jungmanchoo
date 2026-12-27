import { Logger } from "@nestjs/common";
import { isRecord } from "./contract.js";

export type ShopStock = { colorNames: string[]; stock: { size: string; colorName: string; left: number | null }[] };

const WAIT_MS = 1_000;
const logger = new Logger("ShopStock");

/** 쇼핑몰 서버에 상품의 색 이름과 재고를 묻는다. 쿠키는 보내지 않는다. 답을 못 받으면 null. */
export async function findStock(shopApiUrl: string, productId: string, signal: AbortSignal): Promise<ShopStock | null> {
  try {
    const response = await fetch(`${shopApiUrl}/products/${encodeURIComponent(productId)}`, { redirect: "error", signal: AbortSignal.any([signal, AbortSignal.timeout(WAIT_MS)]) });
    if (!response.ok) throw new Error(`GET /products/:id가 ${response.status}를 답함`);
    return readStock(await response.json());
  } catch (error) {
    signal.throwIfAborted();
    logger.error(`색과 재고를 확인하지 못함: ${error instanceof Error ? error.message : "알 수 없는 오류"}`);
    return null;
  }
}

const isName = (value: unknown): value is string => typeof value === "string" && value.trim() !== "";

function readStock(body: unknown): ShopStock {
  const product = isRecord(body) ? body.product : null;
  if (!isRecord(body) || !isRecord(product) || !Array.isArray(product.colors) || !Array.isArray(body.stock)) throw new Error("GET /products/:id의 모양이 약속과 다름");
  return {
    colorNames: product.colors.map((color: unknown) => {
      if (!isRecord(color) || !isName(color.name)) throw new Error("GET /products/:id의 색 이름이 약속과 다름");
      return color.name;
    }),
    stock: body.stock.map((row: unknown) => {
      if (!isRecord(row) || !isName(row.size) || !isName(row.colorName)) throw new Error("GET /products/:id의 재고가 약속과 다름");
      const { size, colorName, left } = row;
      if (left !== null && !(typeof left === "number" && Number.isInteger(left) && left >= 0)) throw new Error("GET /products/:id의 남은 수가 약속과 다름");
      return { size, colorName, left };
    }),
  };
}
