import { ChevronRight } from "lucide-react";
import Link from "next/link";
import type { GarmentKind, Size } from "@/features/catalog/catalog-types";
import type { Fitting } from "./fitting-list";

const label: Partial<Record<GarmentKind, string>> = { top: "상의", pants: "하의", skirt: "하의" };

/** 사이즈별로 입은 모습을 견주는 3D 화면으로 간다. 이 체형에 두 사이즈 넘게 입혀 둔 옷에만 나온다. */
export function FittingLink({ productId, kind, size, fitting, similar }: { productId: string; kind: GarmentKind; size: Size; fitting: Fitting; similar: boolean }) {
  const { body, garment } = fitting;
  if (!garment || garment.sizes.size < 2 || !label[kind]) return null;
  return (
    <Link href={`/products/${productId}/fitting?${new URLSearchParams({ body: body.id, garment: garment.id, size: garment.sizes.get(size) ?? "" })}`}
      className="press mt-3 flex min-h-14 items-center justify-between gap-3 rounded-xl border-2 border-ink px-5 font-bold">
      <span>{label[kind]} 사이즈별 비교 및 추천<span className="block text-[15px] font-normal text-stone-600">{similar ? `비슷한 체형(키 ${body.heightCm}cm)이` : `키 ${body.heightCm}cm 아바타가`} 입고 움직이는 모습</span></span>
      <ChevronRight aria-hidden size={20} />
    </Link>
  );
}
