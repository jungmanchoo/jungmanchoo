"use client";
import { Eye, Gift, ScanFace, Sparkles, ZoomIn } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { ProductDetail } from "@/api/contract";
import type { Product, ProductColor } from "@/features/catalog/catalog-types";
import { reviewsOf } from "@/features/catalog/products";
import type { Review } from "@/features/catalog/sample-products";
import { ProductRow } from "@/features/catalog/product-card";
import { useProductList } from "@/api/queries";
import { PostCard } from "@/features/community/community-page";
import { showLooklog } from "@/features/community/looklog";
import { useAway } from "@/features/shell/away";
import { useLife } from "@/features/shell/life-store";
import { Bar, Stars, Tag } from "@/features/shell/parts";
import type { Member } from "@/features/shell/shop-store";
import { Button, Choices, Sheet } from "@/features/shell/ui";
import { shows } from "@/features/shell/unready";

export const reviewKey = (productId: string, name: string) => `${productId}:${name}`;
/** 예약 판매면 보내는 날. 판매자가 정한 날이 먼저다. */
export const useReserveDate = ({ id, reserveShipDate }: Product): string | undefined => useLife((state) => state.marks[`reserve:${id}`]) || (reserveShipDate ? `${Number(reserveShipDate.slice(5, 7))}월 ${Number(reserveShipDate.slice(8, 10))}일` : undefined);

export function useReviews(product: Product): (Review & { fit?: string })[] {
  const { reviews, marks } = useLife();
  return [...reviews.filter((review) => review.productId === product.id), ...reviewsOf(product.id)].filter((review) => !marks[`hide:${reviewKey(product.id, review.name)}`]);
}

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

const fabricOf = (detail: Product["detail"]) => ({
  knit: { thick: 70, stretch: 80, sheer: 10, line: "repeating-linear-gradient(60deg,#0002 0 3px,transparent 3px 8px),repeating-linear-gradient(-60deg,#fff3 0 3px,transparent 3px 8px)" },
  denim: { thick: 85, stretch: 15, sheer: 0, line: "repeating-linear-gradient(45deg,#fff3 0 2px,transparent 2px 5px)" },
  coat: { thick: 95, stretch: 10, sheer: 0, line: "repeating-linear-gradient(20deg,#0001 0 2px,transparent 2px 4px),repeating-linear-gradient(110deg,#fff2 0 1px,transparent 1px 4px)" },
  shirt: { thick: 35, stretch: 10, sheer: 25, line: "repeating-linear-gradient(0deg,#0001 0 1px,transparent 1px 4px),repeating-linear-gradient(90deg,#0001 0 1px,transparent 1px 4px)" },
})[detail as "knit"] ?? { thick: 55, stretch: 35, sheer: 5, line: "repeating-linear-gradient(135deg,#0001 0 1px,transparent 1px 4px)" };

export function MoreActions({ product, color, mirrorHref }: { product: Product; color: ProductColor; mirrorHref: string }) {
  const [open, setOpen] = useState(false);
  const [pull, setPull] = useState(0);
  const fabric = fabricOf(product.detail);
  const cell = "press flex min-h-13 items-center justify-center gap-2 rounded-xl bg-stone-100 font-bold hover:bg-stone-200";
  return (
    <>
      <div className="mt-3 grid auto-cols-fr grid-flow-col gap-2 text-[15px] sm:text-base">{shows.gift && <Link href={`/gift/${product.id}`} className={cell}><Gift size={19} />선물하기</Link>}<Link href={mirrorHref} className={cell}><ScanFace size={19} />거울로 보기</Link><button type="button" onClick={() => setOpen(true)} className={cell}><ZoomIn size={19} />원단 보기</button></div>
      <Sheet title={product.fabric} open={open} onClose={() => setOpen(false)} action={<Button className="w-full" onClick={() => setOpen(false)}>닫기</Button>}>
        {open && <><div className="overflow-hidden rounded-2xl bg-stone-100"><div className="mx-auto h-56" style={{ width: "62%", background: `${fabric.line}, ${color.hex}`, transform: `scaleX(${1 + (pull / 100) * (fabric.stretch / 100) * 0.6})` }} /></div>
          <label className="mt-3 block font-bold">당겨 보기<input type="range" min={0} max={100} value={pull} onChange={(event) => setPull(Number(event.target.value))} className="h-11 w-full accent-ink" /></label>
          <dl className="grid gap-2">{([["두께", fabric.thick], ["늘어남", fabric.stretch], ["비침", fabric.sheer]] as const).map(([label, value]) => <div key={label} className="flex items-center gap-4"><dt className="w-16">{label}</dt><dd className="flex flex-1"><Bar percent={value} /></dd></div>)}</dl></>}
      </Sheet>
    </>
  );
}

