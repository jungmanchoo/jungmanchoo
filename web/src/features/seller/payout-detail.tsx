import { won } from "@/features/catalog/sample-products";
import { type Payout, payoutBase, SAMPLE_FEE_PERCENT } from "./sample-seller-data";

export function PayoutDetail({ payout }: { payout: Payout }) {
  const lines = [
    ["판매 금액", payout.sales], ["반품", -payout.returned], ["확인 중인 반품", -payout.held],
    [`수수료 ${SAMPLE_FEE_PERCENT}%`, -Math.round((payoutBase(payout) * SAMPLE_FEE_PERCENT) / 100)],
  ] as const;
  return (
    <details className="mt-1">
      <summary className="min-h-11 cursor-pointer py-2.5 font-bold">어떻게 계산했나요?</summary>
      <dl className="grid gap-1 pb-2">
        {lines.filter(([, amount]) => amount !== 0).map(([label, amount]) => <div key={label} className="flex justify-between"><dt>{label}</dt><dd>{won(amount)}</dd></div>)}
      </dl>
    </details>
  );
}
