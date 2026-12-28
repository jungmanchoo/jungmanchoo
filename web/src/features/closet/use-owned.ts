"use client";
import { useOrders, useReturns } from "@/api/queries";
import { SERVER } from "@/api/server";
import { findProduct } from "@/features/catalog/products";
import { type Owned, sameChoice, useShop } from "@/features/shell/shop-store";
import { boughtFrom } from "./bought";

/** 가진 옷. 서버에 연결하면 이 브라우저에 적힌 옷 앞에 서버에 있는 산 옷을 붙인다. 연습 서버는 산 옷도 브라우저에 적어 둔다. */
export function useOwned() {
  const saved = useShop((state) => state.owned);
  const asks = useShop((state) => !!SERVER && !!state.account);
  const orders = useOrders(asks);
  const returns = useReturns(asks);
  const bought = asks && orders.data && returns.data ? boughtFrom(orders.data, returns.data).filter(({ productId }) => findProduct(productId)) : [];
  const owned: Owned[] = [...bought, ...saved].filter((item, at, all) => all.findIndex((one) => sameChoice(one, item)) === at);
  // 받아 둔 것이 있으면 새로 받지 못해도 그것을 보여 준다.
  const error = asks ? (!orders.data && orders.error) || (!returns.data && returns.error) || null : null;
  return { owned, isFetching: asks && (orders.isFetching || returns.isFetching), error, retry: () => { void orders.refetch(); void returns.refetch(); } };
}
