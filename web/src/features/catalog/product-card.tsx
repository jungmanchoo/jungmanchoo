"use client";
import type { ColorFamily } from "@/api/contract";
import { useWish, useWishes } from "@/api/queries";
import { SERVER } from "@/api/server";
import { Heart } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useState, ViewTransition } from "react";
import { estimateBody } from "@/features/fit/body";
import { bestFit, fitLabel, hemToSuggest } from "@/features/fit/fit-rules";
import { Mannequin } from "@/features/fit/mannequin";
import { isUpper } from "@/features/fit/shapes";
import { useShop } from "@/features/shell/shop-store";
import { familyOfColor } from "./color-family";
import type { Product, ProductColor } from "./catalog-types";
import { openProduct } from "./products";
import { won } from "./sample-products";

/** 팔기 시작한 지 하루가 안 된 옷 */
const isNew = ({ createdAt }: Product) => Date.now() - Date.parse(createdAt) < 86_400_000;
const displayBody = estimateBody({ sex: "male", heightCm: 174, weightKg: 66, age: 27 });

/** 대표 사진. 사진이 없거나 열리지 않으면 치수와 색으로 그린 그림을 보여 준다. drawing이 null이면 그림도 보여 주지 않는다. */
export function ProductPicture({ product, color = product.colors[0], className = "", drawing }: { product: Product; color?: ProductColor; className?: string; drawing?: null }) {
  const [broken, setBroken] = useState<string[]>([]);
  const url = product.imageUrls.find((item) => !broken.includes(item));
  if (url) return <img src={url} alt={product.name} loading="lazy" onError={() => setBroken([...broken, url])} className={`object-contain mix-blend-multiply ${className}`} />;
  if (drawing === null) return null;
  const garment = product.sizes.find((item) => item.size === "M") ?? product.sizes[0];
  return (
    <Mannequin ghost body={displayBody} view={isUpper(garment.kind) ? "upper" : "lower"} label={`${product.name} ${color.name}`} className={className}
      items={[{ garment, colorHex: color.hex, detail: product.detail, hemCutCm: garment.kind === "pants" ? 5 : 0 }]} />
  );
}

/** 찜 단추의 모양은 화면마다 달라도 하는 일은 같다. */
export function useWishPress(product: Product) {
  const router = useRouter();
  const { account, set } = useShop();
  const wished = !!useWishes().data?.some(({ id }) => id === product.id);
  const wish = useWish();
  const press = () => {
    // 찜은 회원마다 서버에 저장하므로 로그인부터 한다.
    if (SERVER && !account) { set({ returnTo: window.location.pathname + window.location.search }); router.push("/login"); return; }
    wish.mutate({ product, on: !wished });
    if (!wished) navigator.vibrate?.(10);
  };
  return { wished, press };
}

export function WishButton({ product, className = "" }: { product: Product; className?: string }) {
  const { wished, press } = useWishPress(product);
  return (
    <button type="button" aria-pressed={wished} aria-label={`${product.name} 찜`} onClick={press}
      className={`grid size-11 place-items-center rounded-full bg-white/90 hover:bg-white ${className}`}>
      <Heart key={String(wished)} size={23} strokeWidth={2.2} className={wished ? "pop fill-[#ff8fab] text-ink" : "text-ink"} />
    </button>
  );
}

/** light는 어두운 사진 위에 쓰는 흰 글씨 */
export function PriceLine({ product, big, small, light }: { product: Product; big?: boolean; small?: boolean; light?: boolean }) {
  return (
    <p className={`flex flex-wrap items-baseline gap-x-2 font-black ${big ? "text-3xl" : small ? "text-base lg:text-xl" : "text-xl"}`}>
      {product.salePercent > 0 && <span className={light ? "" : "text-alert"}>{product.salePercent}%</span>}
      {won(product.salePrice)}
      {product.salePercent > 0 && <del className={`text-[0.7em] font-normal ${light ? "text-white/80" : "text-stone-500"} ${small ? "hidden lg:inline" : ""}`}>{won(product.price)}</del>}
    </p>
  );
}

/** 카드의 사진과 상세 화면의 그림에 같은 이름을 붙이면, 브라우저가 둘을 하나로 이어서 움직인다. */
export const photoName = (id: string) => `product-photo-${id}`;

