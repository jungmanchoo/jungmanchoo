import { ProductPicture } from "@/features/catalog/product-card";
import type { Look, Piece } from "./looks";

const Tile = ({ piece }: { piece: Piece }) => (
  <span className={`block overflow-hidden rounded-lg bg-white ${piece.product.kind === "pants" ? "aspect-[3/5]" : "aspect-[4/5]"}`}>
    <ProductPicture product={piece.product} color={piece.color} className="size-full object-cover! object-top" />
  </span>
);

/** 한 벌에 든 옷의 상품 사진. 윗옷은 왼쪽에 위아래로, 하의는 오른쪽에 둔다. */
export const LookPicture = ({ look, className = "" }: { look: Look; className?: string }) => (
  <span aria-hidden className={`grid grid-cols-2 items-center gap-1.5 ${className}`}>
    <span className="grid gap-1.5">{look.outer && <Tile piece={look.outer} />}{look.top && <Tile piece={look.top} />}</span>
    {look.bottom && <Tile piece={look.bottom} />}
  </span>
);
