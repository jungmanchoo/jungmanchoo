"use client";
import { useState } from "react";
import { findProduct } from "@/features/catalog/products";
import { reviewKey } from "@/features/product/extras";
import { useLife, type WrittenReview } from "@/features/shell/life-store";
import { Page, Stars, Tag } from "@/features/shell/parts";
import { Button, ButtonLink, Choices, Empty } from "@/features/shell/ui";
import { SellerGate } from "./seller-gate";
import { useWork } from "./work-store";

function ReviewCard({ review }: { review: WrittenReview }) {
  const { marks, mark } = useLife();
  const key = reviewKey(review.productId, review.name);
  const answer = marks[`answer:${key}`];
  const reported = marks[`reviewReport:${key}`];
  const [text, setText] = useState("");
  return (
    <li className={`rounded-2xl border-2 p-5 ${answer || reported ? "border-stone-300" : "border-ink"}`}>
      <div className="flex flex-wrap items-center gap-3"><b className="text-lg">{findProduct(review.productId)?.name} {review.size}</b><Stars value={review.stars} /><Tag>사이즈가 {review.fit}</Tag></div>
      <p className="mt-2 text-lg">{review.text}</p><p className="text-stone-600">{review.name} 님</p>
      {answer ? <p className="mt-3 rounded-xl bg-stone-100 px-4 py-3"><b>판매자 답글</b> {answer}</p> : reported ? <p className="mt-3 font-bold">운영자에게 확인을 부탁했어요.</p> : (
        <form className="mt-4" onSubmit={(event) => { event.preventDefault(); if (text.trim()) mark(`answer:${key}`, text.trim()); }}>
          <input aria-label="답글" maxLength={200} value={text} onChange={(event) => setText(event.target.value)} className="field" />
          <div className="mt-3 flex justify-end gap-2"><Button tone="line" onClick={() => mark(`reviewReport:${key}`, "yes")}>거짓 후기 신고</Button><Button type="submit" disabled={!text.trim()}>답글 달기</Button></div>
        </form>
      )}
    </li>
  );
}

function Reviews() {
  const { shop, listings } = useWork();
  const { reviews, marks } = useLife();
  const [tab, setTab] = useState<"open" | "low" | "all">("open");
  const own = new Set(listings.filter((listing) => listing.shopName === shop?.name).map(({ id }) => id));
  const mine = reviews.filter((review) => own.has(review.productId));
  const isOpen = (review: WrittenReview) => { const key = reviewKey(review.productId, review.name); return !marks[`answer:${key}`] && !marks[`reviewReport:${key}`]; };
  const left = mine.filter(isOpen).length;
  const shown = mine.filter((review) => tab === "all" || (tab === "low" ? review.stars <= 3 : isOpen(review)));
  return (
    <Page title={left > 0 ? `새 후기 ${left}개` : "새 후기가 없어요"}>
      <Choices hideLegend legend="후기" value={tab} onChange={setTab} options={[{ value: "open", label: "미답변" }, { value: "low", label: "별점 3점 이하" }, { value: "all", label: `전체 ${mine.length}` }]} />
      {shown.length === 0 ? <div className="mt-6"><Empty title="여기에 있는 후기가 없어요"><ButtonLink href="/seller" tone="line">판매자 홈으로</ButtonLink></Empty></div>
        : <ul className="mt-6 grid gap-4">{shown.map((review) => <ReviewCard key={reviewKey(review.productId, review.name)} review={review} />)}</ul>}
    </Page>
  );
}
export const SellerReviewsPage = () => <SellerGate><Reviews /></SellerGate>;
