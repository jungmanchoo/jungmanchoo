"use client";
import { useRef, useState } from "react";
import type { Product } from "@/features/catalog/catalog-types";
import { ProductCard, ProductGrid, ProductPicture } from "@/features/catalog/product-card";
import { useAutoNext } from "./auto-next";

/** 한 줄에서 사진 한 장이 바뀌는 간격(ms). 한꺼번에 바뀌면 어지러워서 한 장씩 차례로 바꾼다. */
const SWAP_MS = 1800;
const tints = ["#ffe08a", "#c9e0f7", "#ffccda", "#cdebca", "#dcd3fa", "#ffd2b0"];
/**
 * 옷만 나온 사진 뒤에 까는 색. 사진에 색을 곱하면 옷 색도 변하므로, 변해도 티가 안 나는 색만 고른다.
 * 어두운 무채색 옷은 여러 색을 돌려 쓰고, 색이 진한 옷은 같은 계열의 옅은 색을 쓴다.
 * 밝은 무채색 옷과 옅은 색 옷은 회색 그대로 둔다. 옅은 색일수록 곱한 색에 크게 바뀐다.
 */
function tintOf({ colors }: Product, order: number): string {
  const hex = colors[0]?.hex ?? "";
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
  const [max, min] = [Math.max(r, g, b), Math.min(r, g, b)];
  const chroma = max - min;
  if (max < 0x60 && chroma < 0x18) return tints[order % tints.length];
  if (!(chroma >= 0x18) || min >= 0x80) return "#f1efec";
  const hue = 60 * (max === r ? (g - b) / chroma : max === g ? 2 + (b - r) / chroma : 4 + (r - g) / chroma);
  return `hsl(${Math.round(hue)} 85% 90%)`;
}

/** 같은 가게나 같은 종류의 옷이 이어지지 않게 섞는다. 앞에 있던 옷일수록 앞에 남는다. */
export function mixed(products: Product[]): Product[] {
  const left = [...products];
  const result: Product[] = [];
  while (left.length > 0) {
    const near = result.slice(-3);
    const cost = (product: Product) => near.reduce((sum, { brand, kind }) => sum + (brand === product.brand ? 2 : 0) + (kind === product.kind ? 1 : 0), 0);
    const best = left.reduce((found, product) => (cost(product) < cost(found) ? product : found));
    result.push(...left.splice(left.indexOf(best), 1));
  }
  return result;
}

/** 칸보다 긴 사진은 위아래가 잘린다. 바지와 원피스는 밑단이 보이게 가운데를, 나머지는 위쪽을 맞춘다. */
const clothSpot = ({ kind }: Product) => (["pants", "skirt", "dress"].includes(kind) ? "object-center" : "object-top");

/** 입은 사진을 뺀 옷 사진 */
const clothUrls = ({ imageUrls, wornUrl }: Product) => imageUrls.filter((url) => url !== wornUrl);

/** 사진 여러 장을 겹쳐 두고 한 장만 보인다. 아직 볼 차례가 아닌 사진은 받지 않는다. */
function Photos({ product, tint, turn, first, runs }: { product: Product; tint: string; turn: number; first: "worn" | "cloth"; runs: boolean }) {
  const [broken, setBroken] = useState<string[]>([]);
  const cloth = clothUrls(product).slice(0, 2);
  const worn = product.wornUrl ? [product.wornUrl] : [];
  const urls = (first === "worn" ? [...worn, ...cloth] : [...cloth.slice(0, 1), ...worn, ...cloth.slice(1)]).filter((url) => !broken.includes(url));
  if (urls.length === 0) return <div className="size-full p-5" style={{ background: tint }}><ProductPicture product={{ ...product, imageUrls: [] }} className="size-full" /></div>;
  const shown = turn % urls.length;
  return urls.map((url, index) => {
    const isReady = index === shown || index <= turn || (runs && index === shown + 1);
    return (
      <span key={url} aria-hidden={index !== shown} className={`absolute inset-0 transition-opacity duration-500 ${index === shown ? "opacity-100" : "opacity-0"}`} style={{ background: url === product.wornUrl ? "#e7e5e4" : tint }}>
        {isReady && <img src={url} alt={index === shown ? product.name : ""} loading="lazy" onError={() => setBroken((before) => [...before, url])}
          className={`size-full object-cover transition-transform duration-300 group-hover:scale-[1.04] ${url === product.wornUrl ? "object-[50%_20%]" : `${clothSpot(product)} mix-blend-multiply`}`} />}
      </span>
    );
  });
}

/** 가로로 긴 카드. 왼쪽은 입은 사진, 오른쪽은 옷만 나온 사진이다. 입은 사진이 없으면 오른쪽에 옷감을 가까이 보여 준다. */
export function SplitPhotos({ product, order }: { product: Product; order: number }) {
  const [broken, setBroken] = useState<string[]>([]);
  const tint = tintOf(product, order);
  const url = clothUrls(product).find((item) => !broken.includes(item));
  const worn = product.wornUrl && !broken.includes(product.wornUrl) ? product.wornUrl : null;
  const drop = (item: string) => setBroken((before) => [...before, item]);
  if (!url) return <div className="size-full p-5" style={{ background: tint }}><ProductPicture product={{ ...product, imageUrls: [] }} className="size-full" /></div>;
  const cloth = <span className="relative overflow-hidden" style={{ background: tint }}><img src={url} alt={product.name} loading="lazy" onError={() => drop(url)} className={`absolute inset-0 size-full object-cover mix-blend-multiply ${clothSpot(product)}`} /></span>;
  return (
    <span className="grid size-full grid-cols-2">
      {worn
        ? <><span className="relative overflow-hidden bg-stone-200"><img src={worn} alt={`${product.name} 입은 모습`} loading="lazy" onError={() => drop(worn)} className="absolute inset-0 size-full object-cover object-[50%_20%]" /></span>{cloth}</>
        : <>{cloth}<span className="relative overflow-hidden bg-[#f1efec]"><img src={url} alt="" loading="lazy" className="absolute inset-0 size-full scale-[2.6] object-cover" /></span></>}
    </span>
  );
}

