"use client";
import Link from "next/link";
import { useState } from "react";
import type { ColorFamily } from "@/api/contract";
import type { Product } from "@/features/catalog/catalog-types";
import { colorFamilies, familyOfColor } from "@/features/catalog/color-family";
import { ProductPicture } from "@/features/catalog/product-card";
import { mixed, showsItself } from "./photo-wall";
import powder from "./scenes/powder.webp"; // 으깬 섀도우. Pexels 7256133(Pexels 라이선스)을 회색으로 바꿨다.

/** 보여 줄 차례. 비슷한 색이 나란히 오지 않게 하고, 어느 옷에나 많은 무채색은 뒤에 둔다. */
const order: ColorFamily[] = ["blue", "khaki", "brown", "red", "pink", "green", "beige", "purple", "yellow", "navy", "gray", "black", "white"];
/** 넓은 화면의 한 줄에 놓는 색. 빈칸이 남지 않게 두 줄이나 한 줄을 꽉 채울 때만 보여 준다. */
const COLUMNS = 4;
const PICTURES = 3;

/** 섀도우처럼 부르는 색 이름. 어떤 색인지 알 수 있게 원래 이름도 아래에 작게 보여 준다. */
const shades: Record<ColorFamily, string> = {
  blue: "맑은 새벽", khaki: "젖은 이끼", brown: "구운 밤", red: "익은 석류", pink: "복숭아 볼", green: "솔잎", beige: "마른 모래",
  purple: "포도 껍질", yellow: "유자", navy: "한밤 바다", black: "먹", gray: "안개", white: "첫눈",
};
/** 흰 글씨가 안 읽히는 밝은 색 */
const isPale = (family: ColorFamily) => ["beige", "yellow", "white"].includes(family);
/** 회색 가루 사진에 색을 입힌다. 사진의 어두운 곳은 색을 어둡게, 밝은 곳은 밝게 만든다. 아래로 갈수록 색만 남고, 글씨가 놓이는 왼쪽 위는 조금 고르게 한다. */
const powderOf = (family: ColorFamily) => {
  const { hex } = colorFamilies[family];
  const tone = isPale(family) ? hex : `color-mix(in srgb, ${hex} 88%, black)`;
  return { background: `radial-gradient(18rem 9rem at 0 3.5rem, color-mix(in srgb, ${tone} 75%, transparent), transparent), linear-gradient(transparent 16rem, ${tone} 30rem), url(${powder.src}) 20% 0 / max(30rem, 100%) auto no-repeat, ${tone}`, backgroundBlendMode: "normal, normal, hard-light, normal" };
};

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
    // 입은 사진이 있는 옷을 첫 칸에 둔다. 바지와 치마의 입은 사진은 다른 색 윗옷이 크게 보여서 쓰지 않는다.
    const first = items.find((item) => item.wornUrl && showsItself(item));
    const shown = (first ? [first, ...items.filter((item) => item !== first)] : items).slice(0, PICTURES);
    return shown.length < PICTURES ? [] : [{ family, shown }];
  });
  const count = Math.min(Math.floor(panels.length / COLUMNS), 2) * COLUMNS;
  if (count === 0) return null;
  return (
    <section className="mt-16">
      <h2 className="mb-5 text-2xl font-black sm:text-[28px]">색으로 고르기</h2>
      <ul className="-mx-4 grid grid-cols-2 md:-mx-7 md:grid-cols-4">
        {panels.slice(0, count).map(({ family, shown }) => (
          <li key={family}>
            <Link href={`/list/all?color=${family}`} className={`press-card block h-full px-2 pb-3 pt-4 focus-visible:-outline-offset-5 lg:px-3.5 lg:pb-4 lg:pt-5 ${isPale(family) ? "text-ink [text-shadow:0_0_10px_#fff] focus-visible:outline-ink" : "text-white [text-shadow:0_1px_3px_#000c,0_1px_12px_#000a] focus-visible:outline-white"}`} style={powderOf(family)}>
              <b className="font-serif-kr block px-1 text-[clamp(1.625rem,3.4vw,2.75rem)] font-normal leading-tight">{shades[family]}</b>
              <span className="mb-4 mt-1 block px-1 text-sm font-bold lg:mb-5">{colorFamilies[family].label}</span>
              <span className="grid grid-cols-2 gap-1.5 lg:gap-2">
                {shown.map((product, index) => (
                  <span key={product.id} aria-hidden className="relative block aspect-[4/5] overflow-hidden rounded bg-[#f1efec] shadow-lg first:col-span-2 max-md:not-first:hidden">
                    <Picture product={product} worn={index === 0 && showsItself(product)} />
                  </span>
                ))}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
