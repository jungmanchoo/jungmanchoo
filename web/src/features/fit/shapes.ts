import type { Cm, Garment } from "@/features/catalog/catalog-types";
import type { Body } from "./body";
import { SHOULDER_EASE_CM } from "./fit-rules";

/* 몸과 옷의 앞모습을 cm 단위 좌표로 그린다. 팀의 3D 컴포넌트가 오면 이 파일은 쓰지 않는다. */

type Point = [number, number];
const n = (value: number) => value.toFixed(2);
/** 둘레의 일부가 앞에서 보이는 너비가 된다. 둘레 1cm가 앞모습 절반 너비에서 차지하는 길이 */
const HALF_WIDTH = 0.178;

function curve(points: Point[], start = true): string {
  let path = `${start ? "M" : "L"}${n(points[0][0])} ${n(points[0][1])}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)];
    const [p1, p2] = [points[i], points[i + 1]];
    const p3 = points[Math.min(points.length - 1, i + 2)];
    path += `C${n(p1[0] + (p2[0] - p0[0]) / 7)} ${n(p1[1] + (p2[1] - p0[1]) / 7)} ${n(p2[0] - (p3[0] - p1[0]) / 7)} ${n(p2[1] - (p3[1] - p1[1]) / 7)} ${n(p2[0])} ${n(p2[1])}`;
  }
  return path;
}
/** 점들을 이은 선에서 앞쪽 일부(0~1)만 남긴다. */
function firstPart(points: Point[], part: number): Point[] {
  const at = part * (points.length - 1);
  const index = Math.min(Math.floor(at), points.length - 2);
  const [[x1, y1], [x2, y2]] = points.slice(index);
  return [...points.slice(0, index + 1), [x1 + (x2 - x1) * (at - index), y1 + (y2 - y1) * (at - index)]];
}
const flip = (points: Point[]): Point[] => points.map(([x, y]): Point => [-x, y]).reverse();

/** 오른쪽 윤곽을 뒤집어 붙여 좌우가 같은 닫힌 도형을 만든다. */
const mirrored = (right: Point[]) => `${curve(right)}${curve(flip(right), false)}Z`;

export function landmarks(body: Body) {
  const height = body.heightCm;
  return {
    chin: height * 0.128, shoulder: height * 0.182, chest: height * 0.275, waist: height * 0.395,
    hip: height * 0.495, crotch: height * 0.53, knee: height * 0.735, ankle: height * 0.95, floor: height,
    chestHalf: body.chestGirthCm * HALF_WIDTH, waistHalf: body.waistGirthCm * HALF_WIDTH, hipHalf: body.hipGirthCm * HALF_WIDTH,
    shoulderHalf: (body.shoulderCm + SHOULDER_EASE_CM) / 2,
  };
}

/** 팔을 따라 바깥쪽과 안쪽 가장자리의 점을 낸다. 몸의 팔과 옷의 소매가 함께 쓴다. */
function armEdges(body: Body, side: number, from: number, to: number, widths: [number, number], steps = 14) {
  const mark = landmarks(body);
  const start: Point = [mark.shoulderHalf - 3.4, mark.shoulder + 2.6];
  const elbow: Point = [mark.shoulderHalf + 5.2, mark.shoulder + body.heightCm * 0.17];
  const wrist: Point = [mark.shoulderHalf + 6.6, mark.shoulder + body.heightCm * 0.335];
  const at = (t: number): Point => [
    (1 - t) ** 2 * start[0] + 2 * t * (1 - t) * elbow[0] + t * t * wrist[0],
    (1 - t) ** 2 * start[1] + 2 * t * (1 - t) * elbow[1] + t * t * wrist[1],
  ];
  const outer: Point[] = [];
  const inner: Point[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = from + ((to - from) * i) / steps;
    const [x, y] = at(t);
    const [x2, y2] = at(t + 0.01);
    const size = Math.hypot(x2 - x, y2 - y);
    // 어깨 끝은 좁게 시작해서 몸판의 어깨선과 이어지게 한다.
    const shoulderTaper = Math.min(1, 0.3 + t * 5);
    const width = (widths[0] + ((widths[1] - widths[0]) * i) / steps) * shoulderTaper;
    outer.push([side * (x + ((y2 - y) / size) * width), y - ((x2 - x) / size) * width]);
    inner.push([side * (x - ((y2 - y) / size) * width), y + ((x2 - x) / size) * width]);
  }
  return { outer, inner: inner.reverse() };
}

export function bodyShapes(body: Body) {
  const m = landmarks(body);
  const foot = m.hipHalf * 0.5;
  const outline: Point[] = [
    [3.6, m.chin - 4], [4.4, m.chin + 3.5], [m.shoulderHalf * 0.55, m.shoulder - 1.8], [m.shoulderHalf - 1.5, m.shoulder + 0.8],
    [m.shoulderHalf - 0.6, m.shoulder + 4.5], [m.chestHalf + 0.6, m.chest], [m.waistHalf, m.waist], [m.hipHalf, m.hip],
    [m.hipHalf - 0.6, m.crotch + 6], [foot + 5.6, m.knee], [foot + 5.7, m.knee + body.heightCm * 0.07], [foot + 3.4, m.ankle],
    [foot + 5.4, m.floor - 1.4], [foot + 4.6, m.floor], [foot - 2.6, m.floor], [foot - 3, m.ankle],
    [foot - 4.8, m.knee + body.heightCm * 0.07], [foot - 4.6, m.knee], [1.2, m.crotch + 5], [0, m.crotch],
  ];
  const arms = [1, -1].map((side) => {
    const { outer, inner } = armEdges(body, side, 0, 1, [4.6, 2.5]);
    return `${curve(outer)}${curve(inner, false)}Z`;
  });
  const hands = [1, -1].map((side) => ({ x: side * (m.shoulderHalf + 6.9), y: m.shoulder + body.heightCm * 0.335 + 5 }));
  return { torso: mirrored(outline), arms, hands, headY: m.chin * 0.53, headRx: 7.4, headRy: m.chin * 0.5 };
}

/** 소매가 이보다 짧으면 민소매로 보고 소매를 그리지 않는다. */
const NO_SLEEVE_CM = 5;

type Drawn<T> = { [Key in keyof T]: T[Key] extends Cm ? number : T[Key] };
type DrawnGarment = Drawn<Garment>;
const usual = {
  top: { shoulderCm: 46, chestFlatCm: 53, sleeveCm: 60, lengthCm: 66 }, outer: { shoulderCm: 48, chestFlatCm: 57, sleeveCm: 61, lengthCm: 70 }, dress: { shoulderCm: 40, chestFlatCm: 48, sleeveCm: 40, lengthCm: 100 },
  pants: { waistFlatCm: 40, hipFlatCm: 51.5, hemFlatCm: 20, inseamCm: 83 }, skirt: { waistFlatCm: 36, hipFlatCm: 50, hemFlatCm: 60, lengthCm: 65 },
};
/** 모르는 치수는 흔한 치수로 채워 그린다. 그림에만 쓰고 핏 계산에는 쓰지 않는다. 몸에 입힐 때 바지 길이를 모르면 길거나 짧아 보이지 않게 그 사람의 다리 길이(legCm)로 그린다. */
export const drawable = (garment: Garment, legCm = usual.pants.inseamCm) => ({ ...garment, ...Object.fromEntries(Object.entries({ ...usual[garment.kind], ...(garment.kind === "pants" && { inseamCm: legCm }) }).map(([key, cm]) => [key, (garment as Record<string, unknown>)[key] ?? cm])) }) as DrawnGarment;
export const isUpper = (kind: Garment["kind"]) => kind === "top" || kind === "outer" || kind === "dress";

export type GarmentShape = { paths: string[]; folds: string[]; hemLineY: number | null; hemHalfRange: [number, number] | null };

export function garmentShape(body: Body, garment: DrawnGarment, hemCutCm = 0): GarmentShape {
  const m = landmarks(body);

  if (garment.kind === "top" || garment.kind === "outer" || garment.kind === "dress") {
    const lift = garment.kind === "outer" ? 1.1 : 0.5;
    const chestHalf = Math.max(garment.chestFlatCm * 2 * HALF_WIDTH, m.chestHalf + 0.6) + lift;
    const shoulderHalf = garment.shoulderCm / 2 + lift;
    const bottom = m.shoulder - 2 + garment.lengthCm;
    const isLong = bottom > m.crotch + 8;
    const waistHalf = Math.max(chestHalf * (garment.kind === "outer" ? 0.98 : 0.95), m.waistHalf + 1);
    const hemHalf = Math.max(chestHalf * (isLong ? 1.16 : 0.99), bottom > m.hip - 6 ? m.hipHalf + 1.2 + lift : 0);
    const looseness = garment.chestFlatCm * 2 - body.chestGirthCm;
    const armWidth = 5.4 + lift + Math.max(0, looseness) * 0.09;
    const reach = Math.min(1.04, (garment.sleeveCm + (garment.shoulderCm - body.shoulderCm - SHOULDER_EASE_CM) / 2) / (body.heightCm * 0.345));
    const sleeveWidths: [number, number] = [armWidth + 0.6, armWidth * 0.72];
    const armpitY = m.chest + 2 + Math.max(0, looseness) * 0.08;
    // 어깨가 몸보다 넓은 옷은 솔기가 옆으로 뜨지 않고 팔을 따라 내려온다.
    const over = Math.max(0, shoulderHalf - m.shoulderHalf);
    const isDropped = over > 0.8;
    const seamAt = 0.12 + Math.min(0.1, over / (body.heightCm * 0.345));
    const dropped = armEdges(body, 1, seamAt, seamAt + 0.1, sleeveWidths).outer[0];
    const tip: Point = isDropped ? dropped : [Math.min(shoulderHalf, m.shoulderHalf), m.shoulder + 0.6];
    const sleeveTop = isDropped ? seamAt : 0.2;
    /** 몸의 어깨 끝에서 팔 위의 한 점까지 둥글게 이어 주는 점들 */
    const cap = ([x, y]: Point): Point[] => [[m.shoulderHalf - 1.2, m.shoulder + 0.1], [(m.shoulderHalf + x) / 2 + 0.9, (m.shoulder + y) / 2 - 1.1]];
    const right: Point[] = [
      [6.6, m.shoulder - 4.4], [Math.min(tip[0], m.shoulderHalf) * 0.62, m.shoulder - 2.4], ...(isDropped ? cap(tip) : []), tip,
      [(tip[0] + chestHalf) / 2 - 0.9, (tip[1] + armpitY) / 2 + 1], [chestHalf, armpitY],
      ...(bottom > m.waist + 6 ? [[waistHalf, m.waist] as Point] : []), [hemHalf, bottom - 1.5], [hemHalf - 0.8, bottom],
    ];
    const neck = `C3.5 ${n(m.shoulder + 1.6)} -3.5 ${n(m.shoulder + 1.6)} -6.6 ${n(m.shoulder - 4.4)}`;
    const left = flip(right);
    const torso = `${curve([...right].reverse())}${neck}${curve([...left].reverse(), false)}Z`;
    // 소매는 어깨 끝에서 시작해 겨드랑이로 돌아와서 몸판과 한 벌로 이어진다.
    const { outer, inner } = armEdges(body, 1, sleeveTop, Math.max(reach, sleeveTop + 0.02), sleeveWidths);
    // 어깨만 덮는 짧은 소매는 둥근 어깨선을 소매 길이만큼만 따라가다 겨드랑이로 돌아온다.
    const isCap = !isDropped && reach < sleeveTop;
    const shoulder = isDropped ? [outer[0]] : firstPart([...cap(outer[0]), outer[0]], Math.min(1, Math.max(0.25, reach / sleeveTop)));
    const outside: Point[] = [[tip[0] - 1, tip[1] - 0.2], ...shoulder, ...(isCap ? [] : outer.slice(1))];
    const inside: Point[] = [...(isCap ? [] : inner.filter(([, y]) => y > armpitY + 2)), [chestHalf - 0.6, armpitY + 1], [chestHalf - 5, armpitY - 4]];
    const sleeves = (garment.sleeveCm < NO_SLEEVE_CM ? [] : [1, -1]).map((side) => {
      const turned = (points: Point[]) => points.map(([x, y]): Point => [side * x, y]);
      return `${curve(turned(outside))}${curve(turned(inside), false)}Z`;
    });
    const folds = looseness > 5
      ? [1, -1].flatMap((side) => [
          `M${n(side * (chestHalf - 1.6))} ${n(m.chest + 5)}q${n(side * -4)} 6 ${n(side * -5.4)} ${n(9 + looseness * 0.5)}`,
          `M${n(side * (hemHalf - 5))} ${n(bottom - 2)}q${n(side * -0.8)} -7 ${n(side * 1)} ${n(-8 - looseness * 0.4)}`,
        ])
      : [];
    return { paths: [...sleeves, torso], folds, hemLineY: null, hemHalfRange: null };
  }

  const waistY = m.waist + 0.5;
  const waistHalf = Math.max(garment.waistFlatCm * 2 * HALF_WIDTH, m.waistHalf) + 0.3;
  const hipHalf = Math.max(garment.hipFlatCm * 2 * HALF_WIDTH, m.hipHalf) + 0.4;

  if (garment.kind === "skirt") {
    const bottom = waistY + garment.lengthCm;
    const hemHalf = garment.hemFlatCm * HALF_WIDTH * 2 * 0.92;
    const right: Point[] = [[waistHalf, waistY], [hipHalf + 0.8, m.hip], [hemHalf, bottom - 1]];
    const hem = `Q0 ${n(bottom + 4)} ${n(-hemHalf)} ${n(bottom - 1)}`;
    const folds = [-0.78, -0.52, -0.26, 0, 0.26, 0.52, 0.78].map(
      (part) => `M${n(waistHalf * part)} ${n(waistY + 3)}Q${n(hipHalf * part)} ${n(m.hip)} ${n(hemHalf * part)} ${n(bottom + 1.2 - Math.abs(part) * 1.4)}`,
    );
    return { paths: [`${curve(right)}${hem}${curve([...right].reverse().map(([x, y]): Point => [-x, y]), false)}Z`], folds, hemLineY: null, hemHalfRange: null };
  }

  const fullBottom = m.crotch + garment.inseamCm - hemCutCm;
  const bottom = Math.min(fullBottom, m.floor - 0.3);
  const bunchCm = Math.max(0, fullBottom - (m.floor - 1.8));
  const center = m.hipHalf * 0.5 + 0.3;
  const hemHalf = Math.max(garment.hemFlatCm * 2 * HALF_WIDTH, 4.2) + bunchCm * 0.16;
  const kneeHalf = Math.max(6.2, (hemHalf + hipHalf * 0.5) / 2);
  const outerHem = center + hemHalf;
  const innerHem = Math.max(center - hemHalf, 0.5);
  const right: Point[] = [
    [waistHalf, waistY], [hipHalf, m.hip], [Math.max(hipHalf - 0.4, center + kneeHalf), m.crotch + 7], [center + kneeHalf, m.knee],
    [outerHem, bottom - 0.6],
  ];
  const inner: Point[] = [[innerHem, bottom], [Math.max(center - kneeHalf, 0.6), m.knee], [0.5, m.crotch + 6], [0, m.crotch + 1.6]];
  const folds = [1, -1].flatMap((side) => [
    `M${n(side * 1.4)} ${n(m.crotch + 1.4)}q${n(side * 4)} 1.6 ${n(side * 7.5)} -0.6`,
    ...(bunchCm > 0
      ? [2, 4.8, 7.8].slice(0, bunchCm > 2 ? 3 : 2).map(
          (up, index) => `M${n(side * (innerHem + 0.6))} ${n(bottom - up - 0.6)}q${n(side * hemHalf)} ${index % 2 ? 2.6 : 3} ${n(side * (hemHalf * 2 - 1.2))} ${index % 2 ? -0.8 : 0.4}`,
        )
      : []),
  ]);
  return {
    paths: [`${curve(right)}${curve(inner, false)}${curve(flip(inner), false)}${curve(flip(right), false)}Z`],
    folds, hemLineY: bottom, hemHalfRange: [Math.max(innerHem - 1, 0.8), outerHem + 1.5],
  };
}

/** 앞주름, 단추, 청바지 박음질처럼 옷마다 다른 선 */
export function detailLines(body: Body, garment: DrawnGarment, detail: string, hemCutCm = 0): string[] {
  const m = landmarks(body);
  if (garment.kind === "pants") {
    const center = m.hipHalf * 0.5 + 0.3;
    const bottom = Math.min(m.crotch + garment.inseamCm - hemCutCm, m.floor - 0.3);
    const waistHalf = Math.max(garment.waistFlatCm * 2 * HALF_WIDTH, m.waistHalf);
    const band = `M${n(-waistHalf)} ${n(m.waist + 4)}Q0 ${n(m.waist + 5)} ${n(waistHalf)} ${n(m.waist + 4)}M0 ${n(m.waist + 4.4)}V${n(m.crotch + 1)}`;
    const pockets = [1, -1].map((s) => `M${n(s * (waistHalf - 4))} ${n(m.waist + 4.8)}Q${n(s * (waistHalf - 2.6))} ${n(m.waist + 9)} ${n(s * (waistHalf + 1.4))} ${n(m.waist + 10.5)}`);
    const crease = detail === "crease" ? [1, -1].map((s) => `M${n(s * (center + 0.4))} ${n(m.waist + 5)}L${n(s * center)} ${n(bottom - 1)}`) : [];
    const stitch = detail === "denim" ? [1, -1].map((s) => `M${n(s * (center - 5))} ${n(bottom - 2.2)}h${n(s * 11)}`) : [];
    return [band, ...pockets, ...crease, ...stitch];
  }
  if (garment.kind === "skirt") return [];
  const bottom = m.shoulder - 2 + garment.lengthCm;
  if (detail === "knit") {
    const half = garment.chestFlatCm * 2 * HALF_WIDTH;
    return [`M${n(-half)} ${n(bottom - 5)}Q0 ${n(bottom - 4)} ${n(half)} ${n(bottom - 5)}`, `M-7.6 ${n(m.shoulder - 3.6)}C-4 ${n(m.shoulder + 3.8)} 4 ${n(m.shoulder + 3.8)} 7.6 ${n(m.shoulder - 3.6)}`];
  }
  if (detail === "plain") return [`M-7.6 ${n(m.shoulder - 3.6)}C-4 ${n(m.shoulder + 3.4)} 4 ${n(m.shoulder + 3.4)} 7.6 ${n(m.shoulder - 3.6)}`];
  if (detail === "shirt") return [`M0 ${n(m.shoulder + 1)}V${n(bottom)}`, `M-6.6 ${n(m.shoulder - 4.4)}L-7 ${n(m.shoulder + 4)}L0 ${n(m.shoulder + 1)}L7 ${n(m.shoulder + 4)}L6.6 ${n(m.shoulder - 4.4)}`];
  const lapelY = m.chest + (detail === "coat" ? 9 : 5);
  return [
    `M0.8 ${n(lapelY)}V${n(bottom)}`,
    `M-6.6 ${n(m.shoulder - 4.4)}L-11.5 ${n(m.shoulder + 5)}L-8.6 ${n(m.shoulder + 7)}L0.8 ${n(lapelY)}L8.6 ${n(m.shoulder + 7)}L11.5 ${n(m.shoulder + 5)}L6.6 ${n(m.shoulder - 4.4)}`,
    ...[1, -1].map((s) => `M${n(s * 7)} ${n(Math.min(bottom - 7, m.waist + 9))}h${n(s * 8)}`),
  ];
}