function Badge({ product }: { product: Product }) {
  if (product.reserveShipDate) return <span className="rounded-md bg-[#5b4bd6] px-2 py-0.5 text-[13px] font-bold text-white">예약</span>;
  if (product.salePercent >= 50) return <span className="rounded-md bg-alert px-2 py-0.5 text-[13px] font-bold text-white">반값 아래</span>;
  return null;
}

/** 한 줄의 모양. wide는 두 칸을 쓰는 가로로 긴 카드이고, 넓은 화면에서 옆 카드와 사진 높이가 같다. */
const rows = {
  wideFirst: { count: 3, wide: 0, grid: "grid-cols-2 lg:grid-cols-4" },
  wideLast: { count: 3, wide: 2, grid: "grid-cols-2 lg:grid-cols-4" },
  four: { count: 4, wide: -1, grid: "grid-cols-2 lg:grid-cols-4" },
  three: { count: 3, wide: -1, grid: "grid-cols-3" },
};
export type RowShape = keyof typeof rows;

/** 가로로 긴 카드와 나머지 카드의 사진 자리 */
const boxOf = (isWide: boolean) => (isWide ? "aspect-[4/3] lg:aspect-[588/387]" : "aspect-[3/4]");
const rowGap = "grid gap-x-2 gap-y-7";

/** 사진이 한 장씩 차례로 바뀌는 한 줄. 손님이 보거나 만지는 동안은 멈춘다. */
function Row({ products, shape, start }: { products: Product[]; shape: RowShape; start: number }) {
  const box = useRef<HTMLUListElement>(null);
  const [step, setStep] = useState(0);
  const runs = useAutoNext(box, step, () => setStep(step + 1), SWAP_MS);
  const { wide, grid } = rows[shape];
  const moving = products.map((_, index) => index).filter((index) => index !== wide);
  // 몇 번째 사진을 보일 차례인지. 왼쪽 카드부터 하나씩 넘어간다.
  const turnOf = (index: number) => Math.floor((step + moving.length - 1 - moving.indexOf(index)) / moving.length);
  return (
    <ul ref={box} className={`${rowGap} ${grid}`}>
      {products.map((product, index) => {
        const tint = tintOf(product, start + index);
        return (
          <li key={product.id} className={index === wide ? "col-span-2" : "min-w-0"}>
            <ProductCard product={product} badge={<Badge product={product} />} compact={shape === "three"}
              box={boxOf(index === wide)}
              photo={index === wide ? <SplitPhotos product={product} order={start + index} /> : <Photos product={product} tint={tint} turn={turnOf(index)} runs={runs} first={(start + index) % 2 === 0 ? "cloth" : "worn"} />} />
          </li>
        );
      })}
    </ul>
  );
}

/** 줄마다 칸 수와 크기가 다른 상품 목록. 옷이 모자라면 채울 수 있는 줄까지만 보인다. */
export function PhotoWall({ products, shapes }: { products: Product[]; shapes: RowShape[] }) {
  let used = 0;
  const filled = shapes.flatMap((shape) => {
    const start = used;
    const items = products.slice(start, start + rows[shape].count);
    if (items.length < rows[shape].count) return [];
    used += items.length;
    return [{ shape, start, items }];
  });
  if (filled.length === 0) return <ProductGrid products={products} />;
  return <div className="grid gap-7">{filled.map(({ shape, start, items }) => <Row key={start} products={items} shape={shape} start={start} />)}</div>;
}

/** 채울 옷의 수 */
export const wallSize = (shapes: RowShape[]) => shapes.reduce((sum, shape) => sum + rows[shape].count, 0);

/** 옷이 오기 전에 같은 모양으로 자리를 잡아 둔다. hasMore는 아래에 "다른 옷 보기" 단추가 나오는 목록 */
export function WallLoading({ shapes, hasMore }: { shapes: RowShape[]; hasMore?: boolean }) {
  const gray = "animate-pulse bg-stone-100 motion-reduce:animate-none";
  return (
    <div role="status" aria-label="옷을 불러오는 중">
      <div className="grid gap-7">
        {shapes.map((shape, at) => (
          <div key={at} className={`${rowGap} ${rows[shape].grid}`}>
            {Array.from({ length: rows[shape].count }, (_, index) => (
              <div key={index} className={index === rows[shape].wide ? "col-span-2" : ""}>
                <span className={`block rounded-xl ${gray} ${boxOf(index === rows[shape].wide)}`} />
                <span className={`mt-3 block h-18 w-3/4 rounded ${gray}`} />
              </div>
            ))}
          </div>
        ))}
      </div>
      {hasMore && <span className={`mt-6 block h-13 rounded-xl ${gray}`} />}
    </div>
  );
}
