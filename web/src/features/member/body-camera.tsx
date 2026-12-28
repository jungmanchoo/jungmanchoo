"use client";
import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/features/shell/ui";
import { PoseGuide, type View } from "./pose-guide";
import { shrink } from "./shrink";

/** 앞모습은 전신이 나오는 자리까지 가서 설 시간, 옆모습은 그 자리에서 돌아설 시간이다. */
const SECONDS: Record<View, number> = { front: 10, side: 5 };
const guides: Record<View, string> = { front: "외곽선에 맞춰 서 주세요", side: "이제 옆으로 서 주세요" };

/** 가로로 넓은 카메라는 외곽선(가로 4, 세로 5) 옆을 잘라 낸다. 뒤에 있는 사람과 물건이 덜 찍힌다. */
const widthOf = (video: HTMLVideoElement) => Math.min(video.videoWidth, Math.round(video.videoHeight * 0.8));

/** 보이는 만큼만 찍는다. 화면은 거울처럼 뒤집혀 있지만 사진은 뒤집지 않는다. */
async function take(video: HTMLVideoElement) {
  const width = widthOf(video);
  return shrink(await createImageBitmap(video, Math.floor((video.videoWidth - width) / 2), 0, width, video.videoHeight));
}

function problemOf(error: unknown) {
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError") return "카메라 권한이 꺼져 있어요. 주소창에서 카메라를 허용하거나 사진을 골라 주세요.";
  if (name === "NotFoundError") return "카메라를 찾지 못했어요. 사진을 골라 주세요.";
  if (name === "NotReadableError") return "다른 앱이 카메라를 쓰고 있어요. 그 앱을 끄거나 사진을 골라 주세요.";
  return "카메라를 켜지 못했어요. 사진을 골라 주세요.";
}

/** 카메라를 켜고 앞모습과 옆모습을 잇달아 찍는다. 이 컴포넌트가 사라지면 카메라도 꺼진다. 영상은 어디에도 보내거나 저장하지 않는다. */
export function BodyCamera({ onDone, onClose }: { onDone: (photos: Record<View, string>) => void; onClose: (problem?: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const front = useRef("");
  const close = useRef(onClose);
  const [aspect, setAspect] = useState(0.8);
  // 찍을 모습과 남은 초. 시작하기 전에는 null
  const [turn, setTurn] = useState<{ view: View; left: number } | null>(null);
  const view = turn?.view ?? "front";

  useEffect(() => { close.current = onClose; });

  useEffect(() => {
    let gone = false;
    let stream: MediaStream | undefined;
    const stop = () => stream?.getTracks().forEach((track) => track.stop());
    void (async () => {
      try {
        // HTTPS나 localhost가 아니면 mediaDevices가 없다.
        if (!navigator.mediaDevices) return close.current("이 주소에서는 카메라를 켤 수 없어요. 사진을 골라 주세요.");
        stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: "user", width: { ideal: 1920 }, height: { ideal: 1080 } } });
        // 권한을 묻는 사이에 화면을 떠났으면 바로 끈다.
        if (gone || !video.current) return stop();
        stream.getVideoTracks()[0]?.addEventListener("ended", () => close.current("카메라가 꺼졌어요. 다시 찍거나 사진을 골라 주세요."));
        video.current.srcObject = stream;
        dialog.current?.showModal();
        await video.current.play();
      } catch (error) {
        stop();
        if (!gone) close.current(problemOf(error));
      }
    })();
    return () => { gone = true; stop(); };
  }, []);

  useEffect(() => {
    if (!turn) return;
    let gone = false;
    const timer = setTimeout(async () => {
      if (turn.left > 1) return setTurn({ ...turn, left: turn.left - 1 });
      try {
        const photo = await take(video.current!);
        if (gone) return;
        if (turn.view === "side") return onDone({ front: front.current, side: photo });
        front.current = photo;
        setTurn({ view: "side", left: SECONDS.side });
      } catch {
        if (!gone) close.current("사진을 찍지 못했어요. 다시 찍거나 사진을 골라 주세요.");
      }
    }, 1000);
    return () => { gone = true; clearTimeout(timer); };
    // 부모가 다시 그려져도 초를 처음부터 세지 않게 turn만 본다.
  }, [turn]);

  return (
    <dialog ref={dialog} aria-label="카메라로 찍기" onClose={() => onClose()} className="m-0 h-dvh max-h-none w-full max-w-none bg-white text-ink">
      <div className="flex h-full flex-col gap-4 p-4 md:flex-row md:items-center md:justify-center md:gap-12 md:p-6">
        <button type="button" aria-label="닫기" onClick={() => onClose()} className="absolute right-4 top-4 z-10 grid size-11 place-items-center rounded-full bg-white hover:bg-stone-100"><X size={24} /></button>
        <div className="grid min-h-0 flex-1 place-items-center [container-type:size] md:h-full md:max-w-[60vw]">
          {/* 찍히는 만큼만 보이게, 칸이 좁아도 사진의 비율을 지킨다. */}
          <div className="relative overflow-hidden rounded-2xl bg-stone-100" style={{ aspectRatio: aspect, width: `min(100cqw, ${aspect * 100}cqh)` }}>
            <video ref={video} muted playsInline onResize={(event) => setAspect(widthOf(event.currentTarget) / event.currentTarget.videoHeight)} className="size-full -scale-x-100 object-cover" />
            <PoseGuide view={view} className="absolute inset-0 size-full text-sun drop-shadow-[0_0_2px_#000]" />
          </div>
        </div>
        <div className="flex items-center justify-between gap-4 md:w-[34vw] md:max-w-md md:flex-col md:items-start">
          <p role="status" className="text-balance text-2xl font-black md:text-5xl md:leading-tight">{guides[view]}</p>
          {turn
            ? <p role="timer" className="text-8xl font-black leading-none tabular-nums md:text-[min(44vh,26vw)]">{turn.left}</p>
            : <Button className="shrink-0" onClick={() => setTurn({ view: "front", left: SECONDS.front })}>{SECONDS.front}초 뒤 찍기</Button>}
        </div>
      </div>
    </dialog>
  );
}
