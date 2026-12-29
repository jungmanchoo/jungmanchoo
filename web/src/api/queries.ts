"use client";
import { keepPreviousData, QueryClient, useInfiniteQuery, useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useRef } from "react";
import { askAgain } from "@/features/clerk/clerk-store";
import { useWork } from "@/features/seller/work-store";
import { useLife } from "@/features/shell/life-store";
import { type Member, useShop } from "@/features/shell/shop-store";
import type { Product, Size } from "@/features/catalog/catalog-types";
import { canBuy, openedProduct } from "@/features/catalog/products";
import { ApiError, api } from "./client";
import type { CartItem, CartItemChange, LoginInput, Me, OrderRequest, Page, ProductQuery, QuoteRequest, ServerListing, ShipmentTab, SignupInput } from "./contract";
import { SERVER } from "./server";
import { enter, leave, memberOf } from "./session";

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
      // 로그인을 확인하면 값이 같아도 새 객체가 온다. 그때 목록을 다시 묻지 않게 내용을 견준다.
      const isSameBody = now.member === old.member || JSON.stringify(now.member) === JSON.stringify(old.member);
      if (!isSameBody || now.personalized !== old.personalized) refresh("products", "product", "recent");
      // 받은 3D는 체형마다 따로 두어서 바로 묻지 않는다. 이 체형으로 돌아왔을 때 다시 묻게 오래된 값으로만 적어 둔다.
      if (!isSameBody) void client.invalidateQueries({ queryKey: ["model"], refetchType: "none" });
      if (now.wishes !== old.wishes && client.isMutating() === 0) refresh("wishes");
      // 다른 사람이 되면 앞사람이 받은 값을 모두 버린다. 로그인하면 합쳐진 장바구니도 새로 받는다.
      if (now.accountId !== old.accountId) void client.resetQueries();
      // 로그인 화면과 가입 화면에는 껄룩이가 없어서, 돌아온 화면에서 다시 묻는다.
      if ((now.accountId && now.accountId !== old.accountId) || (now.member && !old.member)) askAgain();
      if (now.recent !== old.recent) refresh("recent");
      // 어느 화면에서 입혀 보든 여기로 모인다. 밑단만 고친 것은 다시 입어 본 것으로 치지 않고, 서버에 없는 예시 옷은 알리지 않는다.
      // 옷을 벗은 칸은 키가 남고 값만 undefined다.
      const tried = Object.values(now.wearing).filter((choice) => choice && canBuy(choice.productId) && !Object.values(old.wearing).some((worn) => worn?.productId === choice.productId && worn.size === choice.size && worn.colorName === choice.colorName));
      if (tried.length > 0) void Promise.all(tried.map(api.tryProduct)).then(() => refresh("recent")).catch(() => {});
      // 이 화면들이 서버에 부탁해서 바뀐 것은 부탁한 쪽이 새로 받는다.
      if (now.cart !== old.cart && client.isMutating() === 0) refresh("cart", "quote");
      if (now.orders !== old.orders && client.isMutating() === 0) refresh("product", "cart", "quote", "orders", "order");
    }),
    useWork.subscribe((now, old) => { if (now.listings !== old.listings || now.returns !== old.returns) refresh("products", "product", "brands", "suggestions", "recent", "cart", "quote"); if (now.returns !== old.returns) refresh("returns"); }),
    useLife.subscribe((now, old) => { if (now.marks !== old.marks) refresh("quote"); if (now.marks !== old.marks || now.reviews !== old.reviews) refresh("orders", "order", "reviews"); }),
  ];
  return () => stops.forEach((stop) => stop());
}

