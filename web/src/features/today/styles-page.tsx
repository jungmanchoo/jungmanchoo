"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { won } from "@/features/catalog/sample-products";
import { BoxLoading, LoadFailed } from "@/features/shell/loading";
import { Page, Tag } from "@/features/shell/parts";
import { useShop } from "@/features/shell/shop-store";
import { Button, ButtonLink, Empty } from "@/features/shell/ui";
import { LookPicture } from "./look-picture";
import { type Look, type LookRule, makeLooks, reads, word } from "./looks";
import { putOn, useWardrobe } from "./use-wardrobe";

/** wants는 옷 이름에서 먼저 찾는 말. 맞는 옷이 없으면 같은 추구미의 다른 옷으로 채운다. */
const styles: (LookRule & { name: string; tag: string; bg: string })[] = [
  { name: "드라마 속 팀장님", tag: "드라마", bg: "#dfe3e8", taste: "neat", slots: ["bottom", "top", "outer"], wants: { top: reads(word.shirt, /니트|스웨터|\b(?:knit|sweater)\b/), bottom: /슬랙스|치노|테이퍼드|\b(?:slacks|chino|tapered)\b/i, outer: reads(word.wool, /코트|블레이저|\b(?:coat|blazer)\b/) } },
  { name: "무대 뒤 가수", tag: "무대", bg: "#f3d9df", taste: "bold", slots: ["outer", "bottom", "top"], wants: { top: /그래픽|프린트|니트|\b(?:graphic|print|knit)\b/i, bottom: /부츠컷|플레어|데님|\b(?:flare|denim)\b/i, outer: reads(word.fur, /가죽|무스탕|시어링|크롭|MA-1|\b(?:leather|shearling)\b/) } },
  { name: "공항에서 만난 배우", tag: "공항", bg: "#e6e0d3", taste: "easy", slots: ["bottom", "top", "outer"], wants: { top: /후드|후디|맨투맨|니트|\b(?:hoody|hoodie|knit)\b/i, bottom: /와이드|데님|카고|\b(?:wide|denim|cargo|sweatpants)\b/i, outer: reads(word.down, /점퍼|파카|\b(?:jumper|parka)\b/) } },
  { name: "화보 속 모델", tag: "화보", bg: "#dce8df", taste: "bold", slots: ["bottom", "top"], wants: { top: /니트|스웨터|\b(?:knit|sweater)\b/i, bottom: /스커트|벨벳|부츠컷|플레어|코듀로이|\b(?:skirt|velvet|flare|corduroy)\b/i } },
];

/** 느낌마다 지금 파는 옷으로 맞춘 한 벌을 내 몸에 입어 보기. 실제 연예인 이름과 사진은 쓰지 않는다. */
export function StylesPage() {
  const router = useRouter();
  const { member, set } = useShop();
  const { pieces, allPieces, isPending, error, retry } = useWardrobe();
  const looks = useMemo(() => makeLooks(pieces, styles), [pieces]);
  const shown = styles.flatMap((style, index) => { const look = looks[index]; return look ? [{ ...style, look }] : []; });
  const tryOn = (look: Look) => {
    if (!member) { set({ returnTo: "/styles" }); router.push("/join"); return; }
    putOn(look, member);
    router.push("/closet");
  };
  return (
    <Page title="스타일 입어 보기">
      {isPending ? <BoxLoading className="h-[60vh]" /> : error ? <LoadFailed what="옷을" error={error} onRetry={retry} />
      : shown.length === 0 ? <Empty title={makeLooks(allPieces, styles).some((look) => look) ? "위아래 모두 맞는 옷이 아직 없어요" : "한 벌로 맞출 옷이 아직 부족해요"}><ButtonLink href="/list/all">옷 보러 가기</ButtonLink></Empty> : (
        <ul className="grid grid-cols-2 gap-x-4 gap-y-10 lg:grid-cols-4">
          {shown.map(({ name, tag, bg, look }) => {
            const items = (["outer", "top", "bottom"] as const).flatMap((slot) => look[slot]?.product ?? []);
            return (
              <li key={name} className="flex min-w-0 flex-col">
                <div className="flex flex-1 flex-col rounded-2xl p-3" style={{ background: bg }}><div><Tag>{tag}</Tag></div><LookPicture look={look} className="mt-2 flex-1" /></div>
                <h2 className="mt-3 text-lg font-black">{name}</h2>
                <ul className="mt-1">{items.map((product) => <li key={product.id}><Link href={`/products/${product.id}`} className="flex min-h-11 items-center justify-between gap-2 text-[15px] hover:underline hover:underline-offset-4"><span className="min-w-0 truncate">{product.name}</span><span className="shrink-0 tabular-nums">{won(product.salePrice)}</span></Link></li>)}</ul>
                <p className="flex justify-between border-t border-stone-300 pt-2 font-bold"><span>한 벌</span><span className="tabular-nums">{won(items.reduce((sum, { salePrice }) => sum + salePrice, 0))}</span></p>
                <Button tone="line" className="mt-3 w-full" onClick={() => tryOn(look)}>입어 보기</Button>
              </li>
            );
          })}
        </ul>
      )}
    </Page>
  );
}
