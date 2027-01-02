"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import type { Sex } from "@/features/fit/body";
import { AccountFrame, AgreeRow, AlertText, Field, noSave, Pair } from "./account-parts";
import { sunButton } from "./order-parts";
import { sampleBody, useJoining } from "./sample-account";
import { useTermsWindow } from "./terms-window";

const sexes: Record<Sex, string> = { female: "여성", male: "남성" };
/** 기존 체형 칸(member/body-fields.tsx)과 같은 범위다. 나이는 가입할 때 받은 생년월일로 안다. */
const sized = (text: string, min: number, max: number, empty: string) => (!text ? empty : Number(text) < min || Number(text) > max ? `${min}에서 ${max} 사이로 적어주세요` : undefined);

/** 새 디자인의 체형 정보. 모양만 있다. 명세는 docs/specs/web-v2.md의 "가입한 뒤" */
export function JoinBodyPage() {
  const router = useRouter();
  /** 건너뛴 손님이 체형을 찍으려고 해서 다시 물을 때 */
  const isForCamera = useSearchParams().get("next") === "camera";
  // 이 화면에서 동의해도 줄이 바로 사라지지 않게, 들어올 때의 값을 쓴다.
  const [agreedBefore] = useState(useJoining((state) => state.agreedBody));
  const [agreed, setAgreed] = useState(agreedBefore);
  const [sex, setSex] = useState<Sex | null>(sampleBody.sex);
  const [height, setHeight] = useState(sampleBody.heightCm);
  const [weight, setWeight] = useState(sampleBody.weightKg);
  const [triedOnce, setTriedOnce] = useState(false);
  const { open, termsWindow } = useTermsWindow();

  const problems = { sex: sex ? undefined : "성별을 골라주세요", height: sized(height, 130, 210, "키를 적어주세요"), weight: sized(weight, 30, 180, "몸무게를 적어주세요") };
  const errors: Partial<typeof problems> = triedOnce ? problems : {};
  /** 임시: 적은 값을 저장하지 않는다. 이을 때 useSaveBody로 보낸다. */
  const next = () => {
    setTriedOnce(true);
    const wrong = problems.sex ? "join-sex-first" : problems.height ? "join-height" : problems.weight ? "join-weight" : !agreed && "terms-body";
    if (wrong) { document.getElementById(wrong)?.focus(); return; }
    useJoining.setState({ hasBody: true, agreedBody: true });
    if (isForCamera) router.replace("/v2/join/camera"); else router.push("/v2/join/style");
  };
  const digits = (set: (text: string) => void) => (event: { target: { value: string } }) => set(event.target.value.replace(/\D/g, ""));
  return (
    <AccountFrame title="체형 정보" sub={isForCamera ? "치수를 재려면 키와 몸무게가 필요해요" : "내 몸에 맞는 사이즈를 찾는 데 써요"} note={noSave} onSkip={() => router.push(isForCamera ? "/v2" : "/v2/join/style")}>
      <form noValidate onSubmit={(event) => { event.preventDefault(); next(); }}>
        <div className="grid gap-5.5">
          <Pair id="join-sex" label="성별" options={sexes} value={sex} error={errors.sex} onPick={setSex} />
          <div className="grid grid-cols-2 items-start gap-3">
            <Field id="join-height" label="키" unit="cm" inputMode="numeric" placeholder="키" maxLength={3} value={height} error={errors.height} onChange={digits(setHeight)} />
            <Field id="join-weight" label="몸무게" unit="kg" inputMode="numeric" placeholder="몸무게" maxLength={3} value={weight} error={errors.weight} onChange={digits(setWeight)} />
          </div>
        </div>
        {!agreedBefore && <div className="mt-3"><AgreeRow term="body" checked={agreed} invalid={triedOnce && !agreed} onCheck={setAgreed} onOpen={open} />{triedOnce && !agreed && <AlertText>체형 정보 수집에 동의해주세요</AlertText>}</div>}
        <button type="submit" className={`${sunButton} press h-14 w-full ${agreedBefore ? "mt-5.5" : "mt-3"}`}>다음</button>
      </form>
      {termsWindow}
    </AccountFrame>
  );
}
