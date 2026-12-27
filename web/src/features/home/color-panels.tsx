"use client";
import Link from "next/link";
import { useState } from "react";
import type { ColorFamily } from "@/api/contract";
import type { Product } from "@/features/catalog/catalog-types";
import { colorFamilies, familyOfColor } from "@/features/catalog/color-family";
import { ProductPicture } from "@/features/catalog/product-card";
import { mixed } from "./photo-wall";

/** 보여 줄 차례. 비슷한 색이 나란히 오지 않게 하고, 어느 옷에나 많은 무채색은 뒤에 둔다. */
const order: ColorFamily[] = ["blue", "khaki", "brown", "red", "pink", "green", "beige", "purple", "yellow", "navy", "black", "gray", "white"];
const PANELS = 4;
const PICTURES = 4;

/** 입은 사진을 써도 되는 옷인가. 바지와 치마의 입은 사진은 다른 색 윗옷이 크게 보여서 쓰지 않는다. */
const wearable = ({ wornUrl, kind }: Product) => Boolean(wornUrl) && kind !== "pants" && kind !== "skirt";

/** worn이면 입은 사진을 보여 준다. 입은 사진이 없거나 열리지 않으면 옷 사진을 보여 준다. */
function Picture({ product, worn }: { product: Product; worn: boolean }) {
  const [failed, setFailed] = useState(false);
  const { wornUrl, imageUrls } = product;
  if (worn && wornUrl && !failed) return <img src={wornUrl} alt="" loading="lazy" onError={() => setFailed(true)} className="absolute inset-0 size-full object-cover object-[50%_20%]" />;
  return <ProductPicture product={{ ...product, imageUrls: imageUrls.filter((url) => url !== wornUrl) }} className="absolute inset-0 size-full object-cover!" />;
}

/** 이미 받은 옷을 색으로 모아 보여 준다. 누르면 그 색의 옷 목록으로 간다. 새로 받아 오지 않는다. */
export function ColorPanels({ products }: { products: Product[] }) {
  const each = [...new Map(products.map((product) => [product.id, product])).values()];
  const panels = order.flatMap((family) => {
    const items = mixed(each.filter(({ colors }) => colors[0] && familyOfColor(colors[0]) === family));
    // 입은 사진이 있는 옷을 첫 칸에 둔다.
    const first = items.find(wearable);
    const shown = (first ? [first, ...items.filter((item) => item !== first)] : items).slice(0, PICTURES);
    return shown.length < PICTURES ? [] : [{ family, shown }];
  }).slice(0, PANELS);
  if (panels.length < PANELS) return null;
  return (
    <section className="mt-16">
      <h2 className="mb-5 text-2xl font-black sm:text-[28px]">색으로 고르기</h2>
      <ul className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        {panels.map(({ family, shown }) => {
          const { label, hex } = colorFamilies[family];
          return (
            <li key={family}>
              <Link href={`/list/all?color=${family}`} className="press-card block overflow-hidden rounded-xl" style={{ background: `color-mix(in srgb, ${hex} 18%, white)` }}>
                <b className="block px-4 py-3 text-lg">{label}</b>
                <span className="grid grid-cols-2 gap-0.5">
                  {shown.map((product, index) => (
                    <span key={product.id} aria-hidden className="relative block aspect-[3/4] overflow-hidden">
                      <Picture product={product} worn={index === 0 && wearable(product)} />
                    </span>
                  ))}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
