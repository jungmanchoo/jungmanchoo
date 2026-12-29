"use client";
import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useAddToCart, useProduct } from "@/api/queries";
import { findProduct } from "@/features/catalog/products";
import type { Room } from "@/features/fit/scene";
import { useLife } from "@/features/shell/life-store";
import { slotOf, useShop } from "@/features/shell/shop-store";
import { BoxLoading } from "@/features/shell/loading";
import { ButtonLink, Empty } from "@/features/shell/ui";
import type { Garment3d } from "./dress-up";
import { guessesGirth } from "./body";
import { bestFit } from "./fit-rules";
import { fileSize, useAvatar } from "./fitting-list";
import type { CameraStart } from "./fitting-link";
import { OtherClothes } from "./other-clothes";
import { bestMended, type Mends, myFit, splitMend } from "./mending";
import { pickScene, type Scene } from "./scene";

/** 비교 화면이 추천한 사이즈를 담는 단추. 단추는 안쪽 화면(guest.js)에 있고, 글과 하는 일은 여기서 정한다. colorName은 상품 화면에서 고른 색이다. */
function useBuy(productId: string, pick: string | null, colorName: string) {
  const router = useRouter();
  const add = useAddToCart();
  const { data } = useProduct(productId);
  const size = pick && data?.product.sizes.find((garment) => fileSize(garment.size, [pick]))?.size;
  if (!data || !size) return { text: null, isOff: true, run: () => {} };
  const { colors } = data.product;
  const color = colors.find(({ name }) => name === colorName) ?? (colors.length === 1 ? colors[0] : null);
  // 어느 색을 살지 모르면 대신 고르지 않고 상품 화면에서 고르게 한다.
  if (!color) return { text: "상품에서 색 고르기", isOff: false, run: () => router.push(`/products/${productId}`) };
  if (data.stock.find((item) => item.size === size && item.colorName === color.name)?.left === 0) return { text: `${pick} 품절`, isOff: true, run: () => {} };
  if (add.isSuccess) return { text: "장바구니 보기", isOff: false, run: () => router.push("/cart") };
  return { text: add.isError ? "담지 못했어요. 다시 담기" : `${pick} 장바구니에 담기`, isOff: add.isPending, run: () => add.mutate({ productId, size, colorName: color.name, hemCutCm: 0 }) };
}

/** 웹캠 화면은 창을 꽉 채워 그리므로 높이를 정해 준다. 사이트의 위쪽 메뉴와 돌아가기 줄을 뺀 만큼이고, 아주 긴 창에서는 더 늘리지 않는다. */
const CAMERA_HEIGHT = "clamp(560px, 100dvh - 240px, 900px)";
/** 옷장에서 온 웹캠 화면은 아래에 갈아입을 옷이 한눈에 보이게 그만큼 낮춘다. 임시 값 */
const CHANGE_HEIGHT = "clamp(480px, 100dvh - 390px, 900px)";
/** 카메라와 아바타를 먼저 불러오고 갈아입을 옷을 받는다. 임시 값 */
const CHANGE_AFTER_MS = 4000;

/**
 * 사이즈 비교와 웹캠 화면. 그리는 일은 public/fitting/의 두 화면이 하고, 여기서는 사이트의 메뉴 아래에 끼워 넣는다.
 * camera가 있으면 비교를 건너뛰고 피팅룸을 연다. 열자마자 카메라를 켠다. 값은 옷이 상의인지 하의인지고, start가 없으면 아바타가 내 동작을 따라 하는 화면부터 켠다. under는 상의와 함께 입은 하의다.
 * 옷장에서 왔으면(isFromCloset) 옷장으로 돌아가고, 장소는 옷장에서 고른 place를 쓴다.
 * 이때는 화면 아래에서 다른 옷으로 바로 갈아입을 수 있다(other-clothes.tsx).
 * mend는 옷장에 수선해서 저장한 옷의 고친 곳이다. 비교 화면에서 "수선 후 옷장에 저장"을 누르면 룩북에 넣고 옷장에서 입혀 둔다.
 * color는 상품 화면에서 고른 색이고, 저장한 옷과 장바구니에 적는다.
 * 비교 화면은 내용만큼 길어져서, 안쪽에 따로 스크롤이 생기지 않는다.
 */
