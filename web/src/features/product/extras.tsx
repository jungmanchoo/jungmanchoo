"use client";
import { Eye, Gift, ScanFace, Sparkles } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { ProductDetail, ReviewFit, ReviewView } from "@/api/contract";
import type { Product } from "@/features/catalog/catalog-types";
import { ProductRow } from "@/features/catalog/product-card";
import { useProductList, useReviews } from "@/api/queries";
import { SERVER } from "@/api/server";
import { PostCard } from "@/features/community/community-page";
import { showLooklog } from "@/features/community/looklog";
import { useAway } from "@/features/shell/away";
import { reviewFitNames, useLife } from "@/features/shell/life-store";
import { BoxLoading, LoadFailed } from "@/features/shell/loading";
import { Bar, Stars, Tag } from "@/features/shell/parts";
import type { Member } from "@/features/shell/shop-store";
import { Choices } from "@/features/shell/ui";
import { shows } from "@/features/shell/unready";

/** 예약 판매면 보내는 날. 판매자가 정한 날이 먼저다. */
export const useReserveDate = ({ id, reserveShipDate }: Product): string | undefined => useLife((state) => state.marks[`reserve:${id}`]) || (reserveShipDate ? `${Number(reserveShipDate.slice(5, 7))}월 ${Number(reserveShipDate.slice(8, 10))}일` : undefined);

/** 지금 보는 사람 수와 남은 재고. 서버가 사람 수를 세지 않으면 숨긴다. */
export function LiveCount({ product, viewerCount, left, size }: { product: Product; viewerCount: number | null; left: number | null; size: string }) {
  const reserve = useReserveDate(product);
  const [count, setCount] = useState(viewerCount);
  const away = useAway();
  useEffect(() => {
    if (viewerCount === null || away) return;
    const timer = window.setInterval(() => setCount((now) => now && Math.max(2, now + (Math.random() > 0.5 ? 1 : -1))), 2600);
    return () => window.clearInterval(timer);
  }, [viewerCount, away]);
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-1">{count !== null && <span className="inline-flex items-center gap-1.5"><Eye size={18} /><span><b className="tabular-nums">{count}명</b>이 보고 있어요</span></span>}
      {left !== null && left > 0 && left <= 3 && <Tag tone="alert">{size} {left}벌 남음</Tag>}{reserve && <Tag tone="sun">예약 판매, {reserve}에 보내요</Tag>}</p>
  );
}

/** cameraHref가 있으면 이 옷을 입힌 채로 3D 피팅룸을 연다. 아직 3D가 없는 옷이면 입어 볼 수 있는 옷 목록으로 간다. */
export function MoreActions({ product, cameraHref }: { product: Product; cameraHref: string | null }) {
  const cell = "press flex min-h-14 items-center justify-center gap-2.5 rounded-xl px-4 py-2.5 font-bold";

  return (
    <div className="mt-3 grid auto-cols-fr grid-flow-col gap-2 text-[15px] sm:text-base">
      {shows.gift && (
        <Link href={`/gift/${product.id}`} className={`${cell} bg-stone-100 hover:bg-stone-200`}>
          <Gift size={19} />
          선물하기
        </Link>
      )}
      <Link href={cameraHref ?? `/mirror?product=${product.id}`} className={`${cell} bg-blue-600 text-white hover:bg-blue-700`}>
        <ScanFace size={24} className="shrink-0" />
        <span>3D 피팅룸{cameraHref && <span className="block text-[15px] font-normal">웹캠으로 아바타를 움직이거나 직접 입어 봐요</span>}</span>
      </Link>
    </div>
  );
}

const fitQuotes: Record<ReviewFit, string> = { small: "작다고", right: "맞는다고", large: "크다고" };
const fitEnds: Record<ReviewFit, string> = { small: "작아요", right: "맞아요", large: "커요" };

/**
 * 후기에서 고른 사이즈 의견. 예: "50명 중 38명이 사이즈가 맞는다고 했어요. " 고른 사람이 없으면 비운다.
 * 절반을 넘는 의견이 없으면 고른 의견을 모두 적는다. 예: "사이즈는 26명 중 맞아요 9명, 작아요 9명, 커요 8명이에요. "
 */
function sizeWords(reviews: ReviewView[]): string {
  const fits = reviews.flatMap(({ fit }) => fit ?? []);
  const countOf = (fit: ReviewFit) => fits.filter((item) => item === fit).length;
  const order = (["right", "small", "large"] as const).toSorted((a, b) => countOf(b) - countOf(a));
  const [most] = order;
  if (fits.length === 0) return "";
  if (countOf(most) * 2 > fits.length) return `${fits.length}명 중 ${countOf(most)}명이 사이즈가 ${fitQuotes[most]} 했어요. `;
  return `사이즈는 ${fits.length}명 중 ${order.filter((fit) => countOf(fit) > 0).map((fit) => `${fitEnds[fit]} ${countOf(fit)}명`).join(", ")}이에요. `;
}

