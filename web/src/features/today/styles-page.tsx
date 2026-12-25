"use client";
import { useRouter } from "next/navigation";
import type { Outfit } from "@/features/shell/life-store";
import { bestChoice, Page, Tag, Worn } from "@/features/shell/parts";
import { exampleGuest, type Slot, useShop } from "@/features/shell/shop-store";
import { Button } from "@/features/shell/ui";

const styles: { name: string; tag: string; bg: string; ids: Partial<Record<Slot, [string, string]>> }[] = [
  { name: "드라마 속 팀장님", tag: "드라마", bg: "#dfe3e8", ids: { top: ["oxford", "화이트"], bottom: ["tapered", "네이비"], outer: ["long-coat", "차콜"] } },
  { name: "무대 뒤 가수", tag: "무대", bg: "#f3d9df", ids: { top: ["vneck", "와인"], bottom: ["wide-denim", "진청"], outer: ["crop-jacket", "블랙"] } },
  { name: "공항에서 만난 배우", tag: "공항", bg: "#e6e0d3", ids: { top: ["knit", "크림"], bottom: ["wide-slacks", "베이지"], outer: ["shirt-jacket", "카멜"] } },
  { name: "화보 속 모델", tag: "화보", bg: "#dce8df", ids: { top: ["knit", "올리브"], bottom: ["pleats-skirt", "차콜"] } },
];

/** 연예인 스타일을 내 몸에 입어 보기. 실제 연예인 이름과 사진은 쓰지 않는다. */
export function StylesPage() {
  const router = useRouter();
  const { member, wear, set } = useShop();
  const wearer = member ?? exampleGuest;
  const outfitOf = (ids: (typeof styles)[number]["ids"]): Outfit => Object.fromEntries(Object.entries(ids).map(([slot, [id, color]]) => [slot, bestChoice(wearer, id, color)]));
  const tryOn = (outfit: Outfit) => {
    if (!member) { set({ returnTo: "/styles" }); router.push("/join"); return; }
    (["outer", "top", "bottom"] as Slot[]).forEach((slot) => wear(slot, outfit[slot] ?? null));
    router.push("/closet");
  };
  return (
    <Page title="스타일 입어 보기">
      <ul className="grid grid-cols-2 gap-x-4 gap-y-8 lg:grid-cols-4">
        {styles.map(({ name, tag, bg, ids }) => {
          const outfit = outfitOf(ids);
          return <li key={name}><div className="rounded-2xl p-3" style={{ background: bg }}><Tag>{tag}</Tag><Worn body={wearer.body} outfit={outfit} label={`${name} 스타일을 입은 모습`} className="h-80 w-full" /></div><h2 className="mt-3 text-lg font-black">{name}</h2><Button tone="line" className="mt-2 w-full" onClick={() => tryOn(outfit)}>입어 보기</Button></li>;
        })}
      </ul>
    </Page>
  );
}
