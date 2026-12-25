"use client";
import type { ReactNode } from "react";
import { ButtonLink, Empty } from "@/features/shell/ui";
import { useWork } from "./work-store";

export function SellerGate({ children }: { children: ReactNode }) {
  const approved = useWork((state) => state.shop?.status === "approved");
  if (approved) return children;
  return <div className="wrap pt-10"><Empty title="입점이 승인되면 옷을 올릴 수 있어요"><ButtonLink href="/seller">입점 신청 보기</ButtonLink></Empty></div>;
}
