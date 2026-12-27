"use client";
import { useQuery } from "@tanstack/react-query";
import { ChevronRight } from "lucide-react";
import type { GarmentKind, Size } from "@/features/catalog/catalog-types";
import type { BasicInfo } from "./body";

/** 서버의 3D 폴더에 둔 목록. 상품 번호와 3D 옷을 짝짓는다. 모양은 web/README.md에 있다. */
type FittingList = {
  bodies: { id: string; sex: BasicInfo["sex"]; heightCm: number }[];
  products: Record<string, { garment: string; bodies: string[] }>;
};

const load = async (): Promise<FittingList | null> => {
  const answer = await fetch("/photos/3d/products.json");
  return answer.ok ? answer.json() : null;
};

const label: Partial<Record<GarmentKind, string>> = { top: "상의", pants: "하의", skirt: "하의" };

/** 사이즈별로 입은 모습을 견주는 3D 화면으로 간다. 3D로 만들어 둔 옷에만 나온다. */
export function FittingLink({ productId, kind, size, info }: { productId: string; kind: GarmentKind; size: Size; info: BasicInfo }) {
  const { data } = useQuery({ queryKey: ["fitting-list"], queryFn: load, staleTime: Infinity, retry: false });
  const made = data?.products[productId];
  // 성별이 같고 키가 가장 가까운 체형
  const body = data?.bodies.filter(({ id, sex }) => made?.bodies.includes(id) && sex === info.sex)
    .sort((a, b) => Math.abs(a.heightCm - info.heightCm) - Math.abs(b.heightCm - info.heightCm)).at(0);
  if (!made || !body || !label[kind]) return null;
  return (
    <a href={`/fitting/fit_compare.html?${new URLSearchParams({ body: body.id, product: made.garment, size })}`}
      className="press mt-3 flex min-h-14 items-center justify-between gap-3 rounded-xl border-2 border-ink px-5 font-bold">
      <span>{label[kind]} 사이즈별 비교 및 추천<span className="block text-[15px] font-normal text-stone-600">비슷한 체형(키 {body.heightCm}cm)이 입고 움직이는 모습</span></span>
      <ChevronRight aria-hidden size={20} />
    </a>
  );
}
