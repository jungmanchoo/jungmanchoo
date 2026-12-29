import { isRecord } from "./contract.js";

/** docs/api.md 10번의 ProductChange. product와 stock은 옷마다 따로 확인하므로(garments/from-shop.ts) 받은 그대로 둔다. */
export type ShopChange = { productId: string; /** 그만 파는 옷이면 null */ product: unknown; stock: unknown; changedAt: Date };

const WAIT_MS = 10_000;

/** 쇼핑몰 서버에 since 뒤로 바뀐 옷을 묻는다. since가 없으면 지금 파는 옷을 모두 준다. 한 쪽이라도 못 받으면 오류를 낸다. */
export async function findChanges(shopApiUrl: string, since?: Date): Promise<ShopChange[]> {
  const changes: ShopChange[] = [];
  let cursor: string | null = null;
  do {
    const query = new URLSearchParams({ limit: "50", ...(since && { since: since.toISOString() }), ...(cursor && { cursor }) });
    const response = await fetch(`${shopApiUrl}/products/changes?${query}`, { redirect: "error", signal: AbortSignal.timeout(WAIT_MS) });
    if (!response.ok) throw new Error(`GET /products/changes가 ${response.status}를 답함`);
    // JSON 오류의 글에는 받은 내용이 들어 있을 수 있어서 옮기지 않는다.
    const page: unknown = await response.json().catch(() => null);
    if (!isRecord(page) || !Array.isArray(page.items) || !(page.nextCursor === null || typeof page.nextCursor === "string")) throw new Error("GET /products/changes의 모양이 약속과 다름");
    if (page.nextCursor !== null && page.nextCursor === cursor) throw new Error("GET /products/changes가 같은 쪽을 되풀이함");
    changes.push(...page.items.map(readChange));
    cursor = page.nextCursor;
  } while (cursor !== null);
  return changes;
}

function readChange(item: unknown): ShopChange {
  const changedAt = isRecord(item) && typeof item.changedAt === "string" ? new Date(item.changedAt) : null;
  if (!isRecord(item) || typeof item.productId !== "string" || !item.productId || item.product === undefined || !changedAt || Number.isNaN(changedAt.getTime())) throw new Error("GET /products/changes의 옷이 약속과 다름");
  return { productId: item.productId, product: item.product, stock: item.stock, changedAt };
}
