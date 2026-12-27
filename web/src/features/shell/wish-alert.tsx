"use client";
import { X } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useWishes } from "@/api/queries";
import { type AlertKind, useShop } from "./shop-store";
import { Button } from "./ui";

export const alertNames: Record<AlertKind, { short: string; full: string }> = {
  pants: { short: "바지", full: "허리가 맞는 바지" },
  skirt: { short: "스커트", full: "허리가 맞는 스커트" },
  top: { short: "상의", full: "품이 맞는 상의" },
  outer: { short: "아우터", full: "품이 맞는 아우터" },
  dress: { short: "원피스", full: "원피스" },
};

/** 옷을 찜한 바로 뒤에만, 어떤 알림인지 적고 한 번 묻는다. 화면을 막지 않고 아래쪽에 붙는다. */
export function WishAlert() {
  const { member, alerts, declinedAlerts, answerAlert } = useShop();
  const wishes = useWishes().data;
  const path = usePathname();
  const [asked, setAsked] = useState<{ kind: AlertKind; accepted: boolean } | null>(null);
  const before = useRef(wishes);

  useEffect(() => {
    // 처음 받은 목록은 방금 찜한 것이 아니다.
    const had = before.current;
    const kind = had && wishes?.find(({ id }) => !had.some((product) => product.id === id))?.kind;
    before.current = wishes;
    if (kind && member && !alerts.includes(kind) && !declinedAlerts.includes(kind)) setAsked({ kind, accepted: false });
    else if (!wishes?.length) setAsked(null);
  }, [wishes, member, alerts, declinedAlerts]);
  useEffect(() => setAsked(null), [path]);

  if (!asked) return null;
  const { short, full } = alertNames[asked.kind];
  const answer = (accepted: boolean) => { answerAlert(asked.kind, accepted); setAsked(accepted ? { ...asked, accepted } : null); };
  return (
    <aside aria-live="polite" aria-label="새 옷 알림" className="enter sticky bottom-(--bar) z-10 mt-10 border-t-2 border-ink bg-sunlight">
      <div className="wrap flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4">
        {asked.accepted ? <>
          <p className="flex-1"><b className="text-lg">새 {short} 알림을 켰어요</b><br />내 옷장에서 끌 수 있어요.</p>
          <button type="button" aria-label="닫기" onClick={() => setAsked(null)} className="grid size-11 place-items-center rounded-full hover:bg-sun"><X size={22} /></button>
        </> : <>
          <b className="text-lg">{full} 신상 소식을 알림으로 받아 보시겠어요?</b>
          <div className="ml-auto flex gap-2"><Button tone="line" onClick={() => answer(false)}>다음에</Button><Button onClick={() => answer(true)}>새 {short} 알림 받기</Button></div>
        </>}
      </div>
    </aside>
  );
}
