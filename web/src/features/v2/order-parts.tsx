import type { ReactNode } from "react";
import { won } from "@/features/catalog/sample-products";

/* 장바구니, 주문, 주문 완료가 함께 쓰는 모양 */
export const sunButton = "rounded-[14px] bg-linear-to-b from-[#ffdc61] to-[#f9c52c] text-[17px] font-bold shadow-[0_8px_18px_#f9c52c4d] hover:brightness-97 disabled:cursor-default disabled:bg-none disabled:bg-[#e6e1dd] disabled:text-[#6f6861] disabled:shadow-none disabled:brightness-100";
export const lineButton = "press inline-flex items-center justify-center rounded-[14px] border border-ink bg-white font-bold hover:bg-ink/6";
export const pageStyle = "lg:@container px-5 pt-5 lg:px-14 lg:pb-16 lg:pt-10.5";
/** 왼쪽 메뉴를 펴면 자리가 줄어서, 창이 아니라 남은 너비로 금액 칸을 옆에 둘지 아래에 둘지 정한다. */
export const sideStyle = "lg:grid lg:grid-cols-1 lg:items-start lg:gap-x-8 lg:gap-y-9 @min-[900px]:grid-cols-[minmax(0,1fr)_320px] @min-[1040px]:grid-cols-[minmax(0,1fr)_380px] @min-[1040px]:gap-x-12";
export const cardStyle = "lg:rounded-2xl lg:border lg:border-ink/12 lg:p-6";
export const partTitle = "text-lg font-bold tracking-[-0.03em]";
export const quiet = "text-[#5c5650]";

export const PageTitle = ({ children }: { children: string }) => <h1 className="text-[32px] font-bold leading-10 tracking-[-0.04em] max-lg:hidden">{children}</h1>;

/** 금액 줄. 쿠폰과 수선은 있을 때만 나온다. */
export function Amounts({ goods, hems, discount = 0, shipping, total, label, plain = false }: { goods: number; hems: number; discount?: number; shipping: number; total: number; label: string; /** 웹에서도 금액을 굵게 쓰지 않는다 */ plain?: boolean }) {
  const rows = [["상품", goods], ...(hems > 0 ? [["밑단 수선", hems]] : []), ...(discount > 0 ? [["쿠폰", -discount]] : []), ["배송비", shipping]] as [string, number][];
  return (
    <dl className="tabular-nums">
      <div className="grid gap-2.5 lg:gap-3">{rows.map(([name, amount]) => <div key={name} className="flex justify-between"><dt className={quiet}>{name}</dt><dd className={plain ? "" : "lg:font-bold"}>{won(amount)}</dd></div>)}</div>
      <div className="mt-4 flex items-center justify-between border-t border-ink/12 pt-4 font-bold lg:mt-5 lg:pt-5"><dt>{label}</dt><dd className="text-[22px] leading-8 tracking-[-0.03em] lg:text-[26px]">{won(total)}</dd></div>
    </dl>
  );
}

/** 휴대폰에서 화면 아래에 붙는 단추 자리 */
export const PhoneBar = ({ children }: { children: ReactNode }) => <div className="fixed inset-x-0 bottom-0 z-20 border-t border-ink/12 bg-white px-5 pb-[calc(16px+env(safe-area-inset-bottom))] pt-3 lg:hidden">{children}</div>;
