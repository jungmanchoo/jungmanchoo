"use client";
import { useOrders } from "@/api/queries";
import { SERVER } from "@/api/server";
import { useLife } from "@/features/shell/life-store";
import { repairsFrom } from "./ordered-repairs";

/** 맡긴 수선. 서버에 연결하면 이 브라우저에 적힌 수선 뒤에 주문하면서 맡긴 밑단 수선을 붙인다. 연습 서버는 그것도 브라우저에 적어 둔다. 주문을 아직 받지 못했으면 repairs는 undefined */
export function useRepairs() {
  const saved = useLife((state) => state.repairs);
  const orders = useOrders();
  const repairs = !SERVER ? saved : orders.data && [...saved, ...repairsFrom(orders.data)];
  return { repairs, error: orders.error, retry: () => void orders.refetch() };
}
