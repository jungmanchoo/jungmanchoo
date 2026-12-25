"use client";
import { keepPreviousData, QueryClient, useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import { useWork } from "@/features/seller/work-store";
import { useLife } from "@/features/shell/life-store";
import { useShop } from "@/features/shell/shop-store";
import { ApiError, api } from "./client";
import type { CartItem, CartItemChange, OrderRequest, ProductQuery, QuoteRequest } from "./contract";

export function makeQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // 뒤로 왔을 때 기다리지 않고 보던 목록을 그대로 보여 준다.
        staleTime: 60_000, gcTime: 30 * 60_000, networkMode: "always", refetchOnWindowFocus: false,
        // 연결이 끊긴 것은 한 번 더 해 보고, 서버가 거절한 것은 다시 묻지 않는다.
        retry: (count, error) => count < 1 && !(error instanceof ApiError && error.status >= 400 && error.status < 500), retryDelay: 400,
      },
      mutations: { networkMode: "always" },
    },
  });
}

/** 아직 연습 저장소를 바로 고치는 화면(옷장, 판매자)이 있어서, 저장소가 바뀌면 받아 둔 값을 새로 받는다. */
export function followStores(client: QueryClient) {
  const refresh = (...keys: string[]) => keys.forEach((key) => client.invalidateQueries({ queryKey: [key] }));
  const stops = [
    useShop.subscribe((now, old) => {
      if (now.member !== old.member || now.personalized !== old.personalized) refresh("products", "recent");
      if (now.recent !== old.recent) refresh("recent");
      // 이 화면들이 서버에 부탁해서 바뀐 것은 부탁한 쪽이 새로 받는다.
      if (now.cart !== old.cart && client.isMutating() === 0) refresh("cart", "quote");
      if (now.orders !== old.orders && client.isMutating() === 0) refresh("product", "cart", "quote");
    }),
    useWork.subscribe((now, old) => { if (now.listings !== old.listings || now.returns !== old.returns) refresh("products", "product", "brands", "suggestions", "recent", "cart", "quote"); }),
    useLife.subscribe((now, old) => { if (now.marks !== old.marks) refresh("quote"); }),
  ];
  return () => stops.forEach((stop) => stop());
}

export const useProductList = (query: ProductQuery, enabled = true) => useQuery({ queryKey: ["products", query], queryFn: () => api.products(query), enabled });
export const useProductPages = (query: ProductQuery) => useInfiniteQuery({
  queryKey: ["products", "pages", query], queryFn: ({ pageParam }) => api.products({ ...query, cursor: pageParam }),
  initialPageParam: undefined as string | undefined, getNextPageParam: (page) => page.nextCursor ?? undefined, placeholderData: keepPreviousData,
});
export const useBrands = () => useQuery({ queryKey: ["brands"], queryFn: api.brands });
export const useSuggestions = (q: string) => useQuery({ queryKey: ["suggestions", q], queryFn: () => api.suggestions(q), enabled: q !== "", placeholderData: keepPreviousData });
export const useRecentProducts = () => useQuery({ queryKey: ["recent"], queryFn: api.recentProducts });
export const useProduct = (id: string) => useQuery({ queryKey: ["product", id], queryFn: () => api.product(id) });

const cartKey = ["cart"];
export const useCart = () => useQuery({ queryKey: cartKey, queryFn: api.cart });

export function useAddToCart() {
  const client = useQueryClient();
  return useMutation({ mutationFn: api.addToCart, onSuccess: (items) => client.setQueryData(cartKey, items) });
}

/** 누르는 즉시 화면을 바꾸고, 서버가 거절하면 되돌린다. */
export function useChangeCart() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ id, change }: { id: string; change: CartItemChange | null }) => (change ? api.changeCartItem(id, change) : api.removeCartItem(id)),
    // 빠르게 여러 번 눌러도 누른 차례대로 보낸다.
    scope: { id: "cart" },
    onMutate: async ({ id, change }) => {
      await client.cancelQueries({ queryKey: cartKey });
      const before = client.getQueryData<CartItem[]>(cartKey);
      client.setQueryData<CartItem[]>(cartKey, (items) => items?.flatMap((item) => (item.id !== id ? [item] : change ? [{ ...item, ...change }] : [])));
      return { before };
    },
    onError: (_error, _change, context) => client.setQueryData(cartKey, context?.before),
    onSettled: () => { if (client.isMutating() === 1) client.invalidateQueries({ queryKey: cartKey }); },
  });
}

export const useQuote = (request: QuoteRequest) => useQuery({ queryKey: ["quote", request], queryFn: () => api.quote(request), placeholderData: keepPreviousData, staleTime: 0 });
/** 이 화면에서 보내는 주문의 열쇠를 붙인다. 두 번 눌리거나 답이 끊겨 다시 보내도 서버가 한 건으로 안다. */
export function usePlaceOrder() {
  const client = useQueryClient();
  const key = useRef(crypto.randomUUID());
  return useMutation({
    mutationFn: (request: OrderRequest) => api.order(request, key.current),
    onSuccess: (order) => {
      client.setQueryData(["order", order.id], order);
      for (const name of ["cart", "product"]) void client.invalidateQueries({ queryKey: [name] });
    },
    onError: (failure) => {
      if (!(failure instanceof ApiError) || failure.status !== 409) return;
      // 재고나 금액이 바뀌어 거절됐으면 새로 확인한 값으로 새 주문을 만든다.
      key.current = crypto.randomUUID();
      for (const name of ["cart", "quote"]) void client.invalidateQueries({ queryKey: [name] });
    },
  });
}
export const useOrder = (id: string) => useQuery({ queryKey: ["order", id], queryFn: () => api.orderById(id) });

const memoriesKey = ["memories"];
/** 껄룩이가 기억하는 취향 */
export const useMemories = () => useQuery({ queryKey: memoriesKey, queryFn: api.memories });
export function useRemember() {
  const client = useQueryClient();
  return useMutation({ mutationFn: api.remember, onSuccess: () => client.invalidateQueries({ queryKey: memoriesKey }) });
}
export function useForget() {
  const client = useQueryClient();
  return useMutation({ mutationFn: api.forget, onSuccess: () => client.invalidateQueries({ queryKey: memoriesKey }) });
}
