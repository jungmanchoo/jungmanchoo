"use client";
import { useEffect, useRef, useState } from "react";
import type { Product, ProductColor } from "@/features/catalog/catalog-types";
import { ProductPicture } from "@/features/catalog/product-card";
import { Magnifier } from "@/features/fit/magnifier";

/** 상품 사진. 여러 장이면 아래의 작은 사진을 눌러 바꾼다. */
export function ProductPhotos({ product, color }: { product: Product; color: ProductColor }) {
  const [picked, setPicked] = useState(product.imageUrls[0]);
  const [broken, setBroken] = useState<string[]>([]);
  const urls = product.imageUrls.filter((url) => !broken.includes(url));
  const shown = urls.includes(picked) ? picked : urls[0];
  const drop = (url: string) => setBroken((before) => [...before, url]);

  return (
    <>
      <Magnifier>
        <div className="enter rounded-2xl bg-[#f1efec] px-6 pb-6 pt-18">
          {shown
            ? <img key={shown} src={shown} draggable={false} alt={`${product.name} 사진 ${urls.indexOf(shown) + 1}`} onError={() => drop(shown)} className="h-[clamp(340px,50vw,620px)] w-full object-contain mix-blend-multiply" />
            : <ProductPicture product={{ ...product, imageUrls: [] }} color={color} className="h-[clamp(340px,50vw,620px)] w-full" />}
        </div>
      </Magnifier>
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
