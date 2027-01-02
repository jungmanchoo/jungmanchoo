"use client";
import { Check } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { AccountFrame } from "./account-parts";
import { tellUnready } from "./notice";
import { sunButton } from "./order-parts";

type View = "front" | "side";
const names: Record<View, string> = { front: "앞모습", side: "옆모습" };
/** 피그마의 사람 모양. 실제로 찍을 때 쓰는 외곽선은 member/pose-guide.tsx에 따로 있다. */
const Person = ({ view }: { view: View }) => view === "front"
  ? <><circle cx="100" cy="44" r="30" /><path d="M84 74L60 90Q44 97 40 114L21 212Q18 228 30 231Q40 232 43 220L60 146L59 214L55 408Q55 420 66 420H86Q96 420 96 409L100 244L104 409Q104 420 114 420H134Q145 420 145 408L141 214L140 146L157 220Q160 232 170 231Q182 228 179 212L160 114Q156 97 140 90L116 74z" /></>
  : <><ellipse cx="102" cy="44" rx="27" ry="30" /><path d="M88 73Q72 94 73 132L79 198Q72 230 80 262L84 408Q84 420 95 420H128Q134 416 124 408L121 262Q127 222 120 192L124 132Q123 92 112 73z" /></>;

/** 임시: 몸이 외곽선에 맞는지 보는 기능이 아직 없어서, 시간이 지나면 다음으로 넘어간다. man은 비친 몸의 모습과 자리 */
const shots: { tip: string; rim: View; man: View; at?: string; fits?: boolean }[] = [
  { tip: "외곽선에 몸을 맞춰주세요", rim: "front", man: "front", at: "translate(34 14) scale(.96)" },
  { tip: "한 걸음 뒤로 가주세요", rim: "front", man: "front", at: "translate(-22 -8) scale(1.22)" },
  { tip: "좋아요, 그대로 계세요", rim: "front", man: "front", fits: true },
  { tip: "이제 옆으로 서주세요", rim: "side", man: "front" },
  { tip: "좋아요, 그대로 계세요", rim: "side", man: "side", fits: true },
];
const SHOT_MS = 2000, MEASURE_MS = 2500;

/** 새 디자인의 체형 촬영. 모양만 있고 카메라를 켜지 않는다. 명세는 docs/specs/web-v2.md의 "가입한 뒤" */
export function JoinCameraPage() {
  const router = useRouter();
  /** 임시: 주소에 camera=off를 적으면 카메라를 못 쓸 때의 모양이 나온다. */
  const [isOff, setIsOff] = useState(useSearchParams().get("camera") === "off");
  const [nth, setNth] = useState(0);
  const shot = shots.at(nth);
  useEffect(() => {
    if (isOff) return;
    const timer = window.setTimeout(() => {
      if (nth < shots.length) setNth(nth + 1);
      // 내 스타일을 만들면 그리로 보낸다. 뒤로 가도 촬영이 다시 시작되지 않게 기록을 바꿔 쓴다.
      else { tellUnready("스타일 리포트는"); router.replace("/v2"); }
    }, nth < shots.length ? SHOT_MS : MEASURE_MS);
    return () => window.clearTimeout(timer);
  }, [isOff, nth, router]);

  const center = "flex flex-1 flex-col items-center justify-center p-5 text-center text-white";
  return (
    <AccountFrame title="체형 촬영" sub="외곽선에 몸을 맞추면 저절로 찍어요" note="촬영하는 모습만 보여 드려요. 카메라를 켜지 않고 찍지도 않아요." backTo="/v2/join/result" width="max-w-190" onSkip={nth < shots.length ? () => router.push("/v2") : undefined}>
      <div className="grid gap-3 lg:grid-cols-[180px_minmax(0,1fr)] lg:items-start lg:gap-5">
        <ol aria-label="찍는 순서" className="grid grid-cols-2 gap-2 lg:grid-cols-1">
          {(Object.keys(names) as View[]).map((view) => {
            const isNow = shot?.rim === view, isDone = !shot || (view === "front" && shot.rim === "side");
            return <li key={view} aria-current={isNow ? "step" : undefined} className="flex h-15 items-center justify-center gap-3 rounded-[14px] border border-ink/12 font-bold aria-[current]:border-ink aria-[current]:bg-ink aria-[current]:text-white lg:h-30"><svg aria-hidden viewBox="0 0 200 440" fill="currentColor" className={`h-9.5 w-4.5 lg:h-23 lg:w-10.5 ${isNow ? "text-sun" : ""}`}><Person view={view} /></svg>{names[view]}{isDone && <Check size={20} strokeWidth={2.4} aria-label="찍음" />}</li>;
          })}
        </ol>
        <div className="flex h-[max(420px,calc(100dvh-330px))] flex-col overflow-hidden rounded-[20px] bg-[radial-gradient(circle_at_50%_35%,#4a94ca,#2a71a8_60%,#14466e)] lg:h-[clamp(420px,calc(100dvh-300px),600px)]">
          {isOff ? <div role="alert" className={center}><b className="text-xl">카메라를 쓸 수 없어요</b><span className="mt-1.5">브라우저 설정에서 카메라를 허용해주세요</span><button type="button" onClick={() => setIsOff(false)} className={`${sunButton} press mt-5 h-12 px-4 text-ink`}>다시 시도하기</button></div>
            : !shot ? <div role="status" className={center}><svg aria-hidden viewBox="0 0 40 40" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="size-10 animate-spin"><path d="M20 4a16 16 0 1 1-16 16" /></svg><b className="mt-4.5 text-xl">치수를 재고 있어요</b><span className="mt-1.5">다 재면 스타일 리포트가 열려요</span></div>
            : <>
              <p role="status" className={`flex min-h-18 shrink-0 items-center justify-center px-4 text-center text-[21px] font-bold leading-tight tracking-[-0.03em] lg:text-[26px] ${shot.fits ? "bg-sun" : "bg-ink text-white"}`}>{shot.tip}</p>
              <svg viewBox="-60 0 320 440" role="img" aria-label="카메라에 비친 모습과 외곽선 예시" className="min-h-0 w-full flex-1 py-3.5">
                <g fill="#fff" fillOpacity=".5" transform={shot.at}><Person view={shot.man} /></g>
                <g fill="none" stroke="var(--color-sun)" strokeWidth={shot.fits ? 9 : 4} strokeDasharray={shot.fits ? undefined : "14 10"} strokeLinecap="round" strokeLinejoin="round" transform="translate(-8 -9) scale(1.08 1.04)"><Person view={shot.rim} /></g>
              </svg>
            </>}
        </div>
      </div>
    </AccountFrame>
  );
}