/** 저장해 둔 로그인이 서버의 쿠키와 같은지 화면을 켤 때 한 번 맞춘다. 로그인하지 않았다는 답은 client.ts가 처리한다. */
export function checkLogin() {
  if (!SERVER) return;
  const { accountId, member } = useShop.getState();
  // 기다리는 사이에 다시 로그인했거나 체형을 저장했으면 그 값을 그대로 둔다.
  void api.me().then((me) => { const now = useShop.getState(); if (now.accountId === accountId && now.member === member) enter(me); }).catch(() => {});
}
/** 서버에 고른 추구미가 있을 때만 바꾼다. */
const welcome = (me: Me) => { enter(me); if (me.taste) useLife.getState().put({ taste: me.taste }); };
export const useLogin = () => useMutation({ mutationFn: (input: LoginInput) => api.login(input), onSuccess: welcome });
export const useSignup = () => useMutation({ mutationFn: (input: SignupInput) => api.signup(input), onSuccess: welcome });
/** 로그아웃하고 홈으로 간다. 부른 화면이 먼저 사라져도 홈으로 가도록 여기서 옮긴다. */
export function useLogout() {
  const router = useRouter();
  return useMutation({
    mutationFn: async () => { if (SERVER) await api.logout(); },
    onSuccess: () => { if (SERVER) leave(); else useShop.getState().signOut(); router.push("/"); },
  });
}

/** 체형을 저장한다. 바꿀 칸만 받고, 나머지는 보낼 차례가 됐을 때의 값을 쓴다. 그래서 잇달아 고쳐도 앞에 고친 것을 잃지 않는다. */
export const useSaveBody = () => useMutation({
  mutationFn: async (change: Partial<Member>) => {
    const next = { ...useShop.getState().member, ...change } as Member;
    if (!SERVER) return next;
    const { name, info, body, preference, measuredParts = [] } = next;
    return memberOf(name, await api.saveBody({ info, body, preference, measuredParts }));
  },
  scope: { id: "body" },
  onMutate: () => useShop.getState().accountId,
  // 기다리는 사이에 로그아웃했으면 버린다.
  onSuccess: (member, _change, accountId) => { if (useShop.getState().accountId === accountId) useShop.getState().join(member); },
});

/** 사진 두 장으로 치수를 잰다. 재는 동안 다른 사람이 됐으면 답을 버린다. */
export const useMeasureBody = () => useMutation({
  mutationFn: (photos: { front: string; side: string }) => api.measureBody(photos),
  retry: false,
  onMutate: () => useShop.getState().accountId,
  onSuccess: (bodyProfile, _photos, accountId) => {
    const { accountId: now, member } = useShop.getState();
    if (now === accountId && member) useShop.getState().join(memberOf(member.name, bodyProfile));
  },
});
export type MeasureBody = ReturnType<typeof useMeasureBody>;

/** 고른 추구미를 저장한다. */
export const useSaveTaste = () => useMutation({
  mutationFn: async (taste: NonNullable<Me["taste"]>) => { if (SERVER) await api.changeMe({ taste }); return taste; },
  onSuccess: (taste) => useLife.getState().put({ taste }),
});

/** "맞춤 추천받기"를 켜고 끈다. 누르는 즉시 바꾸고, 서버가 거절하면 되돌린다. */
export const usePersonalize = () => {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (personalized: boolean) => { if (SERVER) await api.changeMe({ personalized }); },
    // 서버가 바꾼 뒤에 추천을 새로 받는다.
    onSuccess: () => client.invalidateQueries({ queryKey: ["recent"] }),
    scope: { id: "personalized" },
    onMutate: (personalized) => useShop.getState().set({ personalized }),
    // 로그인이 끝나서 거절됐으면 이미 비웠으므로 그대로 둔다.
    onError: (_error, personalized) => { if (useShop.getState().account) useShop.getState().set({ personalized: !personalized }); },
  });
};

