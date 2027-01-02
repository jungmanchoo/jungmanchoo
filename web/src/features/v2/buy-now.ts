import { useMutation } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import type { NewCartItem } from "@/api/contract";
import { useAddToCart, useCart, useChangeCart } from "@/api/queries";
import { useMyName, useShop } from "@/features/shell/shop-store";

/** 이 옷만 주문하러 간다. 주문에는 장바구니에서 고른 옷이 모두 들어가서, 다른 옷은 장바구니에 둔 채 고른 표시만 푼다. */
export function useBuyNow() {
  const router = useRouter();
  const myName = useMyName();
  const cart = useCart();
  const add = useAddToCart();
  const change = useChangeCart();
  return useMutation({
    mutationFn: async (item: NewCartItem) => {
      // 로그인하면 회원이 전에 담은 옷이 합쳐져서, 로그인부터 하고 상품으로 돌아와 다시 고르게 한다.
      if (!myName) { useShop.getState().set({ returnTo: window.location.pathname }); router.push("/login"); return; }
      const { data: lines, error } = await cart.refetch();
      if (!lines) throw error;
      const isIt = ({ product, size, colorName, hemCutCm }: (typeof lines)[number]) => product.id === item.productId && size === item.size && colorName === item.colorName && hemCutCm === item.hemCutCm;
      // 이미 담은 옷이면 한 벌 더 담지 않고 담은 수대로 주문한다.
      const same = lines.find(isIt);
      if (!same) await add.mutateAsync(item);
      else if (!same.checked) await change.mutateAsync({ id: same.id, change: { checked: true } });
      for (const { id } of lines.filter((line) => line.checked && !isIt(line))) await change.mutateAsync({ id, change: { checked: false } });
      router.push("/v2/checkout");
    },
  });
}
