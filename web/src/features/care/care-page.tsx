"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Product } from "@/features/catalog/catalog-types";
import { ProductPicture } from "@/features/catalog/product-card";
import { findProduct } from "@/features/catalog/products";
import { won } from "@/features/catalog/sample-products";
import { Mannequin } from "@/features/fit/mannequin";
import { mendText } from "@/features/fit/mending";
import type { RepairShop } from "@/api/contract";
import { useRepairShops } from "@/api/queries";
import { daysText } from "@/features/checkout/order-rules";
import { useOwned } from "@/features/closet/use-owned";
import { ShopReviews } from "./repair-review-sheets";
import { useLife } from "@/features/shell/life-store";
import { BoxLoading, LoadFailed } from "@/features/shell/loading";
import { MemberOnly, Page } from "@/features/shell/parts";
import type { Choice, Member, Owned } from "@/features/shell/shop-store";
import { Button, ButtonLink, Choices } from "@/features/shell/ui";

const works: Record<string, [string, number][]> = {
  bottom: [["밑단 줄이기", 3000], ["허리 줄이기", 9000], ["통 줄이기", 12000], ["무릎 덧대기", 8000]],
  upper: [["소매 줄이기", 8000], ["품 줄이기", 12000], ["단추 바꾸기", 5000], ["이름 자수", 7000]],
};
const fabrics = { cotton: { label: "면", price: 0, detail: "plain" }, denim: { label: "데님", price: 6000, detail: "denim" }, wool: { label: "울", price: 18000, detail: "crease" } } as const;
const paints = [["블랙", "#3a3a3e"], ["네이비", "#33415f"], ["베이지", "#cdb797"], ["올리브", "#7e8260"], ["와인", "#6f2f3a"]] as const;

/** 비교 화면에서 저장한 "허리 줄임 2.4cm, 바지 기장 줄임 3cm"에서 여기서 맡길 수 있는 일과 그 길이를 고른다. 늘리는 일은 수선집에 물어봐야 해서 고르지 않는다. */
const workNames: [RegExp, string][] = [[/허리 줄임/, "허리 줄이기"], [/(바지|치마) 기장 줄임/, "밑단 줄이기"], [/소매 기장 줄임/, "소매 줄이기"], [/통 줄임/, "통 줄이기"], [/품 줄임/, "품 줄이기"]];
const amountsOf = (text = "") => new Map(text.split(", ").flatMap((part) => workNames.filter(([pattern]) => pattern.test(part)).map(([, name]) => [name, part.match(/[\d.]+cm/)?.[0] ?? ""] as const)));
/** 고칠 수 있는 옷 한 벌. mend는 비교 화면에서 저장한 고친 곳이고, 아직 사지 않은 옷은 맡길 수 없다. */
type Cloth = Choice & { isOwned: boolean };
const isSameCloth = (a: Choice, b: Choice) => a.productId === b.productId && a.size === b.size && a.colorName === b.colorName;

export function ShopPick({ shops, value, onChange }: { shops: RepairShop[]; value: string | null; onChange: (id: string) => void }) {
  const [openedId, setOpenedId] = useState<string | null>(null);
  const opened = shops.find(({ id }) => id === openedId);
  const hasReviews = shops.some(({ reviewCount }) => reviewCount > 0);
  return (
    <>
      <fieldset><legend className="mb-2 font-bold">수선 맡길 곳</legend><div className="grid gap-2">
        {shops.map((shop) => (
          <div key={shop.id} className="flex gap-2">
            <button type="button" aria-pressed={value === shop.id} onClick={() => onChange(shop.id)} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-xl border-2 border-stone-300 px-4 py-2 text-left aria-pressed:border-ink aria-pressed:bg-sunlight">
              <span className="min-w-0 flex-1"><b className="block wrap-anywhere">{shop.name}</b><span className="block text-[15px] text-stone-600">{shop.starAverage === null ? "후기 없음" : <><span aria-hidden>★ </span><span className="sr-only">별점 </span>{shop.starAverage.toFixed(1)} 후기 {shop.reviewCount}</>}</span></span>
              <span className="shrink-0 text-right"><span className="block">{daysText(shop.days)} 걸림</span><span className="block font-bold">{shop.extra ? `+${won(shop.extra)}` : "추가 없음"}</span></span>
            </button>
            {shop.reviewCount > 0
              ? <button type="button" aria-label={`${shop.name} 후기 보기`} onClick={() => setOpenedId(shop.id)} className="press min-h-11 w-20 shrink-0 rounded-xl border-2 border-stone-300 text-[15px] font-bold hover:border-ink">후기 보기</button>
              : hasReviews && <span className="w-20 shrink-0" />}
          </div>
        ))}
      </div></fieldset>
      {opened && <ShopReviews shop={opened} onClose={() => setOpenedId(null)} />}
    </>
  );
}

