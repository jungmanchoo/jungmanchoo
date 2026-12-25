import { api } from "@/api/client";
import { findProduct } from "@/features/catalog/products";

/** 옷 때문에 껄룩이의 답이 멈추지 않게 이만큼만 기다린다. */
const WAIT_MS = 3_000;

/** 껄룩이는 옷 번호만 준다. 이 브라우저가 받아 둔 적 없는 옷만 불러온다. 불러오지 못한 옷이 있어도 오류를 던지지 않는다. */
export async function loadProducts(ids: string[]): Promise<void> {
  const missing = [...new Set(ids)].filter((id) => !findProduct(id));
  if (missing.length === 0) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    Promise.all(missing.map((id) => api.product(id).catch((error) => console.warn(`${id} 옷을 불러오지 못했다`, error)))),
    new Promise<void>((resolve) => { timer = setTimeout(resolve, WAIT_MS); }),
  ]);
  clearTimeout(timer);
}
