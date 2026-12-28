import type { OrderView, ReturnView } from "@/api/contract";
import type { Owned } from "@/features/shell/shop-store";

/** 주문한 옷 가운데 지금도 손님의 것. 주문한 때부터 치고, 손님이나 판매자가 취소한 옷과 산 벌수만큼 모두 반품한 옷은 뺀다. */
export const boughtFrom = (orders: OrderView[], returns: ReturnView[]): Owned[] =>
  orders.filter(({ canceledAt }) => !canceledAt).flatMap(({ items, shipments }) => {
    const refused = shipments.filter(({ canceledAt }) => canceledAt).flatMap(({ itemIds }) => itemIds);
    const returned = (id: string) => returns.filter(({ item, status }) => item.id === id && status === "accepted").reduce((sum, { quantity }) => sum + quantity, 0);
    return items.filter(({ id, quantity }) => !refused.includes(id) && returned(id) < quantity)
      .map(({ productId, size, color, hemCutCm }) => ({ productId, size, colorName: color.name, hemCutCm, fromOrder: true }));
  });
