"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { SERVER } from "@/api/server";
import { sampleMember, useShop } from "@/features/shell/shop-store";
import { AccountFrame, Field, noSave, OtherWay, RoundCheck } from "./account-parts";
import { tellUnready } from "./notice";
import { lineButton, quiet, sunButton } from "./order-parts";
import { sampleLogin, takenEmail } from "./sample-account";

/** 새 디자인의 로그인. 모양만 있다. 명세는 docs/specs/web-v2.md의 "로그인, 가입" */
export function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState(sampleLogin.email);
  const [password, setPassword] = useState(sampleLogin.password);
  const [triedOnce, setTriedOnce] = useState(false);
  const [isWrong, setIsWrong] = useState(false);
  const noEmail = !email.trim(), noPassword = !password;

  /** 임시: 연습 서버에서는 예시 손님으로 들어가고, 쇼핑몰 서버에서는 로그인하지 않고 화면만 옮긴다. 이을 때 useLogin으로 바꾼다. */
  const login = () => {
    setTriedOnce(true);
    if (noEmail || noPassword) { document.getElementById(noEmail ? "login-email" : "login-password")?.focus(); return; }
    if (email.trim() === takenEmail) { setIsWrong(true); document.getElementById("login-password")?.focus(); return; }
    if (!SERVER) useShop.getState().join(sampleMember);
    const { returnTo, set } = useShop.getState();
    set({ returnTo: null });
    router.push(returnTo?.startsWith("/v2") ? returnTo : "/v2");
  };
  const wide = `${lineButton} h-14 w-full`;
  return (
    <AccountFrame title="로그인" note={noSave} backTo="/v2">
      <form noValidate onSubmit={(event) => { event.preventDefault(); login(); }}>
        <div className="grid gap-5.5">
          <Field id="login-email" label="이메일" type="email" name="email" autoComplete="username" placeholder="이메일" maxLength={254} value={email} error={triedOnce && noEmail ? "이메일을 적어주세요" : undefined} onChange={(event) => { setEmail(event.target.value); setIsWrong(false); }} />
          <Field id="login-password" label="비밀번호" type="password" name="password" autoComplete="current-password" placeholder="비밀번호" maxLength={100} value={password} error={triedOnce && noPassword ? "비밀번호를 적어주세요" : isWrong ? "이메일이나 비밀번호가 맞지 않아요" : undefined} onChange={(event) => { setPassword(event.target.value); setIsWrong(false); }} />
        </div>
        <div className="my-3 flex items-center justify-between">
          <RoundCheck>아이디 저장</RoundCheck>
          <button type="button" onClick={() => tellUnready("비밀번호 찾기는")} className="min-h-11 underline underline-offset-4">비밀번호 찾기</button>
        </div>
        <button type="submit" className={`${sunButton} press h-14 w-full`}>로그인</button>
      </form>
      <div className={`my-5.5 flex items-center gap-3.5 leading-5 ${quiet}`}><hr className="flex-1 border-ink/12" />또는<hr className="flex-1 border-ink/12" /></div>
      <div className="grid gap-2.5">
        <button type="button" onClick={() => tellUnready("카카오 로그인은")} className={wide}>카카오로 로그인</button>
        <button type="button" onClick={() => tellUnready("구글 로그인은")} className={wide}>구글로 로그인</button>
      </div>
      <OtherWay question="아직 회원이 아니세요?" href="/v2/join">회원가입</OtherWay>
    </AccountFrame>
  );
}