const wishesKey = ["wishes"];
/** 찜한 옷. 나중에 찜한 옷부터 */
export function useWishes() {
  const isLoggedIn = useShop((state) => !!state.account);
  return useQuery({ queryKey: wishesKey, queryFn: api.wishes, enabled: !SERVER || isLoggedIn });
}
/** 누르는 즉시 하트를 바꾸고, 서버가 거절하면 되돌린다. */
export function useWish() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ product, on }: { product: Product; on: boolean }) => api.wish(product.id, on),
    scope: { id: "wishes" },
    onMutate: async ({ product, on }) => {
      await client.cancelQueries({ queryKey: wishesKey });
      const before = client.getQueryData<Product[]>(wishesKey);
      client.setQueryData<Product[]>(wishesKey, (products) => products && [...(on ? [product] : []), ...products.filter(({ id }) => id !== product.id)]);
      return { before };
    },
    onError: (_error, _change, context) => client.setQueryData(wishesKey, context?.before),
    onSettled: () => { if (client.isMutating() === 1) void client.invalidateQueries({ queryKey: wishesKey }); },
  });
}

export const useProductList = (query: ProductQuery, enabled = true) => useQuery({ queryKey: ["products", query], queryFn: () => api.products(query), enabled });
export const useProductPages = (query: ProductQuery) => useInfiniteQuery({
  queryKey: ["products", "pages", query], queryFn: ({ pageParam }) => api.products({ ...query, cursor: pageParam }),
  initialPageParam: undefined as string | undefined, getNextPageParam: (page) => page.nextCursor ?? undefined, placeholderData: keepPreviousData,
});
export const useEveryProduct = () => useQuery({ queryKey: ["products", "every"], queryFn: api.everyProduct });
export const useBrands = () => useQuery({ queryKey: ["brands"], queryFn: api.brands });
export const useSuggestions = (q: string) => useQuery({ queryKey: ["suggestions", q], queryFn: () => api.suggestions(q), enabled: q !== "", placeholderData: keepPreviousData });
export const usePopularSearches = (enabled: boolean) => useQuery({ queryKey: ["popular-searches"], queryFn: api.popularSearches, enabled, select: (page) => page.items });
export const useRecentProducts = () => useQuery({ queryKey: ["recent"], queryFn: api.recentProducts });
export const useProduct = (id: string) => useQuery({
  queryKey: ["product", id], queryFn: () => api.product(id),
  // 카드를 눌러 왔으면 카드에 있던 상품을 먼저 보여 준다. 재고처럼 아직 받지 못한 값은 모르는 것으로 둔다.
  placeholderData: () => { const product = openedProduct(id)?.product; return product && { product, stock: [], viewerCount: null, similarBodies: null }; },
});

/** 비슷한 체형에 입힌 3D를 사이즈마다 받는다. 체형을 넣지 않은 손님은 비슷한 체형을 고를 수 없어서 묻지 않는다. */
export function useProductModels(id: string, sizes: Size[], colorName: string) {
  const member = useShop((state) => state.member);
  // 체형이 바뀌면 예전 체형의 3D를 이어 보여 주지 않게 체형도 열쇠에 넣는다.
  return useQueries({ queries: member ? sizes.map((size) => ({ queryKey: ["model", id, size, colorName, member.info, member.body], queryFn: () => api.productModel(id, size, colorName) })) : [] }).map(({ data }) => data);
}

/** 비슷한 체형의 3D 몸. 체형이 바뀌면 예전 체형의 3D를 이어 보여 주지 않게 체형도 열쇠에 넣는다. */
export function useBodyModel() {
  const member = useShop((state) => state.member);
  return useQuery({ queryKey: ["model", "body", member?.info, member?.body], queryFn: api.bodyModel, enabled: !!member });
}

const cartKey = ["cart"];
export const useCart = () => useQuery({ queryKey: cartKey, queryFn: api.cart, select: (page) => page.items });

export function useAddToCart() {
  const client = useQueryClient();
  return useMutation({ mutationFn: api.addToCart, onSuccess: (page) => { client.setQueryData(cartKey, page); void client.invalidateQueries({ queryKey: ["recent"] }); } });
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
      const before = client.getQueryData<Page<CartItem>>(cartKey);
      client.setQueryData<Page<CartItem>>(cartKey, (page) => page && { ...page, items: page.items.flatMap((item) => (item.id !== id ? [item] : change ? [{ ...item, ...change }] : [])) });
      return { before };
    },
    onError: (_error, _change, context) => client.setQueryData(cartKey, context?.before),
    onSettled: () => { if (client.isMutating() === 1) client.invalidateQueries({ queryKey: cartKey }); },
  });
}

