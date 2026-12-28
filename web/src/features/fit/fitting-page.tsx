"use client";
import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useProduct } from "@/api/queries";
import { findProduct } from "@/features/catalog/products";
import { useLife } from "@/features/shell/life-store";
import { slotOf, useShop } from "@/features/shell/shop-store";
import { BoxLoading } from "@/features/shell/loading";
import { ButtonLink, Empty } from "@/features/shell/ui";
import type { Garment3d } from "./dress-up";
import type { CameraStart } from "./fitting-link";
import { hemCapNote, splitMend } from "./mending";
import { pickScene, type Scene } from "./scene";

/** 웹캠 화면은 창을 꽉 채워 그리므로 높이를 정해 준다. 사이트의 위쪽 메뉴와 돌아가기 줄을 뺀 만큼이고, 아주 긴 창에서는 더 늘리지 않는다. */
const CAMERA_HEIGHT = "clamp(560px, 100dvh - 240px, 900px)";

/**
 * 사이즈 비교와 웹캠 화면. 그리는 일은 public/fitting/의 두 화면이 하고, 여기서는 사이트의 메뉴 아래에 끼워 넣는다.
 * camera가 있으면 비교를 건너뛰고 피팅룸을 연다. 열자마자 카메라를 켠다. 값은 옷이 상의인지 하의인지고, start가 없으면(3D 피팅룸) 아바타가 내 동작을 따라 하는 화면부터 켠다. under는 상의와 함께 입은 하의다.
 * mend는 옷장에 수선해서 저장한 옷의 고친 곳이다. 비교 화면에서 "수선 후 옷장에 저장"을 누르면 룩북에 넣고 옷장에서 입혀 둔다.
 * color는 상품 화면에서 고른 색이고, 저장한 옷에 적는다.
 * 비교 화면은 내용만큼 길어져서, 안쪽에 따로 스크롤이 생기지 않는다.
 */
export function FittingPage({ productId, bodyId, garmentId, size, camera, start, under, mend, color }: { productId: string; bodyId: string; garmentId: string; size: string; camera: "top" | "bottom" | null; start: CameraStart | null; under: Garment3d | null; mend: { text: string; isTop: boolean } | null; color: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState<number | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const watch = useRef<ResizeObserver>(null);
  // 카메라 화면은 상의의 사이즈를 top과 ts로, 하의의 사이즈를 product와 size로 받는다. from이 있어야 하의의 사이즈를 따른다.
  // 옷장과 최근 본 옷을 보고 어울리는 장소와 동작부터 보여 준다. 화면이 다시 열리지 않게 처음 한 번만 고른다.
  const { data, isPending } = useProduct(productId);
  const product = data?.product;
  const { recent, owned, wearing } = useShop();
  const [savedNote, setSavedNote] = useState<string | null>(null);
  const [scene, setScene] = useState<Scene | null>(null);
  if (!scene && !isPending) setScene(pickScene([product], [...recent, ...owned.map((item) => item.productId), ...Object.values(wearing).map((item) => item?.productId)].map((id) => (id ? findProduct(id) : null))));
  const spot: Record<string, string> = scene && scene.room !== "fitting" ? { place: scene.room } : {};
  const src = camera
    ? `/fitting/webcam_tryon.html?${new URLSearchParams({ body: bodyId, product: under?.garment ?? garmentId, ...(under && { size: under.size }), ...(camera === "top" ? { top: garmentId, ts: size } : { size }), item: productId, from: "mirror", ...(mend && { mend: mend.text, mendw: mend.isTop ? "top" : "low" }), ...spot, [start ?? "follow"]: "" })}`
    : `/fitting/fit_compare.html?${new URLSearchParams({ body: bodyId, product: garmentId, size, item: productId, ...spot, ...(scene && { do: scene.act }) })}`;
  const wear = useShop((state) => state.wear);
  const { looks, put } = useLife();
  const canOpen = !!bodyId && !!garmentId;
  useEffect(() => {
    const listen = ({ origin, source, data }: MessageEvent) => {
      if (origin !== window.location.origin || source !== frame.current?.contentWindow) return;
      if (data?.fail) setState("failed");
      // 3D 파일의 사이즈 "M"은 사이트에서 "M(30)"일 수 있다.
      const garment = product?.sizes.find(({ size }) => size === data?.keep?.size || size.replace(/\(.*\)$/, "") === data?.keep?.size);
      if (!product || !garment || typeof data.keep.mend !== "string") return;
      const colorName = (product.colors.find(({ name }) => name === color) ?? product.colors[0]).name;
      const choice = { productId, size: garment.size, colorName, ...splitMend(data.keep.mend, product.kind) };
      const slot = slotOf(product.kind);
      // 저장 공간이 차거나 막히면 오류가 난다. 저장됐는지를 비교 화면에 알려야 "저장했어요"라고 적는다
      let isKept = true;
      try {
        put({ looks: [{ id: crypto.randomUUID(), name: `수선한 ${garment.size}`, outfit: { [slot]: choice } }, ...looks] });
        wear(slot, choice);
      } catch {
        isKept = false;
        // 화면에만 남은 옷은 도로 뺀다
        try { put({ looks }); } catch { /* 이번에도 저장 공간에는 못 쓴다 */ }
      }
      setSavedNote(isKept ? hemCapNote(data.keep.mend, product.kind) : null);
      frame.current?.contentWindow?.postMessage({ kept: { size: data.keep.size, isKept } }, window.location.origin);
    };
    window.addEventListener("message", listen);
    return () => window.removeEventListener("message", listen);
  }, [product, productId, color, wear, looks, put]);
  useEffect(() => () => watch.current?.disconnect(), []);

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
        <p role="status" className="font-medium">{savedNote}</p>
      </div>
      {!canOpen || state === "failed"
        ? <Empty title={canOpen ? "3D를 불러오지 못했어요" : "어느 옷을 볼지 알 수 없어요"}><ButtonLink href={`/products/${productId}`}>상품으로 돌아가기</ButtonLink></Empty>
        : <div className="relative">
          {state === "loading" && <BoxLoading className={scene ? "absolute inset-0" : "h-[clamp(560px,70dvh,900px)]"} />}
          {scene && <iframe ref={frame} title={camera ? "피팅룸" : "3D 사이즈 비교"} allow="camera; fullscreen" onLoad={fitHeight} style={{ height: height ?? CAMERA_HEIGHT }} className={`relative -mx-[3px] block w-[calc(100%+6px)] max-w-none ${height === null ? "rounded-2xl" : ""}`} src={src} />}
        </div>}
    </div>
  );
}
