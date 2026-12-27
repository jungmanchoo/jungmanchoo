import type { QueryClient } from "@tanstack/react-query";
import type { Product } from "@/features/catalog/catalog-types";
import { keepProducts } from "@/features/catalog/products";
import type { Page, ProductQuery } from "./contract";
import { SERVER } from "./server";

const KEY = "takealook-lists-v1";
type Kept = [ProductQuery, Page<Product>][];

/**
 * 새로고침해도 방금 보던 옷 목록을 바로 보여 준다. 보여 주면서 서버에 새로 물어, 값이 달라졌으면 바꾼다.
 * 이 탭에만 적어 두므로 탭을 닫으면 없어진다.
 */
export function restoreLists(client: QueryClient) {
  if (!SERVER) return;
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY) ?? "[]") as Kept;
    keepProducts(kept.flatMap(([, { items }]) => items));
    // 받은 때를 아주 옛날로 적어 두면 화면이 켜지면서 새로 묻는다.
    for (const [query, page] of kept) client.setQueryData(["products", query], page, { updatedAt: 1 });
  } catch { /* 저장소를 쓸 수 없으면 서버의 답을 기다린다. */ }
}

/** 화면을 떠날 때 지금 보이는 목록을 적는다. 비슷한 옷은 손님의 몸에 맞춰 늘어놓은 것이라 적지 않는다. */
export function keepLists(client: QueryClient) {
  if (!SERVER) return () => {};
  const save = () => {
    const kept: Kept = client.getQueryCache().findAll({ queryKey: ["products"], type: "active" }).flatMap(({ queryKey: [, query], state }) =>
      typeof query === "object" && !(query as ProductQuery).similarTo && state.data ? [[query as ProductQuery, state.data as Page<Product>]] : []);
    try { sessionStorage.setItem(KEY, JSON.stringify(kept)); } catch { /* 적지 못하면 다음에 서버의 답을 기다린다. */ }
  };
  window.addEventListener("pagehide", save);
  return () => window.removeEventListener("pagehide", save);
}