export function ReviewList({ product, similarBodies, member }: { product: Product; similarBodies: ProductDetail["similarBodies"]; member: Member | null }) {
  const { data: reviews, error, refetch } = useReviews(product.id);
  const posts = useLife((state) => state.posts).filter((post) => Object.values(post.outfit).some((choice) => choice?.productId === product.id)).slice(0, 4);
  const { marks, mark } = useLife();
  const [near, setNear] = useState<"all" | "near">("all");
  if (!reviews) return <><h2 className="mb-4 text-2xl font-black">후기</h2>{error ? <LoadFailed what="후기를" error={error} onRetry={() => void refetch()} /> : <BoxLoading />}</>;
  const shown = reviews.filter(({ heightCm }) => near === "all" || (heightCm !== null && Math.abs(heightCm - (member?.info.heightCm ?? 0)) <= 4));
  return (
    <>
      <h2 className="text-2xl font-black">후기 {reviews.length}</h2>
      {reviews.length > 1 && <div className="mt-4 rounded-2xl bg-sunlight p-5"><p className="flex items-center gap-2 font-black"><Sparkles size={19} />후기 요약</p><p className="mt-1 text-lg">{sizeWords(reviews)}별점은 평균 {(reviews.reduce((sum, { stars }) => sum + stars, 0) / reviews.length).toFixed(1)}점이에요.</p></div>}
      {member && similarBodies && <div className="mt-4 flex items-center gap-4 rounded-2xl border-2 border-stone-300 p-5"><span className="flex-1 text-lg">나와 비슷한 몸 {similarBodies.total}명 중 <b>{similarBodies.count}명이 {similarBodies.size} 사이즈</b>를 골랐어요</span><span className="flex w-28"><Bar percent={(similarBodies.count / similarBodies.total) * 100} /></span></div>}
      {showLooklog && posts.length > 0 && <ul className="diary mt-6 grid grid-cols-2 items-start gap-5 rounded-2xl p-5 pt-7 sm:grid-cols-3">{posts.map((post) => <li key={post.id}><PostCard post={post} /></li>)}</ul>}
      {reviews.length === 0 ? <p className="mt-4 rounded-xl bg-stone-100 px-5 py-8 text-center">새로 들어온 옷이라 아직 후기가 없어요.</p> : <>
        {member && <div className="mt-6"><Choices hideLegend legend="후기 고르기" value={near} onChange={setNear} options={[{ value: "all", label: "모두" }, { value: "near", label: "나와 비슷한 키" }]} /></div>}
        <ul className="mt-4 border-t-2 border-ink">
          {/* 연습 서버는 이름이 같은 두 사람의 후기에 같은 번호를 준다. */}
          {shown.map((review) => { const key = `reviewReport:${review.id}`; return (
            <li key={review.id + review.text} className="grid gap-x-8 gap-y-1 border-b border-stone-200 py-5 sm:grid-cols-[190px_minmax(0,1fr)]">
              <p><b>{review.name}</b> <span className="text-stone-600">{review.heightCm !== null && `키 ${review.heightCm}cm, `}{review.size} 구매</span></p>
              <div><Stars value={review.stars} /><p className="mt-1 whitespace-pre-line text-[17px] wrap-anywhere">{review.fit && <b>사이즈가 {reviewFitNames[review.fit]}. </b>}{review.text}</p>{review.answer && <p className="mt-2 rounded-xl bg-stone-100 px-4 py-3"><b>{product.brand}</b> {review.answer}</p>}{!SERVER && !review.mine && <button type="button" disabled={!!marks[key]} onClick={() => mark(key, "yes")} className="min-h-11 text-[15px] text-stone-600 underline underline-offset-4 disabled:no-underline">{marks[key] ? "신고했어요" : "신고"}</button>}</div>
            </li>); })}
          {shown.length === 0 && <li className="py-8 text-center">비슷한 키의 후기가 아직 없어요.</li>}
        </ul></>}
    </>
  );
}

/** 또래가 많이 산 옷. 나이대별 주문 수를 세는 일이라 AI라고 부르지 않는다. */
export function AgeRow({ product, member }: { product: Product; member: Member | null }) {
  const age = Math.floor((member?.info.age ?? 27) / 10) * 10;
  const { data } = useProductList({ boughtWith: product.id, limit: 8 });
  if (!data?.items.length) return null;
  return <section className="mt-16"><h2 className="mb-5 text-2xl font-black">{age}대가 함께 많이 산 옷</h2><ProductRow products={data.items} /></section>;
}
