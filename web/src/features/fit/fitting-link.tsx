import { ChevronRight, Rotate3d } from "lucide-react";
import Link from "next/link";
import type { GarmentKind, Size } from "@/features/catalog/catalog-types";
import type { Fitting, Wearable } from "./fitting-list";

/** 카메라에 비친 내 몸에 이 옷을 입혀 보는 화면. 상의인지 하의인지에 따라 3D 화면이 사이즈를 받는 자리가 달라서 함께 넘긴다. */
export const cameraHref = ({ product, fitting: { body, garment } }: Wearable, size: Size | null) =>
  `/products/${product.id}/fitting?${new URLSearchParams({ body: body.id, garment: garment.id, size: (size && garment.sizes.get(size)) ?? [...garment.sizes.values()][0], camera: product.kind === "pants" || product.kind === "skirt" ? "bottom" : "top" })}`;

/** 사이즈 비교와 피팅룸으로 간다. 한 사이즈만 입혀 둔 옷은 견줄 것이 없어서 "비교"라고 하지 않고 그 사이즈를 적는다. */
export function FittingLink({ productId, kind, size, fitting }: { productId: string; kind: GarmentKind; size: Size; fitting: Fitting }) {
  const { body, garment } = fitting;
  if (!garment || (kind !== "top" && kind !== "pants" && kind !== "skirt")) return null;
  const [[only, onlyFile]] = garment.sizes;
  return (
    <Link href={`/products/${productId}/fitting?${new URLSearchParams({ body: body.id, garment: garment.id, size: garment.sizes.get(size) ?? onlyFile })}`}
      className="press mt-3 flex min-h-14 items-center gap-3 rounded-xl border-2 border-ink bg-sun px-5 py-2.5 font-bold">
      <Rotate3d aria-hidden size={26} className="shrink-0" />
      <span className="flex-1">{garment.sizes.size > 1 ? "사이즈·착용감 비교하고 추천받기" : `${only} 사이즈 3D로 입혀 보기`}<span className="block text-[15px] font-normal">움직여 보고, 카메라로 직접 입어 볼 수도 있어요</span></span>
      <ChevronRight aria-hidden size={20} />
    </Link>
  );
}
