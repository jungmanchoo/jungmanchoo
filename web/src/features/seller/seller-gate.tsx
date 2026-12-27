"use client";
import { type ReactNode, useEffect } from "react";
import { useMe } from "@/api/queries";
import { SERVER } from "@/api/server";
import { BoxLoading, LoadFailed } from "@/features/shell/loading";
import { useShop } from "@/features/shell/shop-store";
import { ButtonLink, Empty } from "@/features/shell/ui";
import { useWork } from "./work-store";

/** 서버에 연결했을 때, 로그인한 사람에게만 보여 준다. */
export function LoginGate({ path, children }: { path: string; children: ReactNode }) {
  const account = useShop((state) => state.account);
  const set = useShop((state) => state.set);
  const me = useMe();
  if (!account) return <div className="wrap pt-10"><Empty title="로그인하고 볼 수 있어요"><div className="flex gap-2"><ButtonLink href="/join" tone="line" onClick={() => set({ returnTo: path })}>회원가입</ButtonLink><ButtonLink href="/login" onClick={() => set({ returnTo: path })}>로그인</ButtonLink></div></Empty></div>;
  if (me.data) return children;
  return <div className="wrap max-w-5xl pt-10">{me.error ? <LoadFailed what="내 정보를" error={me.error} onRetry={() => void me.refetch()} /> : <BoxLoading />}</div>;
}

const NotApproved = () => <div className="wrap pt-10"><Empty title="입점이 승인되면 옷을 올릴 수 있어요"><ButtonLink href="/seller">입점 신청 보기</ButtonLink></Empty></div>;
/** 서버가 승인한 가게의 주인에게만 보여 준다. */
export function ApprovedGate({ children }: { children: ReactNode }) {
  const isApproved = useMe().data?.shop?.status === "approved";
  return <LoginGate path="/seller">{isApproved ? children : <NotApproved />}</LoginGate>;
}

/** 가게가 있으면 보여 준다. 운영자가 가게를 멈춰도 이미 받은 주문은 보내고 반품을 처리해야 한다. */
export function OwnerGate({ children }: { children: ReactNode }) {
  const hasShop = !!useMe().data?.shop;
  return <LoginGate path="/seller">{hasShop ? children : <NotApproved />}</LoginGate>;
}

/** 아직 서버에 잇지 않은 판매자 화면. 서버에 연결했어도 예시 가게로 보여 준다. */
export function SellerGate({ children }: { children: ReactNode }) {
  const shop = useWork((state) => state.shop);
  const openSampleShop = useWork((state) => state.openSampleShop);
  // 예전 연습 화면에서 신청해 본 브라우저에는 승인되지 않은 가게가 남아 있을 수 있다.
  useEffect(() => { if (SERVER && shop?.status !== "approved") openSampleShop(); }, [shop, openSampleShop]);
  if (shop?.status === "approved") return children;
  return SERVER ? null : <NotApproved />;
}
