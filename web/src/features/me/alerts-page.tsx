"use client";
import Link from "next/link";
import { useProduct } from "@/api/queries";
import { ProductPicture } from "@/features/catalog/product-card";
import { kinds } from "@/features/catalog/listing";
import { findProduct } from "@/features/catalog/products";
import { useLife, useMark } from "@/features/shell/life-store";
import { MemberOnly, Page, Part } from "@/features/shell/parts";
import { useShop } from "@/features/shell/shop-store";
import { Choices, Toggle } from "@/features/shell/ui";

const news = [
  { id: "a1", productId: "wide-slacks", title: "옷장에 있는 라운드 니트와 어울려요", when: "오늘 18시" },
  { id: "a2", productId: "vneck", title: "딱 맞는 새 니트가 들어왔어요", when: "오늘 18시" },
  { id: "a3", productId: "long-coat", title: "찜한 코트가 25% 싸졌어요", when: "오늘 12시" },
];

/** 재입고를 기다리는 옷 한 줄. 다시 들어왔으면 상품으로 보낸다. */
function Waiting({ mark, onStop }: { mark: string; onStop: () => void }) {
  const [, id, size, ...color] = mark.split(":");
  const colorName = color.join(":");
  const detail = useProduct(id).data;
  const isBack = detail?.stock.some((item) => item.size === size && item.colorName === colorName && item.left !== null && item.left > 0);
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 border-b border-stone-200 py-2 text-lg">
      <span>{(detail?.product ?? findProduct(id))?.name} {[colorName, size].filter(Boolean).join(", ")}{isBack && <b className="block">다시 들어왔어요</b>}</span>
      <span className="flex gap-4 text-base font-bold">{isBack && <Link href={`/products/${id}`} className="inline-flex min-h-11 items-center underline underline-offset-4">보러 가기</Link>}<button type="button" onClick={onStop} className="min-h-11 underline underline-offset-4">그만 기다리기</button></span>
    </li>
  );
}

export function AlertsPage() {
  const { alerts, answerAlert, stopAlert } = useShop();
  const { marks, mark } = useLife();
  const [when, setWhen] = useMark("alertTime");
  const waiting = Object.keys(marks).filter((key) => key.startsWith("restock:") && marks[key]);
  return (
    <MemberOnly path="/alerts">{() => (
      <Page title="알림">
        <ul className="border-t-2 border-ink">
          {news.map((item) => { const isRead = !!marks[`read:${item.id}`]; return <li key={item.id}><Link href={`/products/${item.productId}`} onClick={() => mark(`read:${item.id}`, "yes")} className={`press-card flex items-center gap-4 border-b border-stone-200 px-2 py-3 ${isRead ? "" : "bg-sunlight"}`}><ProductPicture product={findProduct(item.productId)!} className="h-20 w-17 rounded-lg bg-white p-1" /><span className="flex-1"><b className="block text-lg">{item.title}</b>{findProduct(item.productId)!.name}</span><span className="text-stone-600">{item.when}</span></Link></li>; })}
        </ul>
        {waiting.length > 0 && <Part title="다시 들어오기를 기다리는 옷"><ul>{waiting.map((key) => <Waiting key={key} mark={key} onStop={() => mark(key)} />)}</ul></Part>}
        <Part title="알림 설정">
          <Choices legend="알림 시간" value={when || "both"} onChange={setWhen} options={[{ value: "noon", label: "낮 12시" }, { value: "evening", label: "저녁 6시" }, { value: "both", label: "둘 다" }]} />
          <div className="mt-5"><Toggle label="내 몸에 맞는 신상 알림" checked={alerts.length > 0} onChange={(on) => kinds.forEach((kind) => (on ? answerAlert(kind, true) : stopAlert(kind)))} /></div>
        </Part>
      </Page>
    )}</MemberOnly>
  );
}
