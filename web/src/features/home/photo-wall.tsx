"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { type ReactNode, type RefObject, useRef, useState } from "react";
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

/** 입은 사진에서 파는 옷이 가운데에 크게 보이는가. 바지와 치마는 아래쪽에 있어서 윗옷이 먼저 보이고, 사진 위에 얹은 글씨에도 가려진다. */
export const showsItself = ({ kind }: Product) => kind !== "pants" && kind !== "skirt";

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

/** 한 옷의 사진 석 장. 입은 사진을 크게, 앞면과 뒷면을 작게 놓는다. 뒷면이 없으면 옷감을 가까이 보여 준다. */
function Collage({ product, order }: { product: Product; order: number }) {
  const [broken, setBroken] = useState<string[]>([]);
  const [front, back] = clothUrls(product).filter((url) => !broken.includes(url));
  const drop = (url: string) => setBroken((before) => [...before, url]);
  if (!product.wornUrl || broken.includes(product.wornUrl) || !front) return <SplitPhotos product={product} order={order} />;
  const small = [{ url: front, near: false }, { url: back ?? front, near: !back }];
  return (
    <span className="grid size-full grid-cols-[2fr_1fr] gap-1 bg-white">
      <WornPhoto product={product} url={product.wornUrl} onError={drop} />
      <span className="grid grid-rows-2 gap-1">
        {small.map(({ url, near }, index) => <span key={index} className="relative overflow-hidden" style={{ background: tintOf(product, order) }}><img src={url} alt="" loading="lazy" onError={() => drop(url)} className={`absolute inset-0 size-full object-cover mix-blend-multiply ${near ? "scale-[2.6]" : ""}`} /></span>)}
      </span>
    </span>
  );
}

const WornPhoto = ({ product, url, onError }: { product: Product; url: string; onError: (url: string) => void }) => (
  <span className="relative block size-full overflow-hidden bg-stone-200"><img src={url} alt={`${product.name} 입은 모습`} loading="lazy" onError={() => onError(url)} className="absolute inset-0 size-full object-cover object-[50%_20%]" /></span>
);

/** 가로로 긴 카드. 왼쪽은 입은 사진, 오른쪽은 옷만 나온 사진이다. 입은 사진이 없으면 오른쪽에 옷감을 가까이 보여 준다. */
export function SplitPhotos({ product, order }: { product: Product; order: number }) {
  const [broken, setBroken] = useState<string[]>([]);
  const tint = tintOf(product, order);
  const url = clothUrls(product).find((item) => !broken.includes(item));
  const worn = product.wornUrl && !broken.includes(product.wornUrl) ? product.wornUrl : null;
  const drop = (item: string) => setBroken((before) => [...before, item]);
  if (!url && worn) return <WornPhoto product={product} url={worn} onError={drop} />;
  if (!url) return <div className="size-full p-5" style={{ background: tint }}><ProductPicture product={{ ...product, imageUrls: [] }} className="size-full" /></div>;
  const cloth = <span className="relative overflow-hidden" style={{ background: tint }}><img src={url} alt={product.name} loading="lazy" onError={() => drop(url)} className={`absolute inset-0 size-full object-cover mix-blend-multiply ${clothSpot(product)}`} /></span>;
  return (
    <span className="grid size-full grid-cols-2">
      {worn
        ? <><WornPhoto product={product} url={worn} onError={drop} />{cloth}</>
        : <>{cloth}<span className="relative overflow-hidden bg-[#f1efec]"><img src={url} alt="" loading="lazy" className="absolute inset-0 size-full scale-[2.6] object-cover" /></span></>}
    </span>
  );
}

function Badge({ product }: { product: Product }) {
  if (product.reserveShipDate) return <span className="rounded-md bg-[#5b4bd6] px-2 py-0.5 text-[13px] font-bold text-white">예약</span>;
  if (product.salePercent >= 50) return <span className="rounded-md bg-alert px-2 py-0.5 text-[13px] font-bold text-white">반값 아래</span>;
  return null;
}

/**
 * 한 줄의 모양.
 * strip은 입은 사진을 옆으로 밀어 보는 띠, trio는 사진 석 장짜리 카드, big은 큰 사진 한 장과 작은 사진 여덟 장, six는 작은 사진 여섯 장이다.
 * four와 wideFirst는 입은 사진이 모자랄 때 대신 쓴다. wideFirst의 첫 카드는 두 칸을 쓰고, 넓은 화면에서 옆 카드와 사진 높이가 같다.
 */
