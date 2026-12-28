"use client";
import { useMemo, useState } from "react";
import { useSaveTaste } from "@/api/queries";
import { SERVER } from "@/api/server";
import type { Product } from "@/features/catalog/catalog-types";
import { ProductGrid } from "@/features/catalog/product-card";
import { useLife } from "@/features/shell/life-store";
import { BoxLoading, LoadFailed } from "@/features/shell/loading";
import { Bar, Page } from "@/features/shell/parts";
import { useShop } from "@/features/shell/shop-store";
import { Button, ButtonLink, Empty } from "@/features/shell/ui";
import { LookPicture } from "./look-picture";
import { type LookRule, makeLooks, mostPicked, type Taste, tastes } from "./looks";
import { suits, useWardrobe } from "./use-wardrobe";

const light: LookRule["slots"] = ["bottom", "top"];
const layered: LookRule["slots"] = ["bottom", "top", "outer"];
/** 한 번에 견줄 두 벌. 겹쳐 입은 정도가 비슷한 것끼리 놓는다. */
const pairs: [Taste, Taste, LookRule["slots"]][] = [["neat", "easy", light], ["bold", "neat", layered], ["easy", "bold", layered], ["neat", "easy", layered], ["bold", "easy", light]];
const SHOWN = 12;

/** 상의만 이어 나오지 않게 종류를 번갈아 놓는다. */
function mixKinds(products: Product[]): Product[] {
  const kinds = Object.values(Object.groupBy(products, ({ kind }) => kind));
  return Array.from({ length: Math.max(0, ...kinds.map((items) => items.length)) }, (_, index) => kinds.flatMap((items) => items[index] ?? [])).flat();
}

/** 지금 파는 옷으로 맞춘 두 벌 중 마음에 드는 쪽을 다섯 번 골라 추구미를 찾는다. */
export function TastePage() {
  const { account } = useShop();
  const { taste, put } = useLife();
  const save = useSaveTaste();
  const { products, allPieces, isPending, error, retry } = useWardrobe();
  const [picked, setPicked] = useState<Taste[] | null>(taste ? null : []);
  // 취향을 고르는 데에는 사이즈가 필요 없어서, 맞는 사이즈가 없는 옷도 견준다.
  const rounds = useMemo(() => {
    const looks = makeLooks(allPieces, pairs.flatMap(([a, b, slots]) => [{ taste: a, slots }, { taste: b, slots }]));
    return pairs.flatMap(([a, b], index) => {
      const [one, other] = [looks[index * 2], looks[index * 2 + 1]];
      return one && other ? [[{ taste: a, look: one }, { taste: b, look: other }]] : [];
    });
  }, [allPieces]);

  if (isPending) return <Page title={picked ? "어느 쪽이 더 좋으세요?" : "내 추구미"}><BoxLoading className="h-[60vh]" /></Page>;
  if (error) return <Page title="추구미 찾기"><LoadFailed what="옷을" error={error} onRetry={retry} /></Page>;

  const keep = (best: Taste) => {
    put({ taste: best });
    // 로그인하지 않은 손님의 추구미는 이 브라우저에만 두고, 가입할 때 미리 골라 둔다.
    if (!SERVER || account) save.mutate(best);
  };
  if (picked && picked.length < rounds.length) {
    const choose = (name: Taste) => {
      const next = [...picked, name];
      setPicked(next);
      if (next.length === rounds.length) { keep(mostPicked(next)); setPicked(null); }
    };
    return (
      <Page title="어느 쪽이 더 좋으세요?" action={<b className="text-lg tabular-nums">{picked.length + 1} / {rounds.length}</b>}>
        <Bar percent={(picked.length / rounds.length) * 100} />
        <div key={picked.length} className="enter mt-6 grid grid-cols-2 gap-3 sm:gap-6">
          {rounds[picked.length].map(({ taste: name, look }, index) => (
            <button key={name} type="button" aria-label={`${index + 1}번 옷차림: ${Object.values(look).map(({ product }) => product.name.trim()).join(", ")}`} onClick={() => choose(name)} className="rounded-2xl border-2 border-stone-200 bg-[#f1efec] p-2.5 hover:border-ink sm:p-5">
              <LookPicture look={look} className="mx-auto h-full max-w-90" />
            </button>
          ))}
        </div>
      </Page>
    );
  }
  if (!taste) return <Page title="추구미 찾기"><Empty title="견줘 볼 옷이 아직 부족해요"><ButtonLink href="/list/all">옷 보러 가기</ButtonLink></Empty></Page>;
  const mine = taste as Taste;
  const found = mixKinds(products.filter((product) => suits(product, mine))).slice(0, SHOWN);
  return (
    <Page title={<>내 추구미는 “{tastes[mine].name}”</>} action={rounds.length > 0 && <Button tone="line" onClick={() => setPicked([])}>다시 고르기</Button>}>
      <p className="mb-8 rounded-2xl bg-sunlight px-6 py-5 text-xl font-bold">{tastes[mine].text}</p>
      {save.error && <div role="alert" className="mb-8 flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-alert px-4 py-3 font-bold">추구미를 저장하지 못했어요. {save.error.message}<Button tone="line" onClick={() => save.mutate(mine)}>다시 저장하기</Button></div>}
      {found.length > 0 ? <ProductGrid products={found} /> : <Empty title={allPieces.some(({ product }) => suits(product, mine)) ? "내 사이즈에 맞는 옷이 아직 없어요" : "지금은 이 추구미에 맞는 옷이 없어요"}><ButtonLink href="/list/all">다른 옷 보기</ButtonLink></Empty>}
      <div className="mt-8 flex justify-end"><ButtonLink href="/styles">비슷한 스타일 입어 보기</ButtonLink></div>
    </Page>
  );
}
