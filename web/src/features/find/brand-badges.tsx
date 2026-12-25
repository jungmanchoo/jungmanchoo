import { SERVER } from "@/api/server";
import { UserCheck, MessageCircle, Repeat2, Ruler, Shirt, Sparkles, Truck, Undo2, type LucideIcon } from "lucide-react";

/** 서버가 최근 석 달 거래로 세어 줄 값. 지금은 지어낸 값이라 서버에 연결하면 보여 주지 않는다. */
type BrandRecord = { sizeMatchPercent: number; sizeReturnPercent: number; monthlyFittings: number; rebuyPercent: number; nextDayPercent: number; answerHours: number; openedDaysAgo: number; intro: string; moods: string[] };

const records: Record<string, BrandRecord> = {
  느린오후: { sizeMatchPercent: 97, sizeReturnPercent: 2, monthlyFittings: 1840, rebuyPercent: 41, nextDayPercent: 88, answerHours: 5, openedDaysAgo: 420, intro: "매일 입기 좋은 옷을 만들어요.", moods: ["출근룩", "미니멀", "슬랙스"] },
  모퉁이집: { sizeMatchPercent: 92, sizeReturnPercent: 5, monthlyFittings: 5210, rebuyPercent: 36, nextDayPercent: 98, answerHours: 1, openedDaysAgo: 510, intro: "기본을 가장 잘 만드는 작은 옷집이에요.", moods: ["데일리", "베이식", "셔츠와 니트"] },
  달밤옷방: { sizeMatchPercent: 98, sizeReturnPercent: 3, monthlyFittings: 970, rebuyPercent: 22, nextDayPercent: 84, answerHours: 7, openedDaysAgo: 260, intro: "한 벌로 오래 입는 겉옷을 만들어요.", moods: ["클래식", "겨울 코트", "포근한"] },
  두번째서랍: { sizeMatchPercent: 91, sizeReturnPercent: 6, monthlyFittings: 3460, rebuyPercent: 18, nextDayPercent: 97, answerHours: 6, openedDaysAgo: 190, intro: "편하게 걸치는 옷을 모아요.", moods: ["캐주얼", "와이드 핏", "데님"] },
  파랑새상회: { sizeMatchPercent: 90, sizeReturnPercent: 8, monthlyFittings: 640, rebuyPercent: 9, nextDayPercent: 96, answerHours: 1, openedDaysAgo: 18, intro: "기분 좋은 날 입을 옷을 골라요.", moods: ["페미닌", "데이트룩", "컬러 포인트"] },
};
const fresh: BrandRecord = { sizeMatchPercent: 0, sizeReturnPercent: 100, monthlyFittings: 0, rebuyPercent: 0, nextDayPercent: 0, answerHours: 99, openedDaysAgo: 0, intro: "매일 입기 좋은 옷을 만들어요.", moods: [] };
export const recordOf = (brand: string) => (SERVER ? { ...fresh, intro: "" } : records[brand] ?? fresh);

type Badge = { label: string; icon: LucideIcon; proof: string };
/** 판매자가 고르는 태그가 아니라 거래 기록이 기준을 넘으면 저절로 붙고, 내려가면 떨어진다. 기준 숫자는 팀이 정하기 전의 임시 값이다. */
export function badgesOf(brand: string): Badge[] {
  if (SERVER) return [];
  const record = recordOf(brand);
  return [
    record.sizeMatchPercent >= 95 && { label: "치수 정확", icon: Ruler, proof: `구매자 ${record.sizeMatchPercent}%가 사이즈표와 같대요` },
    record.sizeReturnPercent <= 3 && { label: "사이즈 반품 적음", icon: Undo2, proof: `100벌 중 ${record.sizeReturnPercent}벌만 반품했어요` },
    record.monthlyFittings >= 3000 && { label: "피팅 인기", icon: Shirt, proof: `이번 달 ${record.monthlyFittings.toLocaleString()}번 입어 봤어요` },
    record.rebuyPercent >= 30 && { label: "단골 많음", icon: Repeat2, proof: `구매자 ${record.rebuyPercent}%가 다시 샀어요` },
    record.nextDayPercent >= 95 && { label: "빠른 출발", icon: Truck, proof: `${record.nextDayPercent}%가 다음 날 안에 출발했어요` },
    record.answerHours <= 2 && { label: "답변 빠름", icon: MessageCircle, proof: `문의에 평균 ${record.answerHours}시간 안에 답해요` },
    record.openedDaysAgo <= 30 && { label: "신규 입점", icon: Sparkles, proof: record.openedDaysAgo ? `문을 연 지 ${record.openedDaysAgo}일 됐어요` : "오늘 문을 열었어요" },
  ].filter((badge) => badge !== false);
}

/** 상품 화면이나 홈처럼 좁은 자리에 이름만 놓는 태그 */
export const BrandBadges = ({ brand, count = 2 }: { brand: string; count?: number }) => (
  <ul aria-label={`${brand} 태그`} className="flex flex-wrap gap-1.5">
    {badgesOf(brand).slice(0, count).map(({ label, icon: Icon }) => <li key={label} className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-sunlight px-2.5 text-sm font-bold leading-7"><Icon size={15} />{label}</li>)}
  </ul>
);

/** 브랜드 화면에서 태그가 붙은 까닭을 숫자와 함께 보여 준다. */
export const BadgeProofs = ({ brand, fitCount }: { brand: string; fitCount: number | null }) => (
  <ul aria-label="브랜드 태그" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
    {[...(fitCount ? [{ label: `내 몸에 맞는 옷 ${fitCount}벌`, icon: UserCheck, proof: "내 치수로 모두 입혀 봤어요" }] : []), ...badgesOf(brand)].map(({ label, icon: Icon, proof }) => (
      <li key={label} className="flex items-center gap-3.5 rounded-2xl border border-stone-300 px-4 py-3.5">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-sun"><Icon size={22} /></span>
        <span><b className="block text-[17px]">{label}</b><span className="text-[15px] text-stone-700">{proof}</span></span>
      </li>
    ))}
  </ul>
);
