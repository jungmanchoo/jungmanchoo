import { useId } from "react";
import type { Garment, Product } from "@/features/catalog/catalog-types";
import type { Body } from "./body";
import { bodyShapes, detailLines, drawable, garmentShape, isUpper, landmarks } from "./shapes";

export type WornItem = { garment: Garment; colorHex: string; detail: Product["detail"]; hemCutCm?: number };

const layerOrder = { pants: 0, skirt: 0, top: 1, dress: 1, outer: 2 };

/** 3D 컴포넌트가 들어오기 전까지 쓰는 그림 마네킹. 받는 값(몸 치수, 입은 옷)은 3D 컴포넌트와 같게 둔다. */
export function Mannequin({ body, items, view = "full", ghost = false, person = false, showHemLine = false, label, className }: {
  body: Body;
  items: WornItem[];
  view?: "full" | "upper" | "lower";
  /** true면 몸을 그리지 않고 옷만 보여 준다. 상품 사진 자리에 쓴다. */
  ghost?: boolean;
  /** true면 마네킹 대신 사람으로 그린다. AR 자리에 쓴다. */
  person?: boolean;
  showHemLine?: boolean;
  label: string;
  className?: string;
}) {
  const id = useId();
  const mark = landmarks(body);
  const shapes = bodyShapes(body);
  const { headY, headRx: rx, headRy: ry } = shapes;
  const longHair = body.hipGirthCm - body.waistGirthCm > 22;
  const height = body.heightCm;
  const drawn = items.map((item) => ({ ...item, garment: drawable(item.garment, ghost ? undefined : body.inseamCm) }));
  const sorted = [...drawn].sort((a, b) => layerOrder[a.garment.kind] - layerOrder[b.garment.kind]);
  const hasBottom = items.some((item) => item.garment.kind !== "top" && item.garment.kind !== "outer");
  const topLength = Math.max(66, ...drawn.map(({ garment }) => (isUpper(garment.kind) ? garment.lengthCm : 0)));
  const viewBox = {
    full: `-42 -3 84 ${height + 9}`,
    upper: `-40 ${mark.shoulder - 9} 80 ${topLength + 14}`,
    lower: `-34 ${mark.waist - 5} 68 ${height - mark.waist + 11}`,
  }[view];

  return (
    <svg viewBox={viewBox} role="img" aria-label={label} className={className} preserveAspectRatio="xMidYMid meet">
      <defs>
        <linearGradient id={`${id}-shade`} x1="0" x2="1">
          <stop offset="0" stopColor="#000" stopOpacity="0.2" />
          <stop offset="0.3" stopColor="#fff" stopOpacity="0.14" />
          <stop offset="0.62" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.24" />
        </linearGradient>
        <linearGradient id={`${id}-skin`} x1="0" x2="1">
          <stop offset="0" stopColor={person ? "#d9a27e" : "#d9d6d1"} />
          <stop offset="0.4" stopColor={person ? "#f1c9a8" : "#f7f5f2"} />
          <stop offset="1" stopColor={person ? "#c98f6b" : "#c9c5bf"} />
        </linearGradient>
      </defs>
      <ellipse cx="0" cy={height + 0.6} rx={ghost ? 16 : 25} ry="2.6" fill="#000" opacity="0.1" />
      {person && longHair && <path d={`M${-rx * 1.12} ${headY}C${-rx * 1.3} ${headY - ry * 1.5} ${rx * 1.3} ${headY - ry * 1.5} ${rx * 1.12} ${headY}L${rx * 1.4} ${headY + ry * 2.2}Q0 ${headY + ry * 2.6} ${-rx * 1.4} ${headY + ry * 2.2}Z`} fill="#33251e" />}
      {!ghost && (
        <g fill={`url(#${id}-skin)`}>
          {shapes.arms.map((path) => <path key={path} d={path} />)}
          {shapes.hands.map(({ x, y }) => <ellipse key={x} cx={x} cy={y} rx="2.9" ry="6.4" />)}
          <path d={shapes.torso} />
          <ellipse cx="0" cy={shapes.headY} rx={shapes.headRx} ry={shapes.headRy} />
          {person && <path d={`M${-rx * 1.06} ${headY + ry * 0.1}C${-rx * 1.3} ${headY - ry * 1.5} ${rx * 1.3} ${headY - ry * 1.5} ${rx * 1.06} ${headY + ry * 0.1}C${rx * 0.9} ${headY - ry * 0.45} ${rx * 0.3} ${headY - ry * 0.6} ${-rx * 0.2} ${headY - ry * 0.62}C${-rx * 0.7} ${headY - ry * 0.5} ${-rx * 0.95} ${headY - ry * 0.2} ${-rx * 1.06} ${headY + ry * 0.1}Z`} fill="#33251e" />}
          {!hasBottom && <path d={`M${-mark.hipHalf} ${mark.hip - 6}H${mark.hipHalf}L2 ${mark.crotch + 2}H-2Z`} fill="#bdb8b1" />}
        </g>
      )}
      {sorted.map(({ garment, colorHex, detail, hemCutCm = 0 }) => {
        const shape = garmentShape(body, garment, hemCutCm);
        return (
          <g key={garment.kind} strokeLinejoin="round" strokeLinecap="round">
            {shape.paths.map((path) => (
              <g key={path}>
                <path d={path} fill={colorHex} stroke="#212121" strokeOpacity="0.55" strokeWidth="0.45" />
                <path d={path} fill={`url(#${id}-shade)`} />
              </g>
            ))}
            <g fill="none" stroke="#1b1b1b" strokeWidth="0.6" opacity="0.3">
              {shape.folds.map((path) => <path key={path} d={path} />)}
            </g>
            <g fill="none" stroke={detail === "denim" ? "#e3b566" : "#1b1b1b"} strokeWidth="0.45" opacity={detail === "denim" ? 0.8 : 0.42}>
              {detailLines(body, garment, detail, hemCutCm).map((path) => <path key={path} d={path} />)}
            </g>
            {showHemLine && shape.hemLineY !== null && shape.hemHalfRange && [1, -1].map((side) => (
              <path key={side} d={`M${side * shape.hemHalfRange![0]} ${shape.hemLineY}H${side * shape.hemHalfRange![1]}`} stroke="#d32f2f" strokeWidth="0.8" strokeDasharray="2.2 1.4" />
            ))}
          </g>
        );
      })}
    </svg>
  );
}