const shapes = {
  strip: { count: 8, worn: 8, instead: "four", grid: "no-bar -mx-4 grid snap-x motion-safe:scroll-smooth scroll-px-4 auto-cols-[max(42%,8.75rem)] grid-flow-col gap-x-1 overflow-x-auto px-4 sm:auto-cols-[28%] lg:mx-0 lg:auto-cols-[18.5%] lg:scroll-px-0 lg:px-0" },
  trio: { count: 3, worn: 3, instead: "wideFirst", grid: "gap-x-2 gap-y-7 md:grid-cols-3" },
  big: { count: 9, worn: 1, instead: "four", grid: "grid-cols-3 gap-x-1.5 gap-y-5 lg:grid-cols-6" },
  six: { count: 6, worn: 0, instead: undefined, grid: "grid-cols-3 gap-x-1.5 gap-y-5 lg:grid-cols-6" },
  four: { count: 4, worn: 0, instead: undefined, grid: "grid-cols-2 gap-x-2 gap-y-7 lg:grid-cols-4" },
  wideFirst: { count: 3, worn: 0, instead: undefined, grid: "grid-cols-2 gap-x-2 gap-y-7 lg:grid-cols-4" },
} as const;
export type RowShape = "strip" | "trio" | "big" | "six";
type Shape = keyof typeof shapes;
type Line = { shape: Shape; start: number; items: Product[] };

/** 카드 한 장의 자리와 사진 비율. 사진 석 장짜리 카드는 휴대폰에서 두 장만 보여 목록이 너무 길어지지 않게 한다. */
function spotOf(shape: Shape, index: number): { cell: string; box: string; kind: "over" | "collage" | "split" | "turning" } {
  if (shape === "strip") return { cell: "snap-start", box: "aspect-[3/5]", kind: "over" };
  if (shape === "trio") return { cell: index === 2 ? "hidden md:block" : "", box: "aspect-[8/7]", kind: "collage" };
  if (shape === "big" && index === 0) return { cell: "col-span-2 row-span-2", box: "h-full", kind: "over" };
  if (shape === "wideFirst" && index === 0) return { cell: "col-span-2", box: "aspect-[4/3] lg:aspect-[588/387]", kind: "split" };
  return { cell: "", box: "aspect-[3/4]", kind: "turning" };
}

/** 옷을 줄마다 나눠 담는다. 입은 사진이 필요한 자리에는 그런 옷을 먼저 넣고, 모자라면 다른 모양으로 바꾼다. 옷이 모자란 줄은 뺀다. */
function fill(products: Product[], wanted: RowShape[]): { lines: Line[]; left: Product[] } {
  let left = products;
  let start = 0;
  const lines: Line[] = [];
  for (const want of wanted) {
    const { worn, instead } = shapes[want];
    const pictured = worn > 0 ? mixed(left.filter(({ wornUrl }) => wornUrl)) : [];
    // 사진 위에 글씨를 얹는 자리에는 글씨에 가려지지 않는 옷부터 넣는다.
    const isOver = spotOf(want, 0).kind === "over";
    const able = (isOver ? [...pictured.filter(showsItself), ...pictured.filter((product) => !showsItself(product))] : pictured).slice(0, worn);
    const shape: Shape = able.length < worn && instead ? instead : want;
    const first = shape === want ? able : [];
    const items = [...first, ...left.filter((product) => !first.includes(product))].slice(0, shapes[shape].count);
    if (items.length < shapes[shape].count) continue;
    lines.push({ shape, start, items });
    start += items.length;
    left = left.filter((product) => !items.includes(product));
  }
  return { lines, left };
}

/** 같은 모양을 다른 옷으로 몇 번 채울 수 있는지 세어, 화면마다 보여 줄 줄을 만든다. */
export function wallPages(products: Product[], wanted: RowShape[], most: number): Line[][] {
  const pages: Line[][] = [];
  let left = products;
  while (pages.length < most) {
    const page = fill(left, wanted);
    if (page.lines.length < (pages[0]?.length ?? 1)) break;
    pages.push(page.lines);
    left = page.left;
  }
  return pages;
}

