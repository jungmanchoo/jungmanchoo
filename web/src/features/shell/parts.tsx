"use client";
import { ChevronLeft, ChevronRight, Star } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { findProduct } from "@/features/catalog/products";
import { bestFit, hemToSuggest } from "@/features/fit/fit-rules";
import { Mannequin, type WornItem } from "@/features/fit/mannequin";
import type { Outfit } from "./life-store";
import { type Choice, type Member, exampleGuest, slotOf, useMyName, useShop } from "./shop-store";
import { ButtonLink, Empty } from "./ui";

export function Page({ title, back, action, narrow, children }: { title: ReactNode; back?: { href: string; label: string }; action?: ReactNode; narrow?: boolean; children: ReactNode }) {
  return (
    <div className={`wrap ${narrow ? "max-w-3xl" : "max-w-5xl"} pt-6 lg:pt-9`}>
      {back && <Link href={back.href} className="press -ml-1.5 mb-1 inline-flex min-h-11 items-center gap-1 font-medium text-stone-600"><ChevronLeft size={19} />{back.label}</Link>}
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="title">{title}</h1>{action}</div>
      <div className="mt-7">{children}</div>
    </div>
  );
}

export const Part = ({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) => (
  <section className="mt-12 first:mt-0"><div className="mb-4 flex min-h-11 items-center justify-between gap-3"><h2 className="text-2xl font-black">{title}</h2>{action}</div>{children}</section>
);

export const Tag = ({ tone = "line", children }: { tone?: "line" | "dark" | "sun" | "alert"; children: ReactNode }) => (
  <span className={`inline-block whitespace-nowrap rounded-full border-2 px-2.5 text-sm font-bold leading-6 ${{ line: "border-stone-300 bg-white", dark: "border-ink bg-ink text-white", sun: "border-ink bg-sun", alert: "border-alert bg-white text-alert" }[tone]}`}>{children}</span>
);

export const LinkRow = ({ href, icon, title, note, onClick }: { href: string; icon?: ReactNode; title: string; note?: ReactNode; onClick?: () => void }) => (
  <Link href={href} onClick={onClick} className="press-card flex min-h-16 items-center gap-4 border-b border-stone-200 px-1 py-2 hover:bg-stone-50">{icon}<b className="flex-1 text-[17px]">{title}</b><span className="text-right text-stone-600">{note}</span><ChevronRight size={19} className="shrink-0 text-stone-500" /></Link>
);

export const Bar = ({ percent, tone = "bg-ink" }: { percent: number; tone?: string }) => <span aria-hidden className="block h-3 flex-1 overflow-hidden rounded-full bg-stone-200"><span className={`block h-full rounded-full ${tone}`} style={{ width: `${percent}%` }} /></span>;

export const Stars = ({ value, onChange }: { value: number; onChange?: (value: number) => void }) => onChange
  ? <div role="radiogroup" aria-label="별점" className="flex">{[1, 2, 3, 4, 5].map((star) => <button key={star} type="button" role="radio" aria-checked={value === star} aria-label={`${star}점`} onClick={() => onChange(star)} className="grid size-12 place-items-center"><Star size={34} className={star <= value ? "fill-sun" : "text-stone-300"} /></button>)}</div>
  : <span role="img" aria-label={`별점 5점 중 ${value}점`} className="flex">{[1, 2, 3, 4, 5].map((star) => <Star key={star} size={17} className={star <= value ? "fill-sun" : "text-stone-300"} />)}</span>;

export const itemsOf = (outfit: Outfit): WornItem[] => (["bottom", "top", "outer"] as const).flatMap((slot) => {
  const choice = outfit[slot];
  const product = choice && findProduct(choice.productId);
  if (!choice || !product) return [];
  return [{
    garment: product.sizes.find(({ size }) => size === choice.size) ?? product.sizes[0], hemCutCm: choice.hemCutCm, detail: product.detail,
    colorHex: (product.colors.find(({ name }) => name === choice.colorName) ?? product.colors[0]).hex,
  }];
});

/** 옷 여러 벌을 입은 모습. 3D 컴포넌트가 오면 이 안만 바뀐다. */
export const Worn = ({ body, outfit, label, className = "" }: { body: Member["body"]; outfit: Outfit; label: string; className?: string }) => <Mannequin body={body} items={itemsOf(outfit)} label={label} className={className} />;

export const bestChoice = (member: Member, productId: string, colorName?: string): Choice => {
  const product = findProduct(productId)!;
  const fit = bestFit(member.body, product, member.preference);
  return { productId, size: fit.garment.size, colorName: colorName ?? product.colors[0].name, hemCutCm: hemToSuggest(fit) };
};
/** 다른 사람이 입은 옷을 내 사이즈로 바꾼다. */
export const refit = (member: Member, outfit: Outfit): Outfit => Object.fromEntries(Object.values(outfit).flatMap((choice) => {
  const product = choice && findProduct(choice.productId);
  return product ? [[slotOf(product.kind), bestChoice(member, product.id, choice.colorName)]] : [];
}));

/** 체형을 입력해야 쓸 수 있는 화면에서 대신 보여 주는 안내 */
export function NeedsBody({ path }: { path: string }) {
  const set = useShop((state) => state.set);
  return <div className="wrap pt-10"><Empty title="키와 몸무게를 적으면 내 몸에 입혀 볼 수 있어요"><ButtonLink href="/join" onClick={() => set({ returnTo: path })}>체형 입력</ButtonLink></Empty></div>;
}

/** 가입해야 볼 수 있는 화면. 내 몸이 꼭 필요한 화면은 needsBody를 켠다. */
export function MemberOnly({ path, needsBody, children }: { path: string; needsBody?: boolean; children: (member: Member) => ReactNode }) {
  const { member, set } = useShop();
  const name = useMyName();
  if (member) return children(member);
  if (name) return needsBody ? <NeedsBody path={path} /> : children({ ...exampleGuest, name });
  return <div className="wrap pt-10"><Empty title="로그인하고 볼 수 있어요"><div className="flex gap-2"><ButtonLink href="/join" tone="line" onClick={() => set({ returnTo: path })}>회원가입</ButtonLink><ButtonLink href="/login" onClick={() => set({ returnTo: path })}>로그인</ButtonLink></div></Empty></div>;
}
