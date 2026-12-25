import { ProductPicture } from "@/features/catalog/product-card";
import type { Product } from "@/features/catalog/catalog-types";

/** 판매자가 고친 배너와 소개를 저장하는 이름. 가게마다 따로 둔다. */
export const brandKeys = (name: string) => ({ banner: `brand:banner:${name}`, intro: `brand:intro:${name}` });

/** 모든 브랜드가 같은 틀을 쓰고 배너만 다르다. 판매자가 사진을 넣지 않았으면 파는 옷으로 채운다. */
export function BrandBanner({ photo, products }: { photo?: string; products: Product[] }) {
  if (photo) return <img src={photo} alt="" className="aspect-[4/1] w-full object-cover" />;
  return (
    <div className="flex aspect-[4/1] w-full items-center justify-center gap-[3%] overflow-hidden bg-sunlight px-[4%]">
      {products.slice(0, 5).map((product) => <ProductPicture key={product.id} product={product} className="h-[86%] w-[17%]" />)}
    </div>
  );
}

/** 고른 사진을 배너 비율(4:1)로 잘라 가볍게 만든다. */
export async function cropBanner(file: File) {
  const image = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = 1600;
  canvas.height = 400;
  const scale = Math.max(1600 / image.width, 400 / image.height);
  const [width, height] = [image.width * scale, image.height * scale];
  canvas.getContext("2d")!.drawImage(image, (1600 - width) / 2, (400 - height) / 2, width, height);
  return canvas.toDataURL("image/jpeg", 0.8);
}
