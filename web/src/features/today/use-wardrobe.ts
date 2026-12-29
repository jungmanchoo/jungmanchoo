"use client";
import { useMemo } from "react";
import { useProductList } from "@/api/queries";
import type { ProductQuery } from "@/api/contract";
import type { Product } from "@/features/catalog/catalog-types";
import { familyOfColor } from "@/features/catalog/color-family";
import { keepProducts } from "@/features/catalog/products";
import { bestFit } from "@/features/fit/fit-rules";
import { sizesFor, useLists } from "@/features/fit/fitting-list";
import type { Outfit } from "@/features/shell/life-store";
import { bestChoice } from "@/features/shell/parts";
import { type Member, slotOf, useShop } from "@/features/shell/shop-store";
import { type Look, type Piece, type Taste, tastesOf } from "./looks";

/** 이 옷이 이 추구미에 어울리는지. 카드에 보이는 첫 색으로 본다. */
export const suits = (product: Product, taste: Taste) => tastesOf(product, familyOfColor(product.colors[0])).includes(taste);

const list = (kind: ProductQuery["kind"], sex?: Member["info"]["sex"]): ProductQuery => ({ kind, gender: sex, sort: "popular", limit: 50 });

/** 지금 파는 옷 가운데 한 벌을 맞출 때 쓸 옷. 체형을 넣은 손님에게는 성별이 다르거나 맞는 사이즈가 없는 옷을 뺀다. allPieces에는 맞는 사이즈가 없는 옷도 있다. */
export function useWardrobe() {
  const { member, personalized } = useShop();
  const sex = member?.info.sex;
  const queries = [useProductList(list("top", sex)), useProductList(list("outer", sex)), useProductList(list("pants", sex)), useProductList(list("skirt", sex), sex !== "male"), useProductList(list("dress", sex), sex !== "male")];
  const { data: fittings, isPending: isFittingsPending } = useLists();
  const [tops, outers, pants, skirts, dresses] = queries.map(({ data }) => data?.items);
  const { products, pieces, allPieces } = useMemo(() => {
    // 맞춤 추천을 끈 손님에게는 치수를 쓰지 않는다. 사이즈로 거르는 일과 3D로 입을 수 있는지 보는 일이 모두 여기서 막힌다.
    const fitOf = (product: Product) => (member && personalized ? bestFit(member.body, product, member.preference) : null);
    // 치수를 몰라 잴 수 없는 옷은 남긴다.
    const fits = (product: Product) => { const fit = fitOf(product); return !fit?.known || fit.wearable; };
    const all = [tops, outers, pants, skirts, dresses].flatMap((items) => items ?? []);
    const piecesOf = (product: Product): Piece[] => {
      const size = fitOf(product)?.garment.size;
      const canDress = !!member && !!size && !!fittings && fittings.bodies.some((body) => body.sex === member.info.sex && sizesFor(fittings, product, body.id).has(size));
      // 상품 사진은 첫 색의 것이라, 사진과 다른 색을 입히지 않는다.
      const colors = product.imageUrls.length > 0 ? product.colors.slice(0, 1) : product.colors;
      return colors.map((color) => ({ product, color, family: familyOfColor(color), slot: slotOf(product.kind), canDress }));
    };
    const allPieces = all.filter(({ kind }) => kind !== "dress").flatMap(piecesOf);
    return { products: all.filter(fits), pieces: allPieces.filter(({ product }) => fits(product)), allPieces };
  }, [tops, outers, pants, skirts, dresses, member, personalized, fittings]);
  const failed = queries.find(({ isError, data }) => isError && !data);
  return {
    products, pieces, allPieces, error: failed?.error ?? null,
    isPending: isFittingsPending || queries.some(({ isLoading }) => isLoading),
    retry: () => queries.forEach((query) => { if (query.isError) void query.refetch(); }),
  };
}

/** 고른 한 벌을 손님의 사이즈로 옷장에 입힌다. */
export function putOn(look: Look, member: Member) {
  const pieces = Object.values(look);
  // 옷장은 번호로 상품을 찾으므로 이 옷들이 남아 있게 한다.
  keepProducts(pieces.map(({ product }) => product));
  const outfit: Outfit = Object.fromEntries(pieces.map(({ slot, product, color }) => [slot, bestChoice(member, product.id, color.name)]));
  const { wear } = useShop.getState();
  (["outer", "top", "bottom"] as const).forEach((slot) => wear(slot, outfit[slot] ?? null));
}
