"use client";
import type { Body, Sex } from "@/features/fit/body";
import { type BodyType, bodyTypeOf } from "@/features/fit/body-type";

const descriptions: Record<BodyType, string> = {
  A: "엉덩이 쪽으로 넓어지는 선이에요.",
  X: "허리가 들어간 선이에요.",
  H: "어깨부터 엉덩이까지 곧은 선이에요.",
  O: "허리가 둥근 선이에요.",
  V: "가슴 쪽으로 넓어지는 선이에요.",
};

/** 그림의 어깨, 허리, 엉덩이 반폭. 작은 그림에서도 구분되게 실제보다 차이를 크게 그린다. */
const widths: Record<BodyType, readonly [number, number, number]> = {
  A: [7, 5.5, 10.5],
  X: [9.5, 4.5, 9.5],
  H: [8, 7.5, 8],
  O: [8, 11, 8.5],
  V: [11, 6.5, 6.5],
};

function Silhouette({ type }: { type: BodyType }) {
  const [shoulder, waist, hip] = widths[type];
  const [left, right] = [-1, 1].map((side) => (half: number) => 16 + side * half);
  const d = `M${left(shoulder)} 16Q${left(shoulder)} 13 ${left(shoulder - 3)} 13H${right(shoulder - 3)}Q${right(shoulder)} 13 ${right(shoulder)} 16C${right(shoulder)} 20 ${right(waist)} 20 ${right(waist)} 25S${right(hip)} 29 ${right(hip)} 34L${right(hip - 2.5)} 48H18L16.8 37H15.2L14 48H${left(hip - 2.5)}L${left(hip)} 34C${left(hip)} 29 ${left(waist)} 30 ${left(waist)} 25S${left(shoulder)} 20 ${left(shoulder)} 16Z`;
  return <svg aria-hidden viewBox="4 0 24 48" className="h-14 w-7 shrink-0" fill="currentColor"><circle cx="16" cy="6" r="5" /><path d={d} /></svg>;
}

/** 몸의 비율을 가까운 두 체형 사이의 막대로 보여 준다. */
export function BodyTypeBar({ sex, body, guessed, shown, waiting = false }: { sex: Sex; body: Body; guessed: boolean; shown?: BodyType; waiting?: boolean }) {
  const fit = bodyTypeOf(sex, body, shown);
  const between = fit.position >= 0.45 && fit.position <= 0.55;
  // 3D 체형은 cm 차이로, 막대는 비율로 고르므로 다르면 아래 문장과 어긋나 설명을 숨긴다.
  const described = !between && (!shown || shown === bodyTypeOf(sex, body).nearest);
  const pair = `${fit.left}형과 ${fit.right}형`;
  const headline = between ? `${pair} 사이예요` : `${fit.nearest}형에 가까워요`;
  const nearLeft = fit.nearest === fit.left;
  const near = "font-bold text-ink";
  const far = "text-stone-600";
  return (
    <section className={waiting ? "invisible" : undefined}>
      <h2 className="text-xl font-black">체형</h2>
      <p className="mt-1 text-2xl font-black">{headline}</p>
      <div role="img" aria-label={between ? `${pair} 사이` : `${pair} 가운데 ${fit.nearest}형에 가까움`} className="mt-3">
        <div className="flex items-center gap-2">
          <div className={`flex items-center gap-1 ${nearLeft ? near : far}`}><Silhouette type={fit.left} /><span className="whitespace-nowrap">{fit.left}형</span></div>
          <div className="relative h-2.5 min-w-0 flex-1 rounded-full bg-stone-200">
            <div className="absolute inset-y-0 left-3 right-3">
              <span className="absolute top-1/2 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-ink bg-sun" style={{ left: `${fit.position * 100}%` }} />
            </div>
          </div>
          <div className={`flex items-center gap-1 ${nearLeft ? far : near}`}><span className="whitespace-nowrap">{fit.right}형</span><Silhouette type={fit.right} /></div>
        </div>
      </div>
      {/* 줄을 빼면 치수를 고치는 동안 아래 단추가 밀려 다른 치수를 누르게 되므로, 할 말이 없어도 자리는 둔다. */}
      <p className="mt-2">{described ? descriptions[fit.nearest] : "\u00a0"}</p>
      {guessed && <p className="mt-1 text-sm text-stone-600">짐작한 치수가 있어서 실제와 다를 수 있어요.</p>}
    </section>
  );
}
