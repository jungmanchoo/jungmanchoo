"use client";
import { Home, LayoutGrid, Menu, Shirt, UserRound, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useProductList } from "@/api/queries";
import type { GarmentKind } from "@/features/catalog/catalog-types";
import { kindNames, kinds } from "@/features/catalog/listing";
import { ProductPicture } from "@/features/catalog/product-card";
import { sampleProducts } from "@/features/catalog/sample-products";
import { showLooklog } from "@/features/community/looklog";
import { BottomBar } from "./bottom-bar";
import { shows } from "./unready";

/** 종류마다 가장 인기 있는 옷의 사진. 받지 못하면 그림으로 대신한다. */
function KindPicture({ kind, drawing }: { kind: GarmentKind; drawing?: null }) {
  const { data, isPending } = useProductList({ kind, sort: "popular", limit: 1 });
  // 받는 동안에는 자리를 비워 두어, 사진이 와도 옆 글자가 밀리지 않게 한다.
  if (isPending) return <i />;
  return <ProductPicture product={data?.items[0] ?? sampleProducts.find((product) => product.kind === kind)!} drawing={drawing} className="size-full object-cover!" />;
}

/** 옷 종류를 사진과 함께 고르는 목록. 사진이 없으면 글자만 보여 준다. */
export const KindList = ({ className = "" }: { className?: string }) => (
  <ul className={className}>
    {kinds.map((kind) => (
      <li key={kind}><Link href={`/list/${kind}`} className="press flex min-h-18 items-center gap-4 rounded-xl px-3 text-lg font-bold hover:bg-stone-100"><span className="size-14 shrink-0 overflow-hidden rounded-full bg-[#f1efec] p-2 empty:hidden has-[img]:p-0"><KindPicture kind={kind} drawing={null} /></span>{kindNames[kind]}</Link></li>
    ))}
    <li><Link href="/list/all" className="press flex min-h-12 items-center rounded-xl px-3 font-medium hover:bg-stone-100">전체보기</Link></li>
  </ul>
);

/** 휴대폰 홈에서 배너 아래에 놓는 둥근 바로가기 */
export const KindShortcuts = () => (
  <nav aria-label="옷 종류" className="wrap grid grid-cols-4 gap-2 pt-6 lg:hidden">
    {kinds.map((kind) => <Link key={kind} href={`/list/${kind}`} className="press grid justify-items-center gap-1.5 rounded-xl font-medium"><span className="aspect-square w-full max-w-18 overflow-hidden rounded-full bg-[#f1efec] p-3 has-[img]:p-0"><KindPicture kind={kind} /></span>{kindNames[kind]}</Link>)}
  </nav>
);

const tabs = [["/list/3d", "3D로 입어 보기"], ["/list/new", "신상품"], ["/list/ranking", "랭킹"], ["/list/sale", "세일"], ...(showLooklog ? [["/community", "룩로그"]] : []), ...(shows.today ? [["/today", "오늘 뭐 입지"]] : [])];

/** 검색 줄 아래의 메뉴 줄. 넓은 화면의 홈에서는 종류 목록이 배너 왼쪽에 늘 펼쳐져 있다. */
export function MenuRow({ path }: { path: string }) {
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path]);
  return (
    <nav aria-label="상품 메뉴" className="border-t border-stone-300">
      <div className="wrap relative flex items-center">
        {path === "/"
          ? <p className="mr-6 hidden h-15 w-52 items-center gap-3 border-x border-stone-300 px-4 font-bold lg:flex"><Menu size={20} />카테고리</p>
          : <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="mr-6 hidden h-15 w-52 items-center gap-3 border-x border-stone-300 px-4 font-bold hover:bg-stone-100 lg:flex">{open ? <X size={20} /> : <Menu size={20} />}카테고리</button>}
        <ul className="no-bar flex flex-1 gap-1 overflow-x-auto">
          {tabs.map(([href, label]) => <li key={href}><Link href={href} aria-current={path === href ? "page" : undefined} className="press flex h-14 items-center whitespace-nowrap border-b-3 border-transparent px-1.5 font-bold hover:text-black aria-[current]:border-ink sm:px-4 lg:h-15">{label}</Link></li>)}
        </ul>
        {open && <KindList className="enter absolute left-4 top-full z-30 w-64 rounded-b-2xl border border-stone-300 bg-white p-2 shadow-xl md:left-7" />}
      </div>
    </nav>
  );
}

const places = [
  { href: "/", label: "홈", icon: Home },
  { href: "/list/all", label: "카테고리", icon: LayoutGrid },
  { href: "/closet", label: "내 옷장", icon: Shirt },
  { href: "/me", label: "마이", icon: UserRound },
];

export const BottomNav = ({ path }: { path: string }) => (
  <BottomBar>
    <nav aria-label="아래 메뉴" className="grid flex-1 grid-cols-4">
      {places.map(({ href, label, icon: Icon }) => (
        <Link key={href} href={href} aria-current={path === href || (href === "/list/all" && path.startsWith("/list")) || (href !== "/" && path.startsWith(`${href}/`)) ? "page" : undefined}
          className="press grid justify-items-center gap-0.5 rounded-xl py-1.5 text-[13px] text-stone-600 aria-[current]:font-bold aria-[current]:text-ink">
          <Icon size={25} strokeWidth={2} />{label}
        </Link>
      ))}
    </nav>
  </BottomBar>
);
