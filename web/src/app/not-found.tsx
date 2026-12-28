import type { Metadata } from "next";
import { ClerkPanic } from "@/features/clerk/clerk-face";
import { ButtonLink, Empty } from "@/features/shell/ui";

export const metadata: Metadata = { title: "없는 화면 | Take a Look" };

export default function NotFound() {
  return <div className="wrap pt-10"><Empty picture={<ClerkPanic className="w-52 sm:w-60" />} title="없는 화면이에요"><ButtonLink href="/">홈으로 가기</ButtonLink></Empty></div>;
}