export function ReviewList({ product, similarBodies, member }: { product: Product; similarBodies: ProductDetail["similarBodies"]; member: Member | null }) {
  const reviews = useReviews(product);
  const posts = useLife((state) => state.posts).filter((post) => Object.values(post.outfit).some((choice) => choice?.productId === product.id)).slice(0, 4);
  const { marks, mark } = useLife();
  const [near, setNear] = useState<"all" | "near">("all");
  const shown = reviews.filter((review) => near === "all" || Math.abs(review.heightCm - (member?.info.heightCm ?? 0)) <= 4);
  return (
    <>
      <h2 className="text-2xl font-black">후기 {reviews.length}</h2>
      {reviews.length > 1 && <div className="mt-4 rounded-2xl bg-sunlight p-5"><p className="flex items-center gap-2 font-black"><Sparkles size={19} />후기 요약</p><p className="mt-1 text-lg">{reviews[0].text.split(". ")[0].replace(/\.$/, "")}라는 말이 있어요. 별점은 평균 {(reviews.reduce((sum, { stars }) => sum + stars, 0) / reviews.length).toFixed(1)}점이에요.</p></div>}
      {member && similarBodies && <div className="mt-4 flex items-center gap-4 rounded-2xl border-2 border-stone-300 p-5"><span className="flex-1 text-lg">나와 비슷한 몸 {similarBodies.total}명 중 <b>{similarBodies.count}명이 {similarBodies.size} 사이즈</b>를 골랐어요</span><span className="flex w-28"><Bar percent={(similarBodies.count / similarBodies.total) * 100} /></span></div>}
      {showLooklog && posts.length > 0 && <ul className="diary mt-6 grid grid-cols-2 items-start gap-5 rounded-2xl p-5 pt-7 sm:grid-cols-3">{posts.map((post) => <li key={post.id}><PostCard post={post} /></li>)}</ul>}
      {reviews.length === 0 ? <p className="mt-4 rounded-xl bg-stone-100 px-5 py-8 text-center">새로 들어온 옷이라 아직 후기가 없어요.</p> : <>
        {member && <div className="mt-6"><Choices hideLegend legend="후기 고르기" value={near} onChange={setNear} options={[{ value: "all", label: "모두" }, { value: "near", label: "나와 비슷한 키" }]} /></div>}
        <ul className="mt-4 border-t-2 border-ink">
          {shown.map((review) => { const key = `reviewReport:${product.id}:${review.name}`; return (
            <li key={review.name + review.text} className="grid gap-x-8 gap-y-1 border-b border-stone-200 py-5 sm:grid-cols-[190px_minmax(0,1fr)]">
              <p><b>{review.name}</b> <span className="text-stone-600">{review.heightCm > 0 && `키 ${review.heightCm}cm, `}{review.size} 구매</span></p>
              <div><Stars value={review.stars} /><p className="mt-1 text-[17px]">{review.fit && <b>사이즈가 {review.fit}. </b>}{review.text}</p>{marks[`answer:${reviewKey(product.id, review.name)}`] && <p className="mt-2 rounded-xl bg-stone-100 px-4 py-3"><b>{product.brand}</b> {marks[`answer:${reviewKey(product.id, review.name)}`]}</p>}<button type="button" disabled={!!marks[key]} onClick={() => mark(key, "yes")} className="min-h-11 text-[15px] text-stone-600 underline underline-offset-4 disabled:no-underline">{marks[key] ? "신고했어요" : "신고"}</button></div>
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