/** 띠의 양옆에 다음 옷을 보는 단추를 둔다. 휠만 있는 마우스로는 옆으로 밀 수 없어서 넓은 화면에만 보인다. 끝에서도 숨기지 않아야 키보드로 고른 자리가 사라지지 않는다. */
function Arrows({ box, children }: { box: RefObject<HTMLUListElement | null>; children: ReactNode }) {
  const [end, setEnd] = useState<"left" | "right" | null>("left");
  const look = () => {
    const list = box.current;
    if (list) setEnd(list.scrollLeft < 2 ? "left" : list.scrollLeft + list.clientWidth > list.scrollWidth - 2 ? "right" : null);
  };
  const move = (way: 1 | -1) => box.current?.scrollBy({ left: way * box.current.clientWidth * 0.8 });
  const button = "press absolute top-1/2 z-2 hidden size-12 -translate-y-1/2 place-items-center rounded-full border border-stone-300 bg-white text-ink shadow-md hover:border-ink aria-disabled:opacity-40 lg:grid";
  return (
    <div className="relative" onScrollCapture={look}>
      {children}
      <button type="button" aria-label="앞의 옷 보기" aria-disabled={end === "left"} onClick={() => move(-1)} className={`${button} -left-4`}><ChevronLeft size={24} /></button>
      <button type="button" aria-label="다음 옷 보기" aria-disabled={end === "right"} onClick={() => move(1)} className={`${button} -right-4`}><ChevronRight size={24} /></button>
    </div>
  );
}

/** 작은 카드의 사진이 한 장씩 차례로 바뀌는 한 줄. 손님이 보거나 만지는 동안은 멈춘다. */
function Row({ shape, start, items }: Line) {
  const box = useRef<HTMLUListElement>(null);
  const [step, setStep] = useState(0);
  const runs = useAutoNext(box, step, () => setStep(step + 1), SWAP_MS);
  const moving = items.map((_, index) => index).filter((index) => spotOf(shape, index).kind === "turning");
  // 몇 번째 사진을 보일 차례인지. 왼쪽 카드부터 하나씩 넘어간다.
  const turnOf = (index: number) => Math.floor((step + moving.length - 1 - moving.indexOf(index)) / moving.length);
  const list = (
    <ul ref={box} className={`grid ${shapes[shape].grid}`}>
      {items.map((product, index) => {
        const order = start + index;
        const { cell, box, kind } = spotOf(shape, index);
        return (
          <li key={product.id} className={`min-w-0 ${cell}`}>
            <ProductCard product={product} badge={<Badge product={product} />} box={box} over={kind === "over"} compact={shape === "big" || shape === "six"}
              photo={kind === "collage" ? <Collage product={product} order={order} />
                : kind === "split" ? <SplitPhotos product={product} order={order} />
                : <Photos product={product} tint={tintOf(product, order)} turn={kind === "over" ? 0 : turnOf(index)} runs={kind === "turning" && runs} first={kind === "over" || order % 2 === 1 ? "worn" : "cloth"} />} />
          </li>
        );
      })}
    </ul>
  );
  return shape === "strip" ? <Arrows box={box}>{list}</Arrows> : list;
}

/** 줄마다 모양이 다른 상품 목록. 한 줄도 못 채울 만큼 옷이 적으면 보통 목록으로 보여 준다. */
export function PhotoWall({ lines, products }: { lines: Line[] | undefined; products: Product[] }) {
  if (!lines) return <ProductGrid products={products} />;
  return <div className="grid grid-cols-1 gap-7">{lines.map((line) => <Row key={line.start} {...line} />)}</div>;
}

/** 옷이 오기 전에 같은 모양으로 자리를 잡아 둔다. hasMore는 아래에 "다른 옷 보기" 단추가 나오는 목록 */
export function WallLoading({ wanted, hasMore }: { wanted: RowShape[]; hasMore?: boolean }) {
  const gray = "animate-pulse bg-stone-100 motion-reduce:animate-none";
  return (
    <div role="status" aria-label="옷을 불러오는 중">
      <div className="grid grid-cols-1 gap-7">
        {wanted.map((shape, at) => (
          <div key={at} className={`grid ${shapes[shape].grid}`}>
            {Array.from({ length: shapes[shape].count }, (_, index) => {
              const { cell, box, kind } = spotOf(shape, index);
              return (
                <div key={index} className={cell}>
                  <span className={`block rounded-xl ${gray} ${box}`} />
                  {kind !== "over" && <span className={`mt-3 block h-14 w-3/4 rounded ${gray}`} />}
                </div>
              );
            })}
          </div>
        ))}
      </div>
      {hasMore && <span className={`mt-6 block h-13 rounded-xl ${gray}`} />}
    </div>
  );
}