function Care({ member, owned }: { member: Member; owned: Owned[] }) {
  const router = useRouter();
  const { repairs, looks, put } = useLife();
  // 비교 화면에서 고쳐 저장한 옷. 바지의 기장만 줄였으면 mend 없이 hemCutCm만 있다. 예시로 들어 있는 룩북(look1)은 뺀다. 룩북에는 비워 둔 칸도 있다. 같은 옷을 여러 번 저장했으면 가장 나중 것을 쓴다
  const mended = looks.filter(({ id }) => id !== "look1").flatMap(({ outfit }) => Object.values(outfit)).filter((choice) => !!choice && (!!choice.mend || choice.hemCutCm > 0) && !!findProduct(choice.productId)).filter((choice, at, all) => all.findIndex((one) => isSameCloth(one, choice)) === at);
  // 가진 옷에는 저장해 둔 고친 곳을 붙인다. 밑단은 주문할 때 이미 줄였으면 다시 고르지 않는다
  const clothes: Cloth[] = [
    ...owned.filter(({ productId }) => findProduct(productId)).map((item) => {
      const saved = mended.find((choice) => isSameCloth(choice, item));
      return { ...item, isOwned: true, ...(saved && { mend: item.hemCutCm > 0 ? saved.mend : mendText(saved) }) };
    }),
    ...mended.filter((choice) => !owned.some((item) => isSameCloth(item, choice))).map((choice) => ({ ...choice, mend: mendText(choice), isOwned: false })),
  ].toSorted((a, b) => Number(!!b.mend) - Number(!!a.mend));
  const [tab, setTab] = useState<"fix" | "make">("fix");
  const [index, setIndex] = useState(0);
  const [chosen, setChosen] = useState<string[]>([...amountsOf(clothes[0]?.mend).keys()]);
  const shops = useRepairShops();
  const [pickedShopId, setShopId] = useState<string | null>(null);
  const [fabric, setFabric] = useState<keyof typeof fabrics>("cotton");
  const [paint, setPaint] = useState<string>("네이비");
  const [ease, setEase] = useState<"slim" | "straight" | "wide">("straight");
  const [length, setLength] = useState(0);
  const shop = shops.data?.find(({ id }) => id === pickedShopId) ?? shops.data?.[0];
  // 수선집을 고를 수 없을 때 그 자리에 보여 주는 것
  const noShop = shops.isPending ? <BoxLoading className="h-44" />
    : !shops.data ? <LoadFailed what="수선집을" error={shops.error} onRetry={() => void shops.refetch()} />
    : !shop && <p className="rounded-xl bg-stone-100 px-5 py-6 text-center">지금 맡길 수 있는 수선집이 없어요.</p>;
  const cloth = clothes[Math.min(index, clothes.length - 1)];
  const product = cloth && findProduct(cloth.productId)!;
  const kind = product?.kind;
  const amounts = amountsOf(cloth?.mend);
  const options = works[kind === "pants" || kind === "skirt" ? "bottom" : "upper"];
  const fixPrice = options.filter(([name]) => chosen.includes(name)).reduce((sum, [, price]) => sum + price, 0) + (shop?.extra ?? 0);
  const makePrice = 59000 + fabrics[fabric].price;
  const send = (title: string, detail: string, price: number) => { if (!shop) return; put({ repairs: [{ id: crypto.randomUUID(), title, detail, shop: shop.name, price }, ...repairs] }); router.push("/me/repairs"); };
  const room = { slim: 0, straight: 1.5, wide: 5 }[ease];
  const garment = { kind: "pants" as const, size: "M", estimated: [], thighFlatCm: null, frontRiseCm: null, backRiseCm: null, lengthCm: null, waistFlatCm: member.body.waistGirthCm / 2 + 0.8, hipFlatCm: member.body.hipGirthCm / 2 + 2 + room, hemFlatCm: { slim: 16, straight: 20, wide: 28 }[ease], inseamCm: member.body.inseamCm + length };
  return (
    <Page title="수선 / 맞춤 제작">
      <Choices hideLegend legend="할 일" value={tab} onChange={setTab} options={[{ value: "fix", label: "수선" }, { value: "make", label: "맞춤 제작" }]} />
      {tab === "fix" && !product && <p className="py-10 text-center text-lg text-stone-600">아직 고칠 옷이 없어요. 산 옷이 여기에 모여요.<br /><Link href="/" className="mt-2 inline-flex min-h-11 items-center font-bold text-ink underline underline-offset-4">쇼핑 계속하기</Link></p>}
      {tab === "fix" ? product && (
        <div className="mt-6 grid items-start gap-8 md:grid-cols-2">
          <ul className="grid grid-cols-3 gap-2">{clothes.map((item, at) => { const row = findProduct(item.productId)!; return <li key={at}><button type="button" aria-pressed={index === at} onClick={() => { setIndex(at); setChosen([...amountsOf(item.mend).keys()]); }} className="w-full rounded-xl border-2 border-stone-200 p-2 text-sm font-bold aria-pressed:border-ink aria-pressed:bg-sunlight"><ProductPicture product={row} color={row.colors.find(({ name }) => name === item.colorName)} className="h-28 w-full" />{row.name}{item.mend && <span className="mt-1 block font-medium text-stone-600">{item.size}, {item.mend}</span>}</button></li>; })}</ul>
          <div className="grid gap-6">
            {cloth.mend && <p className="rounded-xl bg-sunlight px-4 py-3"><b>비교 화면에서 저장한 수선: {cloth.mend}</b>{/늘림/.test(cloth.mend) && <span className="block">늘리는 수선은 수선집에 먼저 물어봐야 해서 함께 맡기지 않아요.</span>}</p>}
            <fieldset><legend className="mb-2 font-bold">고칠 곳</legend>{options.map(([name, price]) => <label key={name} className="flex min-h-13 items-center gap-3 border-b border-stone-200 text-lg"><input type="checkbox" checked={chosen.includes(name)} onChange={(event) => setChosen(event.target.checked ? [...chosen, name] : chosen.filter((item) => item !== name))} className="size-5 accent-ink" /><span className="flex-1">{name}{amounts.get(name) && ` ${amounts.get(name)}`}</span><b>{won(price)}</b></label>)}</fieldset>
            {noShop || <ShopPick shops={shops.data!} value={shop!.id} onChange={setShopId} />}
            {cloth.isOwned
              ? <Button disabled={!shop || chosen.length === 0} onClick={() => send(product.name, chosen.map((name) => [name, amounts.get(name)].filter(Boolean).join(" ")).join(", "), fixPrice)}>{chosen.length ? `${won(fixPrice)} 맡기기` : "맡기기"}</Button>
              : <div className="grid gap-2"><p>아직 사지 않은 옷이에요. 옷을 산 뒤에 맡길 수 있어요.</p><ButtonLink href={`/products/${product.id}`}>상품 보러 가기</ButtonLink></div>}
          </div>
        </div>
      ) : (
        <div className="mt-6 grid items-start gap-8 md:grid-cols-2">
          <Mannequin body={member.body} label="맞춤 바지를 입은 모습" className="h-[clamp(380px,60vh,580px)] w-full rounded-2xl bg-[#f1efec] py-4" items={[{ garment, colorHex: paints.find(([name]) => name === paint)![1], detail: fabrics[fabric].detail as Product["detail"] }]} />
          <div className="grid gap-6">
            <Choices legend="옷감" value={fabric} onChange={setFabric} options={(Object.keys(fabrics) as (keyof typeof fabrics)[]).map((value) => ({ value, label: fabrics[value].label }))} />
            <Choices legend="색" value={paint} onChange={setPaint} options={paints.map(([name]) => ({ value: name, label: name }))} />
            <Choices legend="통" value={ease} onChange={setEase} options={[{ value: "slim", label: "좁게" }, { value: "straight", label: "일자" }, { value: "wide", label: "넓게" }]} />
            <label className="font-bold"><span className="flex justify-between">길이<output className="text-xl font-black">{length === 0 ? "발목에 딱" : length < 0 ? `${-length}cm 짧게` : `${length}cm 길게`}</output></span><input type="range" aria-label="길이" min={-12} max={4} value={length} onChange={(event) => setLength(Number(event.target.value))} className="h-11 w-full accent-ink" /></label>
            {noShop}
            <Button disabled={!shop} onClick={() => send("맞춤 바지", `${fabrics[fabric].label}, ${paint}, ${length === 0 ? "발목에 딱" : `길이 ${length}cm`}`, makePrice)}>{won(makePrice)} 제작 주문하기</Button>
          </div>
        </div>
      )}
    </Page>
  );
}
/** 산 옷이 나중에 끼어들면 고른 옷의 자리가 밀려 다른 옷을 맡기게 되므로, 다 받은 뒤에 고르게 한다. */
function CareWhenReady({ member }: { member: Member }) {
  const { owned, isFetching, error, retry } = useOwned();
  if (isFetching) return <Page title="수선 / 맞춤 제작"><BoxLoading /></Page>;
  if (error) return <Page title="수선 / 맞춤 제작"><LoadFailed what="산 옷을" error={error} onRetry={retry} /></Page>;
  return <Care member={member} owned={owned} />;
}
export const CarePage = () => <MemberOnly path="/care">{(member) => <CareWhenReady member={member} />}</MemberOnly>;
