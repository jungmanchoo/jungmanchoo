import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { showLooklog } from "@/features/community/looklog";

/** 룩로그를 숨긴 동안에는 주소를 직접 열어도 홈으로 보낸다. */
export default function Layout({ children }: { children: ReactNode }) {
  if (!showLooklog) redirect("/");
  return children;
}
