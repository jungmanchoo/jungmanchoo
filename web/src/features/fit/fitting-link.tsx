import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { GarmentKind, Size } from "@/features/catalog/catalog-types";
import type { Fitting, Wearable } from "./fitting-list";

const label: Partial<Record<GarmentKind, string>> = { top: "상의", pants: "하의", skirt: "하의" };

/** 카메라에 비친 내 몸에 이 옷을 입혀 보는 화면. 상의인지 하의인지에 따라 3D 화면이 사이즈를 받는 자리가 달라서 함께 넘긴다. */
export const cameraHref = ({ product, fitting: { body, garment } }: Wearable, size: Size | null) =>
  `/products/${product.id}/fitting?${new URLSearchParams({ body: body.id, garment: garment.id, size: (size && garment.sizes.get(size)) ?? [...garment.sizes.values()][0], camera: product.kind === "pants" || product.kind === "skirt" ? "bottom" : "top" })}`;

/** 이 체형이 입고 움직이는 3D 화면으로 간다. 한 사이즈만 입혀 둔 옷은 견줄 것이 없어서 "비교"라고 하지 않고 그 사이즈를 적는다. */
export function FittingLink({ productId, kind, size, fitting, similar }: { productId: string; kind: GarmentKind; size: Size; fitting: Fitting; similar: boolean }) {
  const { body, garment } = fitting;
  if (!garment || !label[kind]) return null;
  const [[only, onlyFile]] = garment.sizes;
  const canCompare = garment.sizes.size > 1;
  return (
    <Link href={`/products/${productId}/fitting?${new URLSearchParams({ body: body.id, garment: garment.id, size: garment.sizes.get(size) ?? onlyFile })}`}
      className="press mt-3 flex min-h-14 items-center justify-between gap-3 rounded-xl border-2 border-ink px-5 font-bold">
      <span>{canCompare ? `${label[kind]} 사이즈별 비교 및 추천` : `${only} 사이즈를 입고 움직이는 모습`}<span className="block text-[15px] font-normal text-stone-600">{similar ? `비슷한 체형(키 ${body.heightCm}cm)이` : `키 ${body.heightCm}cm 아바타가`} {canCompare ? "입고 움직이는 모습" : "입었어요"}</span></span>
      <ChevronRight aria-hidden size={20} />
    </Link>
  );
}
