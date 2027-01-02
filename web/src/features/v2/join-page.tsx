"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { SERVER } from "@/api/server";
import { useShop } from "@/features/shell/shop-store";
import { AccountFrame, AgreeRow, AlertText, Field, noSave, OtherWay, Pair, RoundCheck } from "./account-parts";
import { tellUnready } from "./notice";
import { lineButton, sunButton } from "./order-parts";
import { sampleJoin, takenEmail, takenNickname, useJoining } from "./sample-account";
import { type TermsKey, termsKeys, termsOf } from "./terms";
import { useTermsWindow } from "./terms-window";

const roles = { buyer: "구매자", seller: "판매자" };
type Draft = { name: string; nickname: string; email: string; password: string; birth: string };
/** 화면에 나오는 차례. 첫 번째 틀린 칸으로 보낼 때 쓴다. */
const order: (keyof Draft)[] = ["name", "nickname", "email", "password", "birth"];
const usable = { good: "쓸 수 있는 이메일이에요" };

const isEmail = (text: string) => /^\S+@\S+\.\S+$/.test(text.trim());
/** 20010315처럼 여덟 자리이고, 달력에 있는 지난 날인지 본다. */
function isBirth(text: string) {
  if (!/^(19|20)\d{6}$/.test(text)) return false;
  const day = `${text.slice(0, 4)}-${text.slice(4, 6)}-${text.slice(6)}`;
  const date = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(day) && date.getTime() < Date.now();
}
const emailProblem = (email: string) => (!email.trim() ? "이메일을 적어주세요" : isEmail(email) ? undefined : "이메일을 끝까지 적어주세요");

/** 비우면 정해 주는 이름을 쓰니 괜찮다. */
const nicknameProblem = (nickname: string) => (nickname && (nickname.length < 2 || nickname.length > 12) ? "2자에서 12자 사이로 적어주세요" : nickname === takenNickname ? "이미 쓰고 있는 닉네임이에요" : undefined);

const checkDraft = ({ name, nickname, email, password, birth }: Draft): Partial<Draft> => ({
  ...(name.trim() ? {} : { name: "이름을 적어주세요" }),
  ...(nicknameProblem(nickname.trim()) ? { nickname: nicknameProblem(nickname.trim()) } : {}),
  ...(emailProblem(email) ? { email: emailProblem(email) } : {}),
  ...(password.length >= 8 ? {} : { password: password ? "8자 이상 적어주세요" : "비밀번호를 적어주세요" }),
  ...(isBirth(birth) ? {} : { birth: birth ? "생년월일을 20010315처럼 적어주세요" : "생년월일을 적어주세요" }),
});

/** 새 디자인의 회원가입. 모양만 있다. 명세는 docs/specs/web-v2.md의 "로그인, 가입" */
export function JoinPage() {
  const router = useRouter();
  const [role, setRole] = useState<keyof typeof roles>("buyer");
  const [draft, setDraft] = useState<Draft>(sampleJoin);
  /** 중복 확인을 눌러서 안 것. 이메일을 고치면 지운다. */
  const [checked, setChecked] = useState<{ error?: string; good?: string }>(usable);
  const [agreed, setAgreed] = useState<TermsKey[]>([]);
  const [triedOnce, setTriedOnce] = useState(false);
  const { open, termsWindow } = useTermsWindow();

  const problems: Partial<Draft> = checkDraft(draft);
  if (!problems.email && !checked.good) problems.email = checked.error ?? "중복 확인을 눌러주세요";
  const errors = triedOnce ? problems : {};
  const missing = termsKeys.find((key) => termsOf(key).required && !agreed.includes(key));

  const field = (key: keyof Draft, label: string) => ({
    id: `join-${key}`, name: key, label, value: draft[key], error: errors[key],
    onChange: (event: { target: { value: string } }) => setDraft({ ...draft, [key]: event.target.value }),
  });
  /** 임시: 서버에 이메일이 있는지 묻는 주소가 아직 없다. */
  const checkEmail = () => {
    const problem = emailProblem(draft.email);
    setChecked(problem ? { error: problem } : draft.email.trim() === takenEmail ? { error: "이미 가입한 이메일이에요" } : usable);
  };
  /** 임시: 연습 서버에서는 이름만 저장한다. 이을 때 useSignup으로 바꾼다. 닉네임, 생년월일, 약관 동의는 서버에 아직 없다. */
  const join = () => {
    setTriedOnce(true);
    const wrong = order.find((key) => problems[key]);
    if (wrong || missing) { document.getElementById(wrong ? `join-${wrong}` : `terms-${missing}`)?.focus(); return; }
    if (!SERVER) useShop.getState().signUp(draft.name.trim());
    useJoining.setState({ agreedBody: agreed.includes("body"), hasBody: false });
    // 가입한 뒤 뒤로 가도 가입 칸이 다시 나오지 않게 기록을 바꿔 쓴다.
    if (role === "seller") { tellUnready("새 화면의 판매자 화면은"); router.replace("/v2"); } else router.replace("/v2/join/body");
  };

  return (
    <AccountFrame title="회원가입" note={noSave} backTo="/v2">
      <form noValidate onSubmit={(event) => { event.preventDefault(); join(); }}>
        <div className="grid gap-5.5">
          <Pair id="join-role" label="회원 종류" options={roles} value={role} onPick={setRole} />
          <Field {...field("name", "이름")} placeholder="이름" autoComplete="name" maxLength={20} />
          <Field {...field("nickname", "닉네임 (선택)")} placeholder="비우면 치즈껄룩 4821" autoComplete="nickname" maxLength={20} hint="룩로그와 후기에 이름 대신 보여요" />
          <Field {...field("email", "이메일")} type="email" autoComplete="email" placeholder="이메일" maxLength={254} hint="로그인할 때 아이디로 써요"
            error={checked.error ?? errors.email} good={checked.good}
            onChange={(event) => { setDraft({ ...draft, email: event.target.value }); setChecked({}); }}
            side={<button type="button" onClick={checkEmail} className={`${lineButton} h-13 shrink-0 px-4`}>중복 확인</button>} />
          <Field {...field("password", "비밀번호")} type="password" autoComplete="new-password" placeholder="비밀번호" maxLength={100} hint="8자 이상 적어주세요" />
          <Field {...field("birth", "생년월일")} inputMode="numeric" autoComplete="bday" placeholder="예: 20010315" maxLength={8} hint="체형을 잴 때 나이를 계산하는 데 써요"
            onChange={(event) => setDraft({ ...draft, birth: event.target.value.replace(/\D/g, "") })} />
        </div>

        <fieldset className="mt-4.5">
          <legend className="sr-only">약관 동의</legend>
          <RoundCheck checked={agreed.length === termsKeys.length} onChange={(event) => setAgreed(event.target.checked ? termsKeys : [])} className="text-[17px] font-bold">전체 동의하기</RoundCheck>
          <div className="mt-2 border-t border-ink/12 pt-1.5">
            {termsKeys.map((key) => <AgreeRow key={key} term={key} checked={agreed.includes(key)} invalid={triedOnce && termsOf(key).required && !agreed.includes(key)} onOpen={open} onCheck={(on) => setAgreed(on ? [...agreed, key] : agreed.filter((one) => one !== key))} />)}
          </div>
          {triedOnce && missing && <AlertText>필수 약관에 동의해주세요</AlertText>}
        </fieldset>
        <button type="submit" className={`${sunButton} press mt-4 h-14 w-full`}>가입하기</button>
      </form>
      <OtherWay question="이미 회원이세요?" href="/v2/login">로그인</OtherWay>
      {termsWindow}
    </AccountFrame>
  );
}
