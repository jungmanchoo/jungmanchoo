"use client";
import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { BoxLoading } from "@/features/shell/loading";
import { ButtonLink, Empty } from "@/features/shell/ui";
import powder from "@/features/home/scenes/powder.webp";

/** 웹캠 화면은 창을 꽉 채워 그리므로 높이를 정해 준다. 사이트의 위쪽 메뉴와 돌아가기 줄을 뺀 만큼이고, 아주 긴 창에서는 더 늘리지 않는다. */
const CAMERA_HEIGHT = "clamp(560px, 100dvh - 240px, 900px)";

/**
 * 사이즈 비교와 웹캠 화면. 그리는 일은 public/fitting/의 두 화면이 하고, 여기서는 사이트의 메뉴 아래에 끼워 넣는다.
 * 비교 화면은 내용만큼 길어져서, 안쪽에 따로 스크롤이 생기지 않는다.
 */
export function FittingPage({ productId, bodyId, garmentId, size }: { productId: string; bodyId: string; garmentId: string; size: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState<number | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const watch = useRef<ResizeObserver>(null);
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
    // 홈의 "색으로 고르기"와 같은 가루 배경(public/fitting/look.css)
    page.documentElement.style.setProperty("--powder", `url(${powder.src})`);
    setState((now) => (now === "failed" ? now : "ready"));
    if (!page.documentElement.classList.contains("compare")) return setHeight(null);
    const measure = () => setHeight(Math.ceil(page.body.getBoundingClientRect().height));
    watch.current = new ResizeObserver(measure);
    watch.current.observe(page.body);
  };

  return (
    <div className="wrap pt-3 lg:pt-5">
      <Link href={`/products/${productId}`} className="press -ml-1.5 mb-3 inline-flex min-h-11 items-center gap-1 font-medium text-stone-600"><ChevronLeft size={19} />상품으로 돌아가기</Link>
      {!canOpen || state === "failed"
        ? <Empty title={canOpen ? "3D를 불러오지 못했어요" : "어느 옷을 볼지 알 수 없어요"}><ButtonLink href={`/products/${productId}`}>상품으로 돌아가기</ButtonLink></Empty>
        : <div className="relative">
          {state === "loading" && <BoxLoading className="absolute inset-0" />}
          <iframe ref={frame} title="3D 사이즈 비교" allow="camera; fullscreen" onLoad={fitHeight} style={{ height: height ?? CAMERA_HEIGHT }} className={`relative -mx-[3px] block w-[calc(100%+6px)] max-w-none ${height === null ? "rounded-2xl" : ""}`}
            src={`/fitting/fit_compare.html?${new URLSearchParams({ body: bodyId, product: garmentId, size, item: productId })}`} />
        </div>}
    </div>
  );
}
