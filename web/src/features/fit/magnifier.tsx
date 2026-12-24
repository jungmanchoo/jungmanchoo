"use client";
import { X, ZoomIn } from "lucide-react";
import { type KeyboardEvent, type PointerEvent, type ReactNode, useRef, useState } from "react";

const LENS_PX = 210;
const zooms = [2, 3, 4] as const;
/** 손가락에 가리지 않게 돋보기를 손가락 위로 올린다. */
const TOUCH_LIFT_PX = 100;

type Spot = { x: number; y: number; width: number; height: number };

/** 그림 위에 돋보기를 띄운다. 마우스나 손가락, 방향키로 원하는 곳에 옮겨 본다. */
export function Magnifier({ children, className = "" }: { children: ReactNode; className?: string }) {
  const frame = useRef<HTMLDivElement>(null);
  const [spot, setSpot] = useState<Spot | null>(null);
  const [zoom, setZoom] = useState<(typeof zooms)[number]>(2);

  const moveTo = (x: number, y: number) => {
    const { width, height } = frame.current!.getBoundingClientRect();
    setSpot({ x: Math.min(width, Math.max(0, x)), y: Math.min(height, Math.max(0, y)), width, height });
  };
  const toggle = () => {
    if (spot) return setSpot(null);
    const { width, height } = frame.current!.getBoundingClientRect();
    moveTo(width / 2, height / 2);
  };
  const follow = (event: PointerEvent) => {
    if (!spot) return;
    const box = frame.current!.getBoundingClientRect();
    moveTo(event.clientX - box.left, event.clientY - box.top - (event.pointerType === "touch" ? TOUCH_LIFT_PX : 0));
  };
  const step = (event: KeyboardEvent) => {
    if (!spot) return;
    if (event.key === "Escape") return setSpot(null);
    const by = { ArrowLeft: [-20, 0], ArrowRight: [20, 0], ArrowUp: [0, -20], ArrowDown: [0, 20] }[event.key];
    if (!by) return;
    event.preventDefault();
    moveTo(spot.x + by[0], spot.y + by[1]);
  };

  return (
    <div className={`relative ${className}`} onKeyDown={step}>
      <div ref={frame} onPointerMove={follow} onPointerDown={follow} className={`relative overflow-hidden rounded-2xl ${spot ? "cursor-none touch-none" : ""}`}>
        {children}
        {spot && (
          <div aria-hidden inert className="pointer-events-none absolute z-2 overflow-hidden rounded-full border-4 border-ink bg-white shadow-xl"
            style={{ width: LENS_PX, height: LENS_PX, left: spot.x - LENS_PX / 2, top: spot.y - LENS_PX / 2 }}>
            <div className="absolute left-0 top-0 origin-top-left" style={{ width: spot.width, height: spot.height, transform: `translate(${LENS_PX / 2 - 4 - spot.x * zoom}px, ${LENS_PX / 2 - 4 - spot.y * zoom}px) scale(${zoom})` }}>{children}</div>
          </div>
        )}
      </div>
      <div className="absolute right-3 top-3 z-3 flex flex-col items-end gap-2">
        <button type="button" aria-pressed={!!spot} aria-label={spot ? "돋보기 끄기" : "돋보기"} onClick={toggle} className="flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full border-2 border-ink bg-white font-bold sm:px-4">
          {spot ? <X size={20} /> : <ZoomIn size={20} />}<span className="max-sm:hidden">돋보기</span>
        </button>
        {spot && zooms.map((value) => <button key={value} type="button" aria-label={`${value}배로 보기`} aria-pressed={zoom === value} onClick={() => setZoom(value)} className="size-11 rounded-full border-2 border-stone-300 bg-white font-bold aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white">{value}배</button>)}
      </div>
    </div>
  );
}
