import type { OrderView } from "@/api/contract";
import type { Repair } from "@/features/shell/life-store";

/** 주문하면서 맡긴 밑단 수선. 수선비는 수선집의 추가금까지 주문마다 한 번에 내므로 주문 하나를 한 줄로 보여 준다. 손님이나 판매자가 취소한 옷은 뺀다. */
export const repairsFrom = (orders: OrderView[]): Repair[] =>
  orders.filter(({ canceledAt }) => !canceledAt).flatMap(({ id, items, shipments, repairShop, hems }) => {
    const refused = shipments.filter(({ canceledAt }) => canceledAt).flatMap(({ itemIds }) => itemIds);
    const hemmed = items.filter((item) => item.hemCutCm > 0 && !refused.includes(item.id));
    if (!repairShop || hemmed.length === 0) return [];
    return [{
      id, shop: repairShop.name, price: hems,
      title: [...new Set(hemmed.map(({ name }) => name))].join(", "),
      detail: hemmed.map(({ hemCutCm, quantity }) => `밑단 ${hemCutCm}cm 줄이기${quantity > 1 ? ` ${quantity}벌` : ""}`).join(", "),
    }];
  });
