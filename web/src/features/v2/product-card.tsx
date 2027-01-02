"use client";
import Link from "next/link";
import type { Product, ProductColor } from "@/features/catalog/catalog-types";
import { ProductPicture, useWishPress } from "@/features/catalog/product-card";
import { openProduct } from "@/features/catalog/products";
import { won } from "@/features/catalog/sample-products";

export const HeartButton = ({ name, wished, onPress, className }: { name: string; wished: boolean; onPress: () => void; className: string }) => (
  <button type="button" aria-pressed={wished} aria-label={`${name} 찜`} onClick={onPress}
    className={`absolute grid place-items-center rounded-full border border-white/48 bg-white/50 backdrop-blur-sm after:absolute after:-inset-2 after:content-[''] hover:bg-white/80 ${className}`}>
    <img key={String(wished)} src={`/v2/icons/${wished ? "heart-on" : "heart"}.svg`} alt="" className={wished ? "pop w-[59%]" : "w-[53%]"} />
  </button>
);
export const heartAt = { normal: "right-2 top-2 size-8 shadow-[0_2px_8px_#0000001a]", small: "right-1 top-1 size-7" };

export function WishButton({ product, small }: { product: Product; small?: boolean }) {
  const { wished, press } = useWishPress(product);
  return <HeartButton name={product.name} wished={wished} onPress={press} className={small ? heartAt.small : heartAt.normal} />;
}

let lastList = "/v2";
/** 상품을 누르기 전에 보던 홈이나 목록의 주소. 상품 상세의 "홈으로 돌아가기"가 쓴다. */
export const lastListHref = () => lastList;
const openCard = (product: Product) => {
  if (window.location.pathname === "/v2") lastList = window.location.pathname + window.location.search;
  openProduct(product, "picture");
};

export const ProductLink = ({ product, className, children }: { product: Product; className: string; children: React.ReactNode }) => <Link href={`/v2/products/${product.id}`} onNavigate={() => openCard(product)} className={`press-card ${className}`}>{children}</Link>;

export const Photo = ({ product, color, className }: { product: Product; color?: ProductColor; className: string }) => <span className={`block overflow-hidden bg-[#f2f2f2] ${className}`}><ProductPicture product={product} color={color} className="size-full object-cover!" /></span>;

export const Price = ({ product: { salePercent, salePrice } }: { product: Pick<Product, "salePercent" | "salePrice"> }) => <>{salePercent > 0 && <span className="mr-1.5 text-alert">{salePercent}%</span>}{won(salePrice)}</>;

export const Words = ({ product }: { product: Pick<Product, "brand" | "name" | "salePercent" | "salePrice"> }) => <>
  <span className="block truncate text-[15px] leading-[1.37] text-[#5c5650]">{product.brand}</span>
  <span className="block truncate font-medium leading-[1.43] lg:text-[17px]">{product.name}</span>
  <b className="mt-0.5 block leading-[1.43] lg:text-[17px]"><Price product={product} /></b>
</>;

export const Card = ({ product }: { product: Product }) => (
  <article className="relative min-w-0">
    <ProductLink product={product} className="block"><Photo product={product} className="mb-3 aspect-[5/6]" /><Words product={product} /></ProductLink>
    <WishButton product={product} />
  </article>
);

export const gridStyle = "grid grid-cols-2 gap-x-2.5 gap-y-6.5 md:grid-cols-3 lg:grid-cols-4 lg:gap-x-4 lg:gap-y-8.5";
