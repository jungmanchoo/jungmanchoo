import Link from "next/link";
import { ProductPicture } from "@/features/catalog/product-card";
import { findProduct, useProducts } from "@/features/catalog/products";
import type { ClerkEvent } from "./agent-contract";

/** 찾은 옷을 견준 표. 폭 320px에서도 옆으로 밀지 않게, 줄의 이름을 값 위에 한 줄로 놓는다. 권하는 까닭은 표 앞의 말에 있다. */
export function CompareCard({ card: { productIds, rows, pick }, isWide }: { card: Extract<ClerkEvent, { type: "compare" }>; /** 닫기 단추 옆까지 넓힌다. */ isWide: boolean }) {
  useProducts(); // 늦게 온 옷도 오는 대로 보여 준다.
  const columns = productIds.flatMap((id, at) => { const product = findProduct(id); return product ? [{ product, at }] : []; });
  if (columns.length === 0) return null;
  return (
    <div className={`mt-2 rounded-xl border-2 border-stone-200 p-2 ${isWide ? "-mr-8" : ""}`}>
      <table className="w-full table-fixed text-left text-[15px] leading-snug">
        <caption className="sr-only">찾은 옷 비교</caption>
        <thead>
          <tr>{columns.map(({ product }) => (
            <th key={product.id} scope="col" className="p-1 align-top font-normal">
              <Link href={`/products/${product.id}`} className="press-card block rounded-lg">
                <span className="block h-16 rounded-lg bg-[#f1efec] p-1"><ProductPicture product={product} className="size-full" /></span>
                <b className="mt-1 line-clamp-2 break-words">{product.name}</b>
              </Link>
              {product.id === pick && <span className="mt-1 inline-block rounded-full bg-ink px-2 py-0.5 text-white">추천</span>}
            </th>
          ))}</tr>
        </thead>
        {rows.map(({ label, values }) => (
          <tbody key={label} className="border-t border-stone-200">
            <tr><th scope="rowgroup" colSpan={columns.length} className="px-1 pt-1.5 font-normal text-stone-600">{label}</th></tr>
            <tr>{columns.map(({ product, at }) => <td key={product.id} className="break-words px-1 pb-1.5 align-top">{values[at] ?? <span className="text-stone-600">아직 몰라요</span>}</td>)}</tr>
          </tbody>
        ))}
      </table>
    </div>
  );
}
