import type { ReactNode } from "react";
import type { ReturnView, Settlement } from "@/api/contract";
import type { Product } from "@/features/catalog/catalog-types";
import { ProductPicture } from "@/features/catalog/product-card";
import type { Evidence, EvidenceSide } from "@/features/seller/seller-types";
import { Button } from "@/features/shell/ui";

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

type Dispute = Pick<ReturnView, "buyerName" | "quantity" | "reason" | "refusal" | "dispute"> & { name: string; shopName: string };
const reasons: Record<ReturnView["reason"], string> = { misfit: "사이즈가 안 맞아요", changed: "마음이 바뀌었어요", defect: "불량이에요", wrong: "다른 옷이 왔어요" };
/** 판매자가 거절한 반품을 손님의 말과 나란히 보고 정한다. 정하면 되돌릴 수 없다. */
export const DisputeCard = ({ item, isPending, error, onSettle }: { item: Dispute; isPending?: boolean; error?: Error | null; onSettle: (status: Settlement) => void }) => (
  <Card urgent>
    <h2 className="text-xl font-black wrap-anywhere">{item.name} {item.quantity}벌, 반품을 거절당했어요</h2>
    <div className="mt-3 grid gap-3 sm:grid-cols-2">
      <div className="rounded-lg border-2 border-stone-300 bg-white px-4 py-3"><p className="text-[15px] text-stone-600">{item.buyerName} 님, {reasons[item.reason]}</p><b className="whitespace-pre-line">{item.dispute}</b></div>
      <div className="rounded-lg border-2 border-stone-300 bg-white px-4 py-3"><p className="text-[15px] text-stone-600">{item.shopName}, 거절한 이유</p><b className="whitespace-pre-line">{item.refusal}</b></div>
    </div>
    {error && <p role="alert" className="error">{error.message}</p>}
    <p className="mt-3">정하면 되돌릴 수 없어요.</p>
    <Actions><Button tone="line" disabled={isPending} onClick={() => onSettle("refused")}>거절이 맞아요</Button><Button disabled={isPending} onClick={() => onSettle("accepted")}>반품 받게 하기</Button></Actions>
  </Card>
);
