import type { CSSProperties, ReactNode } from "react";
import { useMyName } from "@/features/shell/shop-store";
import type { StylePhoto } from "./sample-style";

/* 내 스타일의 요약과 리포트가 함께 쓰는 모양 */

/** 자리를 채우는 사진. 크기는 className으로 정한다. */
export const StyleImage = ({ photo: { src, alt, at = "50% 50%", phoneAt = at }, className = "" }: { photo: StylePhoto; className?: string }) => (
  <span className={`relative block min-w-0 overflow-hidden bg-[#f2f2f2] ${className}`}>
    <img src={src} alt={alt} style={{ "--at": at, "--phone-at": phoneAt } as CSSProperties} className="absolute inset-0 size-full object-cover object-(--phone-at) lg:object-(--at)" />
  </span>
);

/** 색이 있는 벽. lit은 빛 받은 곳, deep은 그늘이다. */
const walls = {
  pink: { wall: "#eba3ae", lit: "#fbd3d8", deep: "#cf7a8a", text: "#17130f" },
  lilac: { wall: "#bda7e0", lit: "#ddd0f4", deep: "#9179bd", text: "#17130f" },
  green: { wall: "#59652f", lit: "#8c9958", deep: "#2b3213", text: "#fff" },
  sky: { wall: "#8cc4e6", lit: "#c0e3f7", deep: "#5f9bc3", text: "#17130f" },
};
export function wallStyle(color: keyof typeof walls): CSSProperties {
  const { wall, lit, deep, text } = walls[color];
  return { color: text, background: `radial-gradient(56% 74% at 50% 40%, ${lit}, transparent), linear-gradient(90deg, ${deep} -14%, transparent 30% 72%, ${deep} 118%) ${wall}` };
}

export const KeyClothes = ({ children, className = "" }: { children: ReactNode; className?: string }) => <p className={className}><b className="mr-2.5">대표 옷</b>{children}</p>;

/** 로그인하지 않은 손님은 이름이 없다. */
export const useReportName = () => { const name = useMyName(); return name ? `${name}님의 스타일 리포트` : "내 스타일 리포트"; };
