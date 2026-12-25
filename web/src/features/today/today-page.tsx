"use client";
import { CloudRain, Snowflake, Sun } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { findProduct } from "@/features/catalog/products";
import { ProductRow } from "@/features/catalog/product-card";
import { ClerkFace } from "@/features/clerk/clerk-face";
import { bestChoice, Page, Worn } from "@/features/shell/parts";
import { exampleGuest, type Slot, slotOf, useShop } from "@/features/shell/shop-store";
import { Button, Choices } from "@/features/shell/ui";

const weathers = {
  snow: { label: "영하 3도, 눈", icon: Snowflake, reason: "춥고 눈이 와서 겉옷을 꼭 입어요.", outer: "long-coat" },
  clear: { label: "8도, 맑음", icon: Sun, reason: "낮에는 풀려서 가볍게 걸치면 돼요.", outer: "shirt-jacket" },
  rain: { label: "17도, 비", icon: CloudRain, reason: "비가 와서 바닥에 끌리지 않는 길이로 골랐어요.", outer: "" },
};
const places = {
  work: { label: "출근", top: "oxford", bottom: "slacks", reason: "회사에 어울리게 주름 잡힌 바지로 골랐어요." },
  date: { label: "데이트", top: "vneck", bottom: "wide-slacks", reason: "부드러운 니트에 선이 예쁜 바지를 맞췄어요." },
  interview: { label: "면접", top: "oxford", bottom: "tapered", reason: "앉아도 단정한 바지로 골랐어요." },
  trip: { label: "여행", top: "knit", bottom: "wide-denim", reason: "오래 걸어도 편한 옷이에요." },
};
type Weather = keyof typeof weathers;
type Place = keyof typeof places;

export function TodayPage() {
  const router = useRouter();
  const { member, wear, owned, set } = useShop();
  const [weather, setWeather] = useState<Weather>("snow");
  const [place, setPlace] = useState<Place>("work");
  const wearer = member ?? exampleGuest;
  const sky = weathers[weather];
  const ids = [sky.outer, places[place].top, weather === "rain" && place === "trip" ? "tapered" : places[place].bottom].filter(Boolean);
  const outfit = Object.fromEntries(ids.map((id) => [slotOf(findProduct(id)!.sizes[0].kind), bestChoice(wearer, id)]));
  const mine = ids.filter((id) => owned.some(({ productId }) => productId === id)).map((id) => findProduct(id)!.name);
  const tryOn = () => {
    if (!member) { set({ returnTo: "/today" }); router.push("/join"); return; }
    (["outer", "top", "bottom"] as Slot[]).forEach((slot) => wear(slot, outfit[slot] ?? null));
    router.push("/closet");
  };
  return (
    <Page title="오늘 뭐 입지">
      <div className="grid items-start gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="relative rounded-2xl bg-[#e4ecf1] py-4"><span className="absolute left-5 top-5 flex items-center gap-2 text-lg font-bold"><sky.icon size={26} />{sky.label}</span><Worn body={wearer.body} outfit={outfit} label="추천한 옷을 입은 모습" className="h-[clamp(360px,58vh,560px)] w-full" /></div>
        <div className="grid gap-6">
          <Choices legend="날씨" value={weather} onChange={setWeather} options={(Object.keys(weathers) as Weather[]).map((value) => ({ value, label: weathers[value].label }))} />
          <Choices legend="가는 곳" value={place} onChange={setPlace} options={(Object.keys(places) as Place[]).map((value) => ({ value, label: places[value].label }))} />
          <div className="flex gap-4 rounded-2xl bg-sunlight p-5"><ClerkFace className="size-12 shrink-0" /><p className="text-lg">{places[place].reason} {sky.reason}{member && mine.length > 0 && <b className="mt-1 block">옷장에 있는 {mine.join(", ")}도 넣었어요.</b>}</p></div>
          <Button onClick={tryOn}>{member ? "이대로 입어 보기" : "내 몸에 입혀 보기"}</Button>
        </div>
      </div>
      <div className="mt-12"><ProductRow products={ids.map((id) => findProduct(id)!)} /></div>
    </Page>
  );
}
