"use client";
import { type RefObject, useEffect, useRef, useState } from "react";
import type { AvatarGroup } from "@/features/fit/avatar-view";

/** 아바타의 오른쪽 아래에 작게 겹치는 "천과 몸 사이" 단면. 사이즈 비교 화면과 같은 그림이고, 아바타 창(webcam_tryon.html)이 그린 것을 옮겨 보여 준다. */
export function FeelPanel({ group }: { group: RefObject<AvatarGroup> }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [isDrawn, setIsDrawn] = useState(false);
  useEffect(() => {
    const timer = window.setInterval(() => {
      const [frame] = group.current.frames, own = canvas.current;
      const map = frame?.contentDocument?.querySelector<HTMLCanvasElement>("#spaceMap");
      // 아직 그리지 않은 그림판은 높이가 250이다.
      if (!own || !map || map.height === 250) { setIsDrawn(false); return; }
      if (own.width !== map.width || own.height !== map.height) { own.width = map.width; own.height = map.height; }
      const pen = own.getContext("2d")!;
      pen.clearRect(0, 0, own.width, own.height);
      pen.drawImage(map, 0, 0);
      setIsDrawn(true);
    }, 200);
    return () => window.clearInterval(timer);
  }, [group]);
  return (
    <figure hidden={!isDrawn} className="pointer-events-none absolute bottom-3 right-3 w-[190px] rounded-lg bg-white/85 px-1 py-1.5 text-center">
      <figcaption className="text-xs font-bold">천과 몸 사이</figcaption>
      <canvas ref={canvas} role="img" aria-label="천과 몸 사이의 단면" className="mt-0.5 w-full" />
    </figure>
  );
}
