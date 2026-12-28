import type { Product, Size } from "@/features/catalog/catalog-types";
import { findProduct } from "@/features/catalog/products";
import type { Outfit } from "@/features/shell/life-store";
import type { Choice, Member } from "@/features/shell/shop-store";
import { type Lists, type PresetBody, sizesFor } from "./fitting-list";

/** 3D로 만든 옷 한 벌과 그 사이즈. 이름은 3D 파일의 것이다. */
export type Garment3d = { garment: string; size: string };
type Piece = { choice: Choice; product: Product };

export type Dressed = {
  body: PresetBody;
  top: Garment3d | null;
  bottom: Garment3d | null;
  shown: Piece[];
  /** 고른 옷 가운데 아바타가 입지 못한 것. together: 다른 옷과 함께는 못 입음, size: 이 사이즈만 없음(sizes는 있는 사이즈), none: 3D가 없음 */
  missing: (Piece & { why: "together" | "size" | "none"; sizes: Size[] })[];
};

/** 고른 옷을 한 몸에 함께 입힌다. 성별이 같은 체형 가운데 가장 많이 입을 수 있는 몸을, 같으면 키가 가까운 몸을 고른다. */
export function dressUp(lists: Lists, member: Member, outfit: Outfit): Dressed | null {
  const { sex, heightCm } = member.info;
  const bodies = lists.bodies.filter((body) => body.sex === sex).toSorted((a, b) => Math.abs(a.heightCm - heightCm) - Math.abs(b.heightCm - heightCm));
  // 3D 화면은 윗옷을 한 벌만 입힌다. 상의와 아우터를 같이 고르면 겉에 보이는 아우터를 입힌다.
  const pieces = (["outer", "top", "bottom"] as const).flatMap((slot) => {
    const choice = outfit[slot];
    const product = choice && findProduct(choice.productId);
    return product ? [{ choice, product, isLower: slot === "bottom" }] : [];
  });
  const plans = bodies.map((body) => {
    const made = pieces.flatMap((piece) => {
      const size = sizesFor(lists, piece.product, body.id).get(piece.choice.size);
      return size ? [{ piece, file: { garment: lists.products[piece.product.id].garment, size } }] : [];
    });
    return { body, worn: [made.find(({ piece }) => !piece.isLower), made.find(({ piece }) => piece.isLower)] as const };
  });
  const [plan] = plans.toSorted((a, b) => b.worn.filter(Boolean).length - a.worn.filter(Boolean).length);
  if (!plan) return null;
  const shown = plan.worn.flatMap((one) => (one ? [one.piece] : []));
  return {
    body: plan.body, top: plan.worn[0]?.file ?? null, bottom: plan.worn[1]?.file ?? null, shown,
    missing: pieces.filter((piece) => !shown.includes(piece)).map(({ choice, product }) => {
      const sizes = product.sizes.map(({ size }) => size).filter((size) => bodies.some((body) => sizesFor(lists, product, body.id).has(size)));
      return { choice, product, sizes, why: sizes.includes(choice.size) ? "together" : sizes.length > 0 ? "size" : "none" };
    }),
  };
}