export function FittingPage({ productId, bodyId, garmentId, size, camera, start, under, mend, color, place, isFromCloset }: { productId: string; bodyId: string; garmentId: string; size: string; camera: "top" | "bottom" | null; start: CameraStart | null; under: Garment3d | null; mend: { text: string; isTop: boolean } | null; color: string; place: Room | "none" | null; isFromCloset: boolean }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState<number | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  /** 비교 화면에서 웹캠 화면으로 넘어갔는지. 이때는 상품이 아니라 비교 화면으로 돌아간다 */
  const [isInCamera, setIsInCamera] = useState(false);
  const watch = useRef<ResizeObserver>(null);
  // 카메라 화면은 상의의 사이즈를 top과 ts로, 하의의 사이즈를 product와 size로 받는다. from이 있어야 하의의 사이즈를 따른다.
  // 옷장과 최근 본 옷을 보고 어울리는 장소와 동작부터 보여 준다. 화면이 다시 열리지 않게 처음 한 번만 고른다.
  const { data, isPending } = useProduct(productId);
  const product = data?.product;
  const { member, recent, owned, wearing } = useShop();
  const [scene, setScene] = useState<Scene | null>(null);
  if (!scene && !isPending) setScene(pickScene([product], [...recent, ...owned.map((item) => item.productId), ...Object.values(wearing).map((item) => item?.productId)].map((id) => (id ? findProduct(id) : null))));
  const spot: Record<string, string> = place ? place !== "fitting" ? { place } : {} : scene && scene.room !== "fitting" ? { place: scene.room } : {};
  const src = camera
    ? `/fitting/webcam_tryon.html?${new URLSearchParams({ body: bodyId, product: under?.garment ?? garmentId, ...(under && { size: under.size }), ...(camera === "top" ? { top: garmentId, ts: size } : { size }), item: productId, from: "mirror", ...(mend && { mend: mend.text, mendw: mend.isTop ? "top" : "low" }), ...spot, [start ?? "follow"]: "" })}`
    : `/fitting/fit_compare.html?${new URLSearchParams({ body: bodyId, product: garmentId, size, item: productId, ...spot, ...(scene && { do: scene.act }), ...(scene?.isDefault && { default: "1" }) })}`;
  const wear = useShop((state) => state.wear);
  const { looks, put } = useLife();
  // 안쪽 화면이 새로 열리면 같은 사이즈를 다시 알려 온다. 그때도 단추를 다시 그리게 객체로 둔다.
  const [pick, setPick] = useState<{ size: string | null }>({ size: null });
  const buy = useBuy(productId, pick.size, color);
  // 추천 사이즈는 상품 화면처럼 손님의 치수로 고른다. 비교 화면은 아바타의 몸으로 재서 그대로 두면 다른 사이즈를 권할 수 있다. 수선 길이도 손님의 치수로 재게 사이즈마다 여유를 함께 넘긴다. 같은 창 안에서만 주고받고 주소에는 적지 않는다.
  const avatar = useAvatar(product, bodyId);
  const best = member && product ? bestFit(member.body, product, member.preference) : null;
  const canPick = !camera && !!avatar && !!best?.known;
  const mySize = canPick && best.wearable ? avatar.sizes.get(best.garment.size) ?? best.garment.size : null;
  // 무엇을 고칠지는 비교 화면이 정한다(fit_compare.html의 mends). 그 답을 받아, 고친 치수로 다시 고른 사이즈를 돌려준다.
  const [mends, setMends] = useState<Mends>({});
  const fileOf = (name: string) => avatar?.sizes.get(name);
  const mendedSize = canPick ? bestMended(member!.body, product!, member!.preference, ({ size }) => mends[fileOf(size) ?? ""]) : null;
  const mine = canPick ? JSON.stringify({
    size: mySize, after: mendedSize && fileOf(mendedSize), basis: avatar.basis, isGuessed: guessesGirth(member!),
    sizes: Object.fromEntries(product!.sizes.flatMap((garment) => { const file = fileOf(garment.size) ?? (garment === best.garment ? garment.size : null); return file ? [[file, myFit(member!.body, garment, member!.preference)]] : []; })),
  }) : null;
  const press = useEffectEvent(() => { if (!buy.isOff) buy.run(); });
  const canOpen = !!bodyId && !!garmentId;
  useEffect(() => {
    const listen = ({ origin, source, data }: MessageEvent) => {
      if (origin !== window.location.origin || source !== frame.current?.contentWindow) return;
      if (data?.fail) setState("failed");
      if (data && "pick" in data) setPick({ size: data.pick });
      if (data?.buy) press();
      if (data?.mends) setMends(data.mends);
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
      frame.current?.contentWindow?.postMessage({ kept: { size: data.keep.size, isKept } }, window.location.origin);
    };
    window.addEventListener("message", listen);
    return () => window.removeEventListener("message", listen);
  }, [product, productId, color, wear, looks, put]);
  useEffect(() => () => watch.current?.disconnect(), []);
  useEffect(() => { frame.current?.contentWindow?.postMessage({ buy: { text: buy.text, isOff: buy.isOff } }, window.location.origin); }, [pick, buy.text, buy.isOff]);

  useEffect(() => { if (mine) frame.current?.contentWindow?.postMessage({ mine: JSON.parse(mine) }, window.location.origin); }, [pick, mine]);

  // 안에서 비교 화면과 웹캠 화면을 오갈 때마다 불린다.
  const fitHeight = () => {
    watch.current?.disconnect();
    const page = frame.current?.contentDocument;
    if (!page) return;
    setState((now) => (now === "failed" ? now : "ready"));
    setIsInCamera(!camera && !page.documentElement.classList.contains("compare"));
    if (!page.documentElement.classList.contains("compare")) return setHeight(null);
    const measure = () => setHeight(Math.ceil(page.body.getBoundingClientRect().height));
    watch.current = new ResizeObserver(measure);
    watch.current.observe(page.body);
  };

  const canChange = !!camera && isFromCloset && !!member;
  const [isLater, setIsLater] = useState(false);
  useEffect(() => {
    if (!canChange || state !== "ready") return;
    const timer = window.setTimeout(() => setIsLater(true), CHANGE_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, [canChange, state]);

  const back = isFromCloset ? { href: "/closet", label: "옷장으로 돌아가기" } : { href: `/products/${productId}`, label: "상품으로 돌아가기" };
  const backStyle = "press -ml-1.5 inline-flex min-h-11 items-center gap-1 font-medium text-stone-600";
  return (
    <div className="wrap pt-3 lg:pt-5">
      <div className="mb-3">
        {isInCamera
          ? <button type="button" onClick={() => frame.current?.contentWindow?.location.replace(src)} className={backStyle}><ChevronLeft size={19} />사이즈 비교로 돌아가기</button>
          : <Link href={back.href} className={backStyle}><ChevronLeft size={19} />{back.label}</Link>}
      </div>
      {!canOpen || state === "failed"
        ? <Empty title={canOpen ? "3D를 불러오지 못했어요" : "어느 옷을 볼지 알 수 없어요"}><ButtonLink href={back.href}>{back.label}</ButtonLink></Empty>
        : <div className="relative">
          {state === "loading" && <BoxLoading className={scene ? "absolute inset-0" : "h-[clamp(560px,70dvh,900px)]"} />}
          {scene && <iframe ref={frame} title={camera ? "피팅룸" : "3D 사이즈 비교"} allow="camera; fullscreen" onLoad={fitHeight} style={{ height: height ?? (canChange ? CHANGE_HEIGHT : CAMERA_HEIGHT) }} className={`relative -mx-[3px] block w-[calc(100%+6px)] max-w-none ${height === null ? "rounded-2xl" : ""}`} src={src} />}
          {canChange && isLater && <OtherClothes member={member} bodyId={bodyId} first={camera === "top" ? { top: { garment: garmentId, size }, bottom: under } : { top: null, bottom: { garment: garmentId, size } }} frame={frame} />}
        </div>}
    </div>
  );
}
