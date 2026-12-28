import { Camera, ChevronRight, Rotate3d } from "lucide-react";
import Link from "next/link";
import type { GarmentKind, Product, Size } from "@/features/catalog/catalog-types";
import type { Garment3d } from "./dress-up";
import type { Fitting, Wearable } from "./fitting-list";

/** 피팅룸을 열자마자 켤 것. follow는 아바타가 내 동작을 따라 하고, wear는 내 몸에 입힌다. */
export type CameraStart = "follow" | "wear";
const starts = [["follow", "웹캠으로 아바타 움직여 보기", "아바타가 내 동작을 따라 해요"], ["wear", "웹캠으로 직접 입어 보기", "카메라에 비친 내 몸에 옷을 입혀요"]] as const;
const kindLabel: Partial<Record<GarmentKind, string>> = { top: "상의", pants: "하의", skirt: "하의" };

/** 한 몸에 입힌 옷 그대로 피팅룸을 여는 주소. 상의와 하의를 함께 입었으면 하의는 under로, 수선해서 저장한 옷이면 고친 곳을 mend로 넘긴다. */
export const outfitHref = (productId: string, bodyId: string, top: Garment3d | null, bottom: Garment3d | null, start: CameraStart, mend?: { text: string; isTop: boolean }) => {
  const main = top ?? bottom;
  return main && `/products/${productId}/fitting?${new URLSearchParams({ body: bodyId, garment: main.garment, size: main.size, camera: top ? "top" : "bottom", ...(top && bottom && { under: bottom.garment, underSize: bottom.size }), ...(mend && { mend: mend.text, mendw: mend.isTop ? "top" : "low" }), start })}`;
};

/** 웹캠을 켜는 단추 두 개. 이 서비스의 핵심이라 접어 두지 않고 크게 보여 준다. */
export function CameraButtons({ hrefOf }: { hrefOf: (start: CameraStart) => string }) {
  return (
    <div className="grid gap-2">{starts.map(([start, label, text]) => (
      <Link key={start} href={hrefOf(start)} className={`press flex min-h-14 items-center gap-3 rounded-xl border-2 border-ink px-5 py-2.5 text-left font-bold ${start === "follow" ? "bg-sun" : "bg-white"}`}>
        <Camera aria-hidden size={26} className="shrink-0" />
        <span className="flex-1">{label}<span className="block text-[15px] font-normal">{text}</span></span>
        <ChevronRight aria-hidden size={20} />
      </Link>
    ))}</div>
  );
}

/** 카메라에 비친 내 몸에 이 옷을 입혀 보는 화면. 상의인지 하의인지에 따라 3D 화면이 사이즈를 받는 자리가 달라서 함께 넘긴다. */
export const cameraHref = ({ product, fitting: { body, garment } }: Wearable, size: Size | null, start?: CameraStart) =>
  `/products/${product.id}/fitting?${new URLSearchParams({ body: body.id, garment: garment.id, size: (size && garment.sizes.get(size)) ?? [...garment.sizes.values()][0], camera: product.kind === "pants" || product.kind === "skirt" ? "bottom" : "top", ...(start && { start }) })}`;

/** 아래의 단추들이 나오는 옷인지. 나오면 "웹캠으로 아바타 움직여 보기"가 3D 피팅룸을 열어서, 같은 곳으로 가는 단추를 또 두지 않는다. */
export const hasFittingLink = (product: Product, fitting: Fitting | null | undefined) => Boolean(fitting?.garment && kindLabel[product.kind]);

/** 사이즈 비교와 피팅룸으로 간다. 한 사이즈만 입혀 둔 옷은 견줄 것이 없어서 "비교"라고 하지 않고 그 사이즈를 적는다. */
export function FittingLink({ product, size, colorName, fitting }: { product: Product; size: Size; colorName: string; fitting: Fitting }) {
  const { body, garment } = fitting;
  const kind = kindLabel[product.kind];
  if (!garment || !kind) return null;
  const [[only, onlyFile]] = garment.sizes;
  return (
    <div className="mt-3">
      <Link href={`/products/${product.id}/fitting?${new URLSearchParams({ body: body.id, garment: garment.id, size: garment.sizes.get(size) ?? onlyFile, color: colorName })}`}
        className="press flex min-h-14 items-center gap-3 rounded-xl border-2 border-ink bg-sun px-5 py-2.5 font-bold">
        <Rotate3d aria-hidden size={26} className="shrink-0" />
        <span className="flex-1">{garment.sizes.size > 1 ? `3D로 ${kind} 사이즈 비교·추천` : `${only} 사이즈 3D로 입혀 보기`}<span className="block text-[15px] font-normal">어디가 조이고 얼마나 남는지 보여 드려요</span></span>
        <ChevronRight aria-hidden size={20} />
      </Link>
      <div className="mt-2"><CameraButtons hrefOf={(start) => cameraHref({ product, fitting: { ...fitting, garment } }, size, start)} /></div>
    </div>
  );
}
