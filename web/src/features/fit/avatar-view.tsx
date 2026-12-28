"use client";
import { type RefObject, useEffect, useRef, useState } from "react";
import { Button } from "@/features/shell/ui";

/** 나란히 선 아바타들. 하나를 돌리면 나머지도 같이 돈다. */
export type AvatarGroup = { frames: Set<HTMLIFrameElement>; turned: { view: number[]; look: number[] } | null };

/** 이만큼 기다려도 안 나오면 못 불러온 것으로 본다. 느린 컴퓨터에서 8초쯤 걸려서 넉넉히 잡은 임시 값 */
const WAIT_MS = 45_000;

const send = (frame: HTMLIFrameElement | null, message: object) => frame?.contentWindow?.postMessage(message, window.location.origin);

/**
 * 3D 아바타 하나. 그리는 일은 public/fitting/webcam_tryon.html이 하고, 여기서는 그 화면을 배경 없이(shop) 끼워 넣는다.
 * wearing이 null이면 옷 없이 몸만 보여 준다(bare).
 */
export function AvatarView({ bodyId, wearing, label, group, className }: { bodyId: string; wearing: { garment: string; size: string } | null; label: string; group: RefObject<AvatarGroup>; className: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [tries, setTries] = useState(0);
  const src = `/fitting/webcam_tryon.html?${new URLSearchParams({ embed: "", shop: "", body: bodyId, ...(wearing ? { product: wearing.garment, size: wearing.size } : { bare: "" }) })}`;

  useEffect(() => {
    const own = frame.current;
    if (!own) return;
    const all = group.current;
    setState("loading");
    all.frames.add(own);
    const late = setTimeout(() => setState("failed"), WAIT_MS);
    const listen = ({ origin, source, data }: MessageEvent) => {
      if (origin !== window.location.origin || source !== own.contentWindow || !data) return;
      if (data.fail) { clearTimeout(late); setState("failed"); }
      if (data.ready) {
        clearTimeout(late);
        send(own, { act: "stand", kind: "", space: false, ...all.turned });
        setState("ready");
      }
      if (data.view && data.look) {
        all.turned = { view: data.view, look: data.look };
        for (const other of all.frames) if (other !== own) send(other, all.turned);
      }
    };
    window.addEventListener("message", listen);
    return () => { clearTimeout(late); window.removeEventListener("message", listen); all.frames.delete(own); };
  }, [src, tries, group]);

  // 화면 밖에 있는 동안은 그리기를 쉰다.
  useEffect(() => {
    const own = frame.current;
    if (state !== "ready" || !own) return;
    const watch = new IntersectionObserver(([entry]) => send(own, { rest: !entry.isIntersecting }));
    watch.observe(own);
    return () => watch.disconnect();
  }, [state, src]);

  return (
    <div className={`relative ${className}`}>
      {state === "failed"
        ? <div role="alert" className="grid h-full place-content-center justify-items-center gap-3 text-center"><p>3D 아바타를 불러오지 못했어요.</p><Button tone="line" onClick={() => { setState("loading"); setTries((count) => count + 1); }}>다시 불러오기</Button></div>
        : <>
          <iframe key={`${src} ${tries}`} ref={frame} src={src} title={label} className={`size-full transition-opacity duration-300 ${state === "ready" ? "" : "opacity-0"}`} />
          {state === "loading" && <p role="status" className="absolute inset-0 grid animate-pulse place-items-center text-center text-stone-600 motion-reduce:animate-none">3D 아바타를 불러오는 중</p>}
        </>}
    </div>
  );
}
