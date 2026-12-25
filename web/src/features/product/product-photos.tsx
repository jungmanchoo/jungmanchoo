"use client";
import { Shirt } from "lucide-react";
import { useEffect, useRef, useState, ViewTransition } from "react";
import type { Product, ProductColor } from "@/features/catalog/catalog-types";
import { photoName, ProductPicture } from "@/features/catalog/product-card";
import { Magnifier } from "@/features/fit/magnifier";
import { useShop } from "@/features/shell/shop-store";
import { Button } from "@/features/shell/ui";

/** 상품 사진. 여러 장이면 아래의 작은 사진을 눌러 바꾼다. */
export function ProductPhotos({ product, color, onWear }: { product: Product; color: ProductColor; onWear: () => void }) {
  const isMember = useShop((state) => !!state.member);
  const [picked, setPicked] = useState(product.imageUrls[0]);
  const [broken, setBroken] = useState<string[]>([]);
  // 돋보기가 사진을 한 벌 더 그리면 이름이 겹치므로, 카드에서 이어받을 때만 이름을 붙인다.
  const [isArriving, setIsArriving] = useState(true);
  useEffect(() => setIsArriving(false), []);
  const urls = product.imageUrls.filter((url) => !broken.includes(url));
  const shown = urls.includes(picked) ? picked : urls[0];
  const drop = (url: string) => setBroken((before) => [...before, url]);

  return (
    <>
      <Magnifier>
        <div className="enter rounded-2xl bg-[#f1efec] px-6 pb-20 pt-18">
          <ViewTransition name={isArriving ? photoName(product.id) : undefined} share="product-photo photo-stays" default="none">
            {shown
              ? <img key={shown} src={shown} draggable={false} alt={`${product.name} 사진 ${urls.indexOf(shown) + 1}`} onError={() => drop(shown)} className="h-[clamp(340px,50vw,620px)] w-full object-contain mix-blend-multiply" />
              : <ProductPicture product={{ ...product, imageUrls: [] }} color={color} className="h-[clamp(340px,50vw,620px)] w-full" />}
          </ViewTransition>
        </div>
      </Magnifier>
      {/* 사진이 화면보다 길어도 단추가 보이게, 사진이 보이는 동안 화면 아래쪽에 붙여 둔다. */}
      <div className="pointer-events-none sticky [view-transition-name:wear-button] bottom-[calc(var(--bar)+16px)] z-1 -mt-17 mb-4 flex justify-center">
        <Button tone="yellow" onClick={onWear} className="pointer-events-auto shadow-lg"><Shirt size={21} />{isMember ? "내가 입은 모습 보기" : "입은 모습 보기"}</Button>
      </div>
      {urls.length > 1 && (
        <ul aria-label="사진 고르기" className="no-bar mt-3 flex gap-2 overflow-x-auto">
          {urls.map((url, index) => (
            <li key={url} className="shrink-0">
              <button type="button" aria-label={`사진 ${index + 1}`} aria-pressed={url === shown} onClick={() => setPicked(url)} className="block overflow-hidden rounded-xl border-2 border-stone-200 aria-pressed:border-ink">
                <Thumbnail url={url} onError={() => drop(url)} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** 작은 사진. 화면에 보일 때 받는다. loading="lazy"는 가까이 있는 사진도 미리 받아서 한 줄에 놓인 사진을 모두 받는다. */
function Thumbnail({ url, onError }: { url: string; onError: () => void }) {
  const box = useRef<HTMLSpanElement>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver((entries) => {
      if (!entries.some(({ isIntersecting }) => isIntersecting)) return;
      setSeen(true);
      observer.disconnect();
    });
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);
  return (
    <span ref={box} className="block h-20 w-16 bg-[#f1efec]">
      {seen && <img src={url} alt="" onError={onError} className="size-full object-cover" />}
    </span>
  );
}
