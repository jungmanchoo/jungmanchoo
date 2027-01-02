import { create } from "zustand";
import type { Receiver } from "@/api/contract";
import { sampleMember } from "@/features/shell/shop-store";

/* 임시: 배송지, 카드, 개인정보, 설정을 서버에 이으면 이 파일을 지운다(docs/specs/web-v2.md의 "마이페이지"). */

export type Address = Pick<Receiver, "name" | "phone" | "address"> & { id: string };
export type Card = { id: string; name: string; last: string; color: string };
export const graphics = ["상", "중", "하"] as const;

/** 새 배송지의 칸에 미리 적어 두는 값 */
export const sampleAddress = { name: sampleMember.name, phone: "010-0000-0000", address: "서울시 떼껄룩구 [새 주소]" };
export const sampleProfile = { nickname: "치즈껄룩 4821", phone: sampleAddress.phone };

type MeSample = {
  /** 프로필 사진을 기본 이미지로 바꿨는지 */
  isBasicFace: boolean;
  /** 첫 번째가 기본 배송지 */
  addresses: Address[];
  /** 첫 번째가 기본 카드 */
  cards: Card[];
  graphic: (typeof graphics)[number];
  /** 켜 둔 설정과 동의 */
  isOn: Record<"alerts" | "adMail" | "marketing" | "body", boolean>;
};
/** 화면을 보는 동안만 기억한다. 새로고침하면 처음으로 돌아간다. */
export const useMeSample = create<MeSample>()(() => ({
  isBasicFace: false,
  addresses: [
    { ...sampleAddress, id: "home", address: "서울시 떼껄룩구 [저장한 주소], [동, 호수]" },
    { ...sampleAddress, id: "work", address: "서울시 떼껄룩구 [회사 주소], [층]" },
  ],
  cards: [{ id: "daily", name: "생활 카드", last: "0000", color: "#2b3a4f" }, { id: "travel", name: "여행 카드", last: "0000", color: "#bba98b" }],
  graphic: "중",
  isOn: { alerts: true, adMail: false, marketing: false, body: true },
}));