/** photo를 주면 대표 사진 대신 그것을 box 모양의 자리에 보여 준다. compact는 좁은 칸에 쓰는 작은 글씨, over는 글씨를 사진 위에 얹고 칸을 가득 채우는 카드 */
export function ProductCard({ product, rank, worn, families = [], photo, box = "aspect-[4/5]", badge, compact, over }: { product: Product; rank?: number; worn?: boolean; families?: ColorFamily[]; photo?: ReactNode; box?: string; badge?: ReactNode; compact?: boolean; over?: boolean }) {
  // 색으로 찾았으면 그 색으로 보여 준다.
  const color = product.colors.find((color) => families.includes(familyOfColor(color))) ?? product.colors[0];
  const member = useShop((state) => state.member);
  const fit = member && bestFit(member.body, product, member.preference);
  const showsWorn = !!(worn && fit?.known);
  // 같은 옷이 한 화면에 여러 번 나올 수 있어서, 누른 카드에만 상세 화면과 같은 이름을 붙인다.
  const [isOpening, setIsOpening] = useState(false);
  return (
    <article data-clerk={`product:${product.id}`} className={`group relative min-w-0 ${over ? "h-full" : ""}`}>
      {/* 찜 단추는 사진 오른쪽 아래(글씨를 얹은 카드는 오른쪽 위)에 놓되, 링크 안에 단추가 들어가지 않게 사진과 같은 비율의 층을 따로 겹친다. */}
      <div className={`pointer-events-none absolute inset-x-0 top-0 z-1 flex ${box} ${over ? "items-start" : "items-end"} justify-end p-2`}><WishButton product={product} className="pointer-events-auto" /></div>
      <Link href={`/products/${product.id}`} transitionTypes={["from-card"]} onNavigate={() => { openProduct(product, showsWorn ? "fit" : "picture"); setIsOpening(true); }} className={`press-card block rounded-xl ${over ? "h-full" : ""}`}>
        <div className={`relative ${over ? "h-full" : ""}`}>
          <ViewTransition name={isOpening ? photoName(product.id) : undefined} share="product-photo" default="none">
            <div className={`relative overflow-hidden rounded-xl bg-[#f1efec] ${box} ${photo ? "" : "p-5 has-[img]:p-0"}`}>
              {photo ?? (showsWorn && member && fit
                ? <Mannequin body={member.body} items={[{ garment: fit.garment, colorHex: color.hex, detail: product.detail, hemCutCm: hemToSuggest(fit) }]} label={`${product.name}, 내가 입은 모습`} className="size-full" />
                : <ProductPicture product={product} color={color} className="size-full object-cover! transition-transform duration-300 group-hover:scale-[1.04]" />)}
            </div>
          </ViewTransition>
          {rank && <span className="absolute left-2.5 top-2.5 grid size-11 place-items-center rounded-full border-2 border-ink bg-white text-lg font-black tabular-nums">{rank}</span>}
          {!rank && isNew(product) && <span className="absolute left-3 top-3 rounded-full border-2 border-ink bg-sun px-3 text-sm font-bold leading-6">신상</span>}
          {/* 좁은 칸에서는 찜 단추와 겹치지 않게 표시를 위쪽에 둔다. */}
          {badge && <span className={`absolute left-2 ${compact || over ? `${isNew(product) ? "top-10.5" : "top-2"} ${over ? "" : "lg:bottom-2 lg:top-auto"}` : "bottom-2"}`}>{badge}</span>}
          {over && (
            <div className="absolute inset-x-0 bottom-0 text-white">
              {/* 사진이 밝든 어둡든 읽히게 바탕을 채우고, 옷을 가리는 그림자가 길어지지 않게 그 위에 둔다. */}
              {fit && <span className={`mx-2 inline-block rounded-md px-2 py-0.5 text-[13px] font-bold lg:mx-3 lg:text-[15px] ${fit.wearable ? "bg-white text-ink" : "bg-black/65"}`}>{fitLabel(fit)}</span>}
              <div className="rounded-b-xl bg-linear-to-t from-black/75 via-black/55 via-70% to-transparent px-3 pb-3 pt-6 lg:px-4 lg:pb-4">
                <p className="truncate text-[13px] lg:text-[15px]">{product.brand}</p>
                <h3 className="truncate font-medium lg:text-lg">{product.name}</h3>
                <PriceLine product={product} small light />
              </div>
            </div>
          )}
        </div>
        {!over && <><p className={`text-stone-600 ${compact ? "mt-2 text-[13px] lg:text-[15px]" : "mt-3 text-[15px]"}`}>{product.brand}</p>
        <h3 className={photo ? `truncate font-medium ${compact ? "text-[14px] lg:text-[17px]" : "text-[17px]"}` : "text-[17px] font-medium"}>{product.name}</h3>
        <PriceLine product={product} small={compact} /></>}
        {fit && !over && (
          <span className={`mt-2 inline-block rounded-md px-2.5 py-0.5 text-[15px] font-bold ${fit.wearable ? "bg-ink text-white" : "border border-stone-400 text-stone-600"}`}>{fitLabel(fit)}</span>
        )}
      </Link>
    </article>
  );
}

export const ProductGrid = ({ products, ranked, worn, families }: { products: Product[]; ranked?: boolean; worn?: boolean; families?: ColorFamily[] }) => (
  <div className="grid grid-cols-2 gap-x-4 gap-y-9 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-5">
    {products.map((product, index) => <ProductCard key={product.id} product={product} worn={worn} families={families} rank={ranked ? index + 1 : undefined} />)}
  </div>
);

/** 옆으로 밀어 보는 상품 줄 */
export const ProductRow = ({ products }: { products: Product[] }) => (
  <ul className="no-bar -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-4 overflow-x-auto px-4 pb-2 lg:mx-0 lg:scroll-px-0 lg:gap-5 lg:px-0">
    {products.map((product) => <li key={product.id} className="w-[42%] shrink-0 snap-start sm:w-[29%] lg:w-[calc((100%-60px)/4)]"><ProductCard product={product} /></li>)}
  </ul>
);
