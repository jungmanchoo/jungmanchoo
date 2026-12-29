"use client";
import { useState } from "react";
import type { RepairShop } from "@/api/contract";
import { useRepairReviews, useWriteRepairReview } from "@/api/queries";
import { BoxLoading, LoadFailed } from "@/features/shell/loading";
import { Stars } from "@/features/shell/parts";
import { Button, Sheet } from "@/features/shell/ui";

export function ShopReviews({ shop, onClose }: { shop: RepairShop; onClose: () => void }) {
  const { data, error, isFetchNextPageError, hasNextPage, isFetchingNextPage, fetchNextPage, refetch } = useRepairReviews(shop.id);
  const reviews = data?.pages.flatMap(({ items }) => items);
  return (
    <Sheet title={`${shop.name} 후기`} open onClose={onClose} action={null}>
      {shop.starAverage !== null && <p className="text-lg font-bold">평균 {shop.starAverage.toFixed(1)}점, 후기 {shop.reviewCount}개</p>}
      {!reviews ? (error ? <LoadFailed what="후기를" error={error} onRetry={() => void refetch()} /> : <BoxLoading />) : (
        <ul className="mt-3 border-t-2 border-ink">
          {reviews.map((review) => (
            <li key={review.id} className="border-b border-stone-200 py-4">
              <p><b>{review.name}</b> <span className="text-stone-600">{new Date(review.createdAt).toLocaleDateString("ko-KR", { year: "numeric", month: "long", day: "numeric" })}</span></p>
              <Stars value={review.stars} />
              <p className="mt-1 whitespace-pre-line text-[17px] wrap-anywhere">{review.text}</p>
            </li>
          ))}
        </ul>
      )}
      {isFetchNextPageError ? <LoadFailed what="다음 후기를" error={error} onRetry={() => void fetchNextPage()} />
        : hasNextPage && <Button tone="line" className="mt-4 w-full" disabled={isFetchingNextPage} onClick={() => void fetchNextPage()}>후기 더 보기</Button>}
    </Sheet>
  );
}

export function RepairReviewSheet({ orderId, shopName, onClose }: { orderId: string; shopName: string; onClose: () => void }) {
  const write = useWriteRepairReview();
  const [stars, setStars] = useState(0);
  const [text, setText] = useState("");
  const save = () => write.mutate({ orderId, stars, text: text.trim() }, { onSuccess: onClose });
  return (
    <Sheet title={`${shopName} 수선 후기`} open onClose={onClose} locked={write.isPending} action={<div className="grid gap-2"><p className="text-stone-600">수선집을 고를 때 누구나 볼 수 있게 올라가요. 이름은 첫 글자만 보여요.</p>{write.error && <p role="alert" className="font-bold text-alert">{write.error.message}</p>}<Button className="w-full" disabled={!stars || !text.trim() || write.isPending} onClick={save}>후기 올리기</Button></div>}>
      <div className="grid gap-5"><Stars value={stars} onChange={setStars} />
        <label htmlFor="repair-review-text" className="font-bold">수선은 어땠나요?<textarea id="repair-review-text" maxLength={300} value={text} onChange={(event) => setText(event.target.value)} className="field mt-2 !h-28 py-3" /></label></div>
    </Sheet>
  );
}
