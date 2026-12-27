import { type ReactNode, useId } from "react";
import { bodyShapes, curve, landmarks, type Point } from "@/features/fit/shapes";

// 자세만 보여 주는 그림이라 누구에게나 같은 몸으로 그린다.
const body = { heightCm: 170, shoulderCm: 38, chestGirthCm: 88, waistGirthCm: 72, hipGirthCm: 94, inseamCm: 77 };
const mark = landmarks(body);
const front = bodyShapes(body);
/** 오른쪽을 보고 선 몸의 윤곽. 목 앞에서 발끝까지 내려갔다가 등으로 올라온다. */
const sideOutline: Point[] = [
  [3.6, 17], [4.2, 26], [7.4, 34], [10.6, 45], [9.6, 56], [8.2, 66], [9.6, 77], [9.4, 88], [8.8, 102], [7, 122], [5.6, 138], [3.8, 157], [7, 163], [15, 167], [15.4, 169.6],
  [-4.6, 169.6], [-5.6, 165], [-3.8, 156], [-7.6, 138], [-5, 123], [-8.8, 104], [-13, 88], [-11.6, 77], [-6.8, 65], [-9, 52], [-10.4, 41], [-8.6, 32], [-4.8, 25], [-4.4, 17],
];
const sideArm: Point[] = [[-5, 36], [-1, 32], [3.4, 37], [3.6, 52], [4, 66], [6.4, 84], [7, 92], [4.4, 96], [2.2, 91], [0.6, 82], [-3, 67], [-5, 52], [-5, 36]];

function Figure({ children }: { children: (fill: string) => ReactNode }) {
  const id = useId();
  return (
    <svg aria-hidden viewBox="-40 -2 80 178" className="h-48 w-full rounded-xl bg-sunlight py-2">
      <defs><linearGradient id={id} gradientUnits="userSpaceOnUse" x1="-26" x2="26"><stop offset="0" stopColor="#b5afa7" /><stop offset="0.45" stopColor="#f1eeea" /><stop offset="1" stopColor="#a39d95" /></linearGradient></defs>
      <ellipse cx="0" cy="170.6" rx="22" ry="2.6" fill="#000" opacity="0.12" />
      {children(`url(#${id})`)}
    </svg>
  );
}

/** 두 팔을 몸에서 조금 벌린 앞모습 */
export const FrontPose = () => (
  <Figure>{(fill) => (
    <g fill={fill}>
      {front.arms.map((path, index) => {
        const side = index === 0 ? 1 : -1;
        return <g key={path} transform={`rotate(${side * -14} ${side * (mark.shoulderHalf - 3)} ${mark.shoulder + 3})`}><path d={path} /><ellipse cx={front.hands[index].x} cy={front.hands[index].y} rx="2.9" ry="6.4" /></g>;
      })}
      <path d={front.torso} />
      <ellipse cx="0" cy={front.headY} rx={front.headRx} ry={front.headRy} />
    </g>
  )}</Figure>
);

/** 완전히 옆으로 선 모습 */
export const SidePose = () => (
  <Figure>{(fill) => (
    <g fill={fill}>
      <path d={`${curve(sideOutline)}Z`} />
      <path d="M-8.6 10C-8.6 3.6 -4.4 .6 .6 .6C5.6 .6 8 3.8 8.2 8L10.4 12.4L8.4 13.4L8 18.4C7.4 21.4 4 22 1.6 20.8C-4 20.6 -8.6 16 -8.6 10Z" />
      <path d={`${curve(sideArm)}Z`} fill="#bfb9b1" />
    </g>
  )}</Figure>
);
