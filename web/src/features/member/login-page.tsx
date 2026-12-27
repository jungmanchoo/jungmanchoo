"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useLogin } from "@/api/queries";
import { SERVER } from "@/api/server";
import { useWork } from "@/features/seller/work-store";
import { sampleMember, useShop } from "@/features/shell/shop-store";
import { Logo } from "@/features/shell/site-shell";
import { Button } from "@/features/shell/ui";
import { AccountFields } from "./account-fields";

function LoginForm({ onDone }: { onDone: () => void }) {
  const [account, setAccount] = useState({ email: "", password: "" });
  const login = useLogin();
  return (
    <form onSubmit={(event) => { event.preventDefault(); if (!login.isPending) login.mutate(account, { onSuccess: onDone }); }} className="grid gap-4">
      <AccountFields value={account} onChange={setAccount} />
      {login.error && <p role="alert" className="error">{login.error.message}</p>}
      <Button type="submit" disabled={!account.email.trim() || !account.password || login.isPending}>{login.isPending ? "로그인하는 중" : "로그인"}</Button>
    </form>
  );
}

/** 연습 서버에서는 모양만 있다. 진짜 계정과 비밀번호를 받지 않고 예시 손님으로 들어간다. */
export function LoginPage() {
  const router = useRouter();
  const { join, returnTo, set } = useShop();
  const goBack = () => { set({ returnTo: null }); router.push(returnTo ?? "/"); };
  const enter = () => { join(sampleMember); goBack(); };
  const enterShop = () => { if (!useWork.getState().shop) useWork.getState().openSampleShop(); router.push("/seller"); };
  return (
    <div className="mx-auto max-w-md px-5 pt-14">
      <h1 className="sr-only">로그인</h1><div className="mb-9 flex justify-center text-[1.3em]"><Logo /></div>
      {SERVER ? <LoginForm onDone={goBack} /> : <div className="grid gap-3">
        <div className="field flex items-center text-stone-500">이메일</div><div className="field flex items-center text-stone-500">비밀번호</div>
        <Button onClick={enter}>로그인</Button><Button tone="yellow" onClick={enter}>간편 로그인</Button>
      </div>}
      <div className="mt-4 flex justify-center gap-6"><Link href="/join" className="press inline-flex min-h-11 items-center font-bold underline underline-offset-4">회원가입</Link>{!SERVER && <button type="button" onClick={enterShop} className="min-h-11 underline underline-offset-4">판매자로 로그인</button>}</div>
    </div>
  );
}
