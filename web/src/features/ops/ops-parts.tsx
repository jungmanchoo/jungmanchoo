import type { ReactNode } from "react";
import type { Product } from "@/features/catalog/catalog-types";
import { ProductPicture } from "@/features/catalog/product-card";
import type { Evidence, EvidenceSide } from "@/features/seller/seller-types";

export const Card = ({ urgent, done, children }: { urgent?: boolean; done?: boolean; children: ReactNode }) => <li className={`rounded-xl border-2 p-5 ${done ? "border-stone-300" : urgent ? "border-ink bg-sunlight" : "border-ink"}`}>{children}</li>;
export const Actions = ({ children }: { children: ReactNode }) => <div className="mt-4 flex flex-wrap justify-end gap-2">{children}</div>;
export const Done = ({ text, onUndo }: { text: string; onUndo: () => void }) => <p className="mt-1"><b>{text}</b> <button type="button" onClick={onUndo} className="ml-2 min-h-11 underline underline-offset-4">되돌리기</button></p>;

const Side = ({ side, isRight, product }: { side: EvidenceSide; isRight?: boolean; product: Product }) => (
  <div className={`rounded-lg border-2 bg-white px-4 py-3 ${isRight ? "border-alert" : "border-stone-300"}`}>
    {side.hasPicture && <ProductPicture product={product} className="mb-2 h-32 w-full" />}
    <p className="text-[15px] text-stone-600">{side.label}</p><b className="text-lg">{side.value}</b>
  </div>
);
/** 운영자가 견줄 두 가지. 이상한 쪽을 오른쪽에 둔다. */
export const Compare = ({ evidence, product }: { evidence: Evidence; product: Product }) => <div className="mt-3 grid grid-cols-2 gap-3"><Side side={evidence.left} product={product} /><Side isRight side={evidence.right} product={product} /></div>;
