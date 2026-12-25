"use client";
import { ProductGrid } from "@/features/catalog/product-card";
import { useProductList } from "@/api/queries";
import { SERVER } from "@/api/server";
import { LoadFailed, ProductsLoading } from "@/features/shell/loading";
import { bestFit } from "@/features/fit/fit-rules";
import { useShop } from "@/features/shell/shop-store";
import { fakeNumber, useMark } from "@/features/shell/life-store";
import { Tag } from "@/features/shell/parts";
import { Button, ButtonLink, Empty } from "@/features/shell/ui";
import { BrandBanner, brandKeys } from "./brand-banner";
import { BadgeProofs, recordOf } from "./brand-badges";

export function BrandPage({ name }: { name: string }) {
  const query = useProductList({ brand: [name], sort: "new", limit: 50 });
  const { member } = useShop();
  const [following, setFollowing] = useMark(`follow:${name}`);
  const [banner] = useMark(brandKeys(name).banner);
  const [intro] = useMark(brandKeys(name).intro);
  if (query.isPending) return <div className="wrap pt-10"><ProductsLoading count={8} /></div>;
  if (!query.data) return <div className="wrap pt-10"><LoadFailed what="옷을" error={query.error} onRetry={() => void query.refetch()} /></div>;
  const { items: products, total } = query.data;
  if (products.length === 0) return <div className="wrap pt-10"><Empty title="아직 파는 옷이 없어요"><ButtonLink href="/">홈으로 가기</ButtonLink></Empty></div>;
  const fitCount = member && products.filter((product) => bestFit(member.body, product, member.preference).wearable).length;
  return (
    <>
      <BrandBanner photo={banner} products={products} />
      <div>
        <div className="wrap flex flex-wrap items-end justify-between gap-4 pt-8">
          <div><h1 className="text-5xl font-black">{name}</h1><p className="mt-3 text-lg">{intro || recordOf(name).intro}</p><ul aria-label="스타일" className="mt-4 flex flex-wrap gap-2">{recordOf(name).moods.map((mood) => <li key={mood}><Tag>#{mood}</Tag></li>)}</ul></div>
          <Button tone={following ? "line" : "dark"} onClick={() => setFollowing(following ? "" : "yes")}>{following ? "찜한 브랜드" : "브랜드 찜하기"}{!SERVER && ` ${(fakeNumber(name, 300, 2400) + Number(!!following)).toLocaleString()}`}</Button>
        </div>
      </div>
      <div className="wrap pt-8"><BadgeProofs brand={name} fitCount={fitCount} /><p className="mb-6 mt-10 text-lg">옷 <b>{total}</b>벌</p><ProductGrid products={products} /></div>
    </>
  );
}
