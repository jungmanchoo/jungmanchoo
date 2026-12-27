"use client";
import { Cat } from "lucide-react";
import { usePathname } from "next/navigation";
import { ClerkCompanion, quietPlaces } from "./clerk-companion";
import { callClerk, useClerkOff } from "./clerk-store";

/** 돌아다니는 껄룩이. 손님이 끄면 다시 켜는 단추만 구석에 남긴다. */
export function Clerk() {
  const path = usePathname();
  const off = useClerkOff((state) => state.off);
  if (!off) return <ClerkCompanion />;
  if (quietPlaces.includes(path)) return null;
  // 새 옷 알림(z-10)이 뜨면 그 단추를 가리지 않게 뒤로 간다.
  return (
    <button id="clerk-on" type="button" onClick={() => callClerk()} aria-label="껄룩이 켜기" className="press fixed bottom-[calc(80px+env(safe-area-inset-bottom))] right-3 z-5 flex size-11 items-center justify-center gap-1.5 rounded-full border-2 border-ink bg-white font-bold hover:bg-stone-100 lg:bottom-4 lg:right-4 lg:w-auto lg:px-4">
      <Cat size={22} aria-hidden /><span className="max-lg:hidden">껄룩이 켜기</span>
    </button>
  );
}
