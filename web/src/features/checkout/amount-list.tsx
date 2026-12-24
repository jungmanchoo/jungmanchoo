import { won } from "@/features/catalog/sample-products";

export function AmountList({ goods, hems, discount, shipping, total, label }: { goods: number; hems: number; discount: number; shipping: number; total: number; label: string }) {
  const rows = [["상품", goods], ...(hems > 0 ? [["밑단 수선", hems]] : []), ...(discount > 0 ? [["쿠폰", -discount]] : []), ["배송비", shipping]] as [string, number][];
  return (
    <dl className="grid gap-2">
      {rows.map(([name, amount]) => <div key={name} className="flex justify-between"><dt>{name}</dt><dd className="tabular-nums">{won(amount)}</dd></div>)}
      <div className="mt-2 flex items-baseline justify-between border-t border-stone-300 pt-4 font-black"><dt>{label}</dt><dd className="text-2xl tabular-nums">{won(total)}</dd></div>
    </dl>
  );
}