export const useRepairShops = () => useQuery({ queryKey: ["repair-shops"], queryFn: api.repairShops, select: (page) => page.items });
export const useRepairReviews = (shopId: string) => useInfiniteQuery({
  queryKey: ["repair-reviews", shopId], queryFn: ({ pageParam }) => api.repairReviews(shopId, pageParam),
  initialPageParam: undefined as string | undefined, getNextPageParam: (page) => page.nextCursor ?? undefined,
});
/** 별점과 후기 수는 수선집에, 후기를 쓸 수 있는지는 주문에 있다. */
export function useWriteRepairReview() {
  const client = useQueryClient();
  return useMutation({ mutationFn: api.writeRepairReview, onSettled: () => { for (const name of ["repair-shops", "repair-reviews", "orders", "order"]) void client.invalidateQueries({ queryKey: [name] }); } });
}
/** 수선집을 받기 전에는 금액이 달라질 수 있어서 기다린다. */
export const useQuote = (request: QuoteRequest, enabled: boolean) => useQuery({ queryKey: ["quote", request], queryFn: () => api.quote(request), enabled, placeholderData: keepPreviousData, staleTime: 0 });
/** 이 화면에서 보내는 주문의 열쇠를 붙인다. 두 번 눌리거나 답이 끊겨 다시 보내도 서버가 한 건으로 안다. */
export function usePlaceOrder() {
  const client = useQueryClient();
  const key = useRef(crypto.randomUUID());
  return useMutation({
    mutationFn: (request: OrderRequest) => api.order(request, key.current),
    onSuccess: (order) => {
      client.setQueryData(["order", order.id], order);
      for (const name of ["cart", "product", "orders", "recent"]) void client.invalidateQueries({ queryKey: [name] });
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

/** 배송 단계는 시간이 지나면 바뀌어서 볼 때마다 새로 받는다. */
export const useOrders = (enabled = true) => useQuery({ queryKey: ["orders"], queryFn: api.orders, staleTime: 0, enabled });
function useOrderChange(change: (id: string) => ReturnType<typeof api.cancelOrder>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSuccess: (order) => client.setQueryData(["order", order.id], order),
    onSettled: () => { for (const name of ["orders", "product", "cart", "quote"]) void client.invalidateQueries({ queryKey: [name] }); },
  });
}
/** 판매자가 묻거나 받으면 바뀌어서 볼 때마다 새로 받는다. */
export const useReturns = (enabled = true) => useQuery({ queryKey: ["returns"], queryFn: api.returns, select: (page) => page.items, staleTime: 0, enabled });
function useReturnChange<T>(change: (value: T) => Promise<unknown>) {
  const client = useQueryClient();
  return useMutation({ mutationFn: change, onSettled: () => client.invalidateQueries({ queryKey: ["returns"] }) });
}
export const useAskReturn = () => useReturnChange(api.askReturn);
export const useAnswerReturn = () => useReturnChange(({ id, answer }: { id: string; answer: string }) => api.answerReturn(id, answer));
export const useDisputeReturn = () => useReturnChange(({ id, dispute }: { id: string; dispute: string }) => api.disputeReturn(id, dispute));
export const useCancelReturn = () => useReturnChange(api.cancelReturn);

export const useCancelOrder = () => useOrderChange(api.cancelOrder);
export const useReceived = () => useOrderChange(api.received);

export const useReviews = (productId: string) => useQuery({ queryKey: ["reviews", productId], queryFn: () => api.reviews(productId) });
export const useMyReviews = () => useQuery({ queryKey: ["reviews", "mine"], queryFn: api.myReviews });
function useReviewChange<T>(change: (value: T) => Promise<unknown>) {
  const client = useQueryClient();
  // 별점과 후기 수는 상품에도, 후기를 썼는지는 주문에도 있다.
  return useMutation({ mutationFn: change, onSettled: () => { for (const name of ["reviews", "orders", "order", "product", "products"]) void client.invalidateQueries({ queryKey: [name] }); } });
}
export const useWriteReview = () => useReviewChange(api.writeReview);
export const useRemoveReview = () => useReviewChange(api.removeReview);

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

/* 판매자와 운영자. 서버에 연결했을 때만 쓴다. 두 사람이 서로의 일을 기다리므로 볼 때마다 새로 받는다. */
const live = { staleTime: 0, enabled: !!SERVER };
/** 내 역할과 가게 */
export function useMe() {
  const isLoggedIn = useShop((state) => !!state.account);
  return useQuery({ queryKey: ["me"], queryFn: api.me, ...live, enabled: !!SERVER && isLoggedIn });
}
export const useSellerShop = (enabled: boolean) => useQuery({ queryKey: ["seller", "shop"], queryFn: api.shop, ...live, enabled });
const myListingsKey = ["seller", "listings"];
export const useMyListings = () => useQuery({ queryKey: myListingsKey, queryFn: api.myListings, ...live });
export const useShipments = (tab: ShipmentTab) => useQuery({ queryKey: ["seller", "shipments", tab], queryFn: () => api.shipments(tab), ...live });
export const useSellerReturns = () => useQuery({ queryKey: ["seller", "returns"], queryFn: api.sellerReturns, select: (page) => page.items, ...live });
export const useWaitingShops = () => useQuery({ queryKey: ["ops", "shops"], queryFn: api.waitingShops, ...live });
export const useDisputes = () => useQuery({ queryKey: ["ops", "returns"], queryFn: api.disputes, select: (page) => page.items, ...live });
export const useWaitingListings = () => useQuery({ queryKey: ["ops", "listings"], queryFn: api.waitingListings, ...live });

/** 판매자나 운영자가 바꾸면 손님 화면까지 새로 받는다. */
function useWorkChange<Input, Output>(mutationFn: (input: Input) => Promise<Output>, onSuccess?: (output: Output, client: QueryClient) => void) {
  const client = useQueryClient();
  return useMutation({
    mutationFn, onSuccess: (output) => onSuccess?.(output, client),
    // 새로 받기를 기다리지 않는다. 기다리면 처리한 줄이 먼저 사라져서 누른 화면이 결과를 받지 못한다.
    onSettled: () => { for (const name of ["me", "seller", "ops", "products", "product", "cart", "orders", "order", "returns"]) void client.invalidateQueries({ queryKey: [name] }); },
  });
}
/** 새로 받기 전에 거절됐다는 화면이 다시 보이지 않도록 받은 가게를 바로 적는다. */
export const useApplyShop = () => useWorkChange(api.applyShop, (shop, client) => client.setQueryData<Me>(["me"], (me) => me && { ...me, shop }));
export const useWriteNote = () => useMutation({ mutationFn: api.writeNote });
export const useSaveListing = () => useWorkChange(api.saveListing);
export const useChangeStock = () => useWorkChange(api.changeStock, (changed, client) => client.setQueryData<ServerListing[]>(myListingsKey, (old) => old?.map((listing) => (listing.id === changed.id ? changed : listing))));
export const usePrepareShipment = () => useWorkChange(api.prepareShipment);
export const useSendShipment = () => useWorkChange(api.sendShipment);
export const useRefuseShipment = () => useWorkChange(api.refuseShipment);
export const useDecideReturn = () => useWorkChange(api.decideReturn);
export const useDecideShop = () => useWorkChange(api.decideShop);
export const useSettleReturn = () => useWorkChange(api.settleReturn);
export const useDecideListings = () => useWorkChange(api.decideListings);
