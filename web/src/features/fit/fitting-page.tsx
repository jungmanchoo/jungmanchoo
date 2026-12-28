"use client";
import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BoxLoading } from "@/features/shell/loading";
import { ButtonLink, Empty } from "@/features/shell/ui";
import type { Garment3d } from "./dress-up";
import type { CameraStart } from "./fitting-link";

/** 웹캠 화면은 창을 꽉 채워 그리므로 높이를 정해 준다. 사이트의 위쪽 메뉴와 돌아가기 줄을 뺀 만큼이고, 아주 긴 창에서는 더 늘리지 않는다. */
const CAMERA_HEIGHT = "clamp(560px, 100dvh - 240px, 900px)";

/**
 * 사이즈 비교와 웹캠 화면. 그리는 일은 public/fitting/의 두 화면이 하고, 여기서는 사이트의 메뉴 아래에 끼워 넣는다.
 * camera가 있으면 비교를 건너뛰고 피팅룸을 연다. 아바타가 먼저 나오고, 위의 단추를 누르면 카메라를 켠다. 값은 옷이 상의인지 하의인지다. start가 있으면 열자마자 카메라를 켠다. under는 상의와 함께 입은 하의다.
 * 비교 화면은 내용만큼 길어져서, 안쪽에 따로 스크롤이 생기지 않는다.
 */
export function FittingPage({ productId, bodyId, garmentId, size, camera, start, under }: { productId: string; bodyId: string; garmentId: string; size: string; camera: "top" | "bottom" | null; start: CameraStart | null; under: Garment3d | null }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState<number | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const watch = useRef<ResizeObserver>(null);
  // 카메라 화면은 상의의 사이즈를 top과 ts로, 하의의 사이즈를 product와 size로 받는다. from이 있어야 하의의 사이즈를 따른다.
  const src = camera
    ? `/fitting/webcam_tryon.html?${new URLSearchParams({ body: bodyId, product: under?.garment ?? garmentId, ...(under && { size: under.size }), ...(camera === "top" ? { top: garmentId, ts: size } : { size }), item: productId, from: "mirror", ...(start && { [start]: "" }) })}`
    : `/fitting/fit_compare.html?${new URLSearchParams({ body: bodyId, product: garmentId, size, item: productId })}`;
  const canOpen = !!bodyId && !!garmentId;
  useEffect(() => {
    const listen = ({ origin, source, data }: MessageEvent) => {
      if (origin === window.location.origin && source === frame.current?.contentWindow && data?.fail) setState("failed");
    };
    window.addEventListener("message", listen);
    return () => { window.removeEventListener("message", listen); watch.current?.disconnect(); };
  }, []);

  // 안에서 비교 화면과 웹캠 화면을 오갈 때마다 불린다.
  const fitHeight = () => {
    watch.current?.disconnect();
    const page = frame.current?.contentDocument;
    if (!page) return;
    setState((now) => (now === "failed" ? now : "ready"));
    if (!page.documentElement.classList.contains("compare")) return setHeight(null);
    const measure = () => setHeight(Math.ceil(page.body.getBoundingClientRect().height));
    watch.current = new ResizeObserver(measure);
    watch.current.observe(page.body);
  };

  return (
    <div className="wrap pt-3 lg:pt-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4">
        <Link href={`/products/${productId}`} className="press -ml-1.5 inline-flex min-h-11 items-center gap-1 font-medium text-stone-600"><ChevronLeft size={19} />상품으로 돌아가기</Link>
        {camera && <Link href="/mirror" className="press inline-flex min-h-11 items-center font-medium underline underline-offset-4">다른 옷 입어 보기</Link>}
      </div>
      {!canOpen || state === "failed"
        ? <Empty title={canOpen ? "3D를 불러오지 못했어요" : "어느 옷을 볼지 알 수 없어요"}><ButtonLink href={`/products/${productId}`}>상품으로 돌아가기</ButtonLink></Empty>
        : <div className="relative">
          {state === "loading" && <BoxLoading className="absolute inset-0" />}
          <iframe ref={frame} title={camera ? "피팅룸" : "3D 사이즈 비교"} allow="camera; fullscreen" onLoad={fitHeight} style={{ height: height ?? CAMERA_HEIGHT }} className={`relative -mx-[3px] block w-[calc(100%+6px)] max-w-none ${height === null ? "rounded-2xl" : ""}`} src={src} />
        </div>}
    </div>
  );
}
