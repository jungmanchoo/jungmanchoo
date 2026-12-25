"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useWork } from "@/features/seller/work-store";
import { sampleMember, useShop } from "@/features/shell/shop-store";
import { Logo } from "@/features/shell/site-shell";
import { Button } from "@/features/shell/ui";

/** 로그인 모양만 있다. 진짜 계정과 비밀번호는 받지 않는다. */
export function LoginPage() {
  const router = useRouter();
  const { join, returnTo, set } = useShop();
  const enter = () => { join(sampleMember); set({ returnTo: null }); router.push(returnTo ?? "/"); };
  const enterShop = () => { if (!useWork.getState().shop) useWork.getState().openSampleShop(); router.push("/seller"); };
  return (
    <div className="mx-auto max-w-md px-5 pt-14">
      <h1 className="sr-only">로그인</h1><div className="mb-9 flex justify-center text-[1.3em]"><Logo /></div>
      <div className="grid gap-3">
        <div className="field flex items-center text-stone-500">이메일</div><div className="field flex items-center text-stone-500">비밀번호</div>
        <Button onClick={enter}>로그인</Button><Button tone="yellow" onClick={enter}>간편 로그인</Button>
      </div>
      <div className="mt-4 flex justify-center gap-6"><Link href="/join" className="press inline-flex min-h-11 items-center font-bold underline underline-offset-4">회원가입</Link><button type="button" onClick={enterShop} className="min-h-11 underline underline-offset-4">판매자로 로그인</button></div>
    </div>
  );
}
