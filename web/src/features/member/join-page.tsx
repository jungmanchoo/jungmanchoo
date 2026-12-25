"use client";
import { ShoppingBag, Store } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ApiError } from "@/api/client";
import type { BodyPart } from "@/api/contract";
import { useSaveBody, useSignup } from "@/api/queries";
import { SERVER } from "@/api/server";
import { findProduct } from "@/features/catalog/products";
import { type Body, type FitPreference, type Sex, estimateBody, stepCm } from "@/features/fit/body";
import { bestFit, preferenceNames } from "@/features/fit/fit-rules";
import { Mannequin } from "@/features/fit/mannequin";
import { useLife } from "@/features/shell/life-store";
import { bestChoice, Worn } from "@/features/shell/parts";
import { exampleGuest, type Member, slotOf, useShop } from "@/features/shell/shop-store";
import { Button, Choices } from "@/features/shell/ui";
import { type Taste, tastes } from "@/features/today/taste-page";
import { NoRealInfo } from "@/features/shell/no-real-info";
import { AccountFields, checkAccount } from "./account-fields";

const steps = ["회원", "추구미", "체형", "내 마네킹"];
const tasteOutfits: Record<Taste, string[]> = { neat: ["vneck", "tapered", "long-coat"], easy: ["knit", "wide-denim", "shirt-jacket"], bold: ["oxford", "wide-slacks", "crop-jacket"] };
const limits = { heightCm: [130, 210], weightKg: [30, 180], age: [14, 100] } as const;
const fields = [
  { key: "heightCm", label: "키", unit: "cm" },
  { key: "weightKg", label: "몸무게", unit: "kg" },
  { key: "age", label: "나이", unit: "세" },
] as const;
const adjustable = [
  { key: "chestGirthCm", label: "가슴둘레" },
  { key: "waistGirthCm", label: "허리둘레" },
  { key: "hipGirthCm", label: "엉덩이둘레" },
] as const;
const preferenceNotes: Record<FitPreference, string> = {
  snug: "몸에 맞게 떨어져요",
  relaxed: "움직이기 편하게 여유가 있어요",
  oversized: "어깨가 내려오고 품이 커요",
};

export function JoinPage() {
  const router = useRouter();
  const { account, member: joined, signUp, returnTo, set } = useShop();
  const put = useLife((state) => state.put);
  // 체형을 건너뛰었던 손님이 다시 오면 체형부터 묻는다.
  const [isLate] = useState(!!account && !joined);
  const [step, setStep] = useState(isLate ? 2 : 0);
  const [role, setRole] = useState<"buyer" | "seller" | null>(null);
  const [name, setName] = useState(isLate ? account! : "");
  const [login, setLogin] = useState({ email: "", password: "" });
  const [triedAccount, setTriedAccount] = useState(false);
  const signup = useSignup();
  const saveBody = useSaveBody();
  const isBusy = signup.isPending || saveBody.isPending;
  // 가입은 됐는데 체형을 저장하지 못했으면, 다시 누를 때 체형만 보낸다. 이미 로그인한 손님이 다른 이메일로 가입하면 새로 가입한다.
  const [signedEmail, setSignedEmail] = useState("");
  const hasAccount = isLate || (signedEmail !== "" && signedEmail === login.email.trim());
  const accountErrors = SERVER ? checkAccount(login) : {};
  const [taste, setTaste] = useState<Taste | null>(null);
  const [sex, setSex] = useState<Sex | null>(null);
  const [numbers, setNumbers] = useState({ heightCm: "", weightKg: "", age: "" });
  const [body, setBody] = useState<Body | null>(null);
  const [measuredParts, setMeasuredParts] = useState<BodyPart[]>([]);
  const [preference, setPreference] = useState<FitPreference>("snug");
  const [tried, setTried] = useState(false);

  const isValid = (key: keyof typeof limits) => {
    const value = Number(numbers[key]);
    return numbers[key] !== "" && value >= limits[key][0] && value <= limits[key][1];
  };
  const info = { sex: sex ?? "female", heightCm: Number(numbers.heightCm), weightKg: Number(numbers.weightKg), age: Number(numbers.age) };
  const complete = sex !== null && fields.every(({ key }) => isValid(key));

  const adjust = (part: BodyPart, by: 1 | -1) => {
    if (!body) return;
    setBody({ ...body, [part]: stepCm(body[part], by) });
    setMeasuredParts([...new Set([...measuredParts, part])]);
  };

  /** 체형을 건너뛰면 이름만으로 가입한다. */
  const enter = (member: Member | null) => {
    if (isBusy) return;
    const saveAndFinish = () => { if (member) saveBody.mutate(member, { onSuccess: () => finish(member) }); else finish(null); };
    if (!SERVER || hasAccount) { saveAndFinish(); return; }
    signup.mutate({ email: login.email.trim(), password: login.password, name: name.trim(), taste }, {
      onSuccess: () => { setSignedEmail(login.email.trim()); saveAndFinish(); },
      // 이미 가입한 이메일이면 고칠 수 있게 첫 단계로 돌아간다.
      onError: (error) => { if (error instanceof ApiError && error.status < 500 && error.status >= 400) { setStep(0); window.scrollTo(0, 0); } },
    });
  };
  const finish = (member: Member | null) => {
    if (!member && !SERVER && !isLate) signUp(name.trim());
    if (taste) put({ taste });
    set({ returnTo: null });
    router.push(returnTo ?? "/");
  };

  const failure = signup.error ? `가입하지 못했어요. ${signup.error.message}` : saveBody.error && `체형을 저장하지 못했어요. ${saveBody.error.message}`;
  const problem = failure && <p role="alert" className="mt-5 max-w-md rounded-xl border-2 border-alert px-4 py-3 font-bold">{failure}</p>;

  return (
    <div className="wrap max-w-5xl pt-10">
      <ol className="flex gap-2 text-[15px] font-bold sm:text-base">
        {steps.map((title, index) => (
          <li key={title} aria-current={index === step ? "step" : undefined} className={`flex-1 border-t-4 pt-2 ${index <= step ? "border-ink" : "border-stone-300 text-stone-500"}`}>{title}</li>
        ))}
      </ol>

      {step === 0 && (
        <section className="mt-10">
          <h1 className="title">어떤 회원으로 시작할까요?</h1>
          <div className="mt-8 grid gap-4 sm:grid-cols-2">
            {([["buyer", "구매자", "내 몸에 입혀 보고 옷을 사요", ShoppingBag], ["seller", "판매자", "내 브랜드의 옷을 올리고 팔아요", Store]] as const).map(([value, title, text, Icon]) => (
              <button key={value} type="button" aria-pressed={role === value} onClick={() => setRole(value)}
                className="flex min-h-44 flex-col items-start justify-between rounded-2xl border-2 border-stone-300 p-6 text-left hover:border-ink aria-pressed:border-ink aria-pressed:bg-sun">
                <Icon size={38} strokeWidth={1.9} />
                <span><b className="block text-2xl">{title}</b><span className="text-[17px]">{text}</span></span>
              </button>
            ))}
          </div>
          <form noValidate onSubmit={(event) => { event.preventDefault(); if (role === "seller") router.push("/seller"); else if (Object.keys(accountErrors).length > 0) { setTriedAccount(true); document.getElementById(`account-${Object.keys(accountErrors)[0]}`)?.focus(); } else if (name.trim()) { signup.reset(); setStep(1); window.scrollTo(0, 0); } }}>
            {role === "buyer" && <div className="enter mt-8 max-w-md empty:hidden"><NoRealInfo>실제 이름과 이메일은</NoRealInfo></div>}
            {role === "buyer" && <label htmlFor="join-name" className="enter mt-8 block max-w-md font-bold">이름<input id="join-name" value={name} maxLength={12} autoComplete="name" onChange={(event) => setName(event.target.value)} className="field mt-2" /></label>}
            {role === "buyer" && SERVER && <div className="enter mt-5 grid max-w-md gap-5"><AccountFields isNew value={login} errors={triedAccount ? accountErrors : {}} onChange={(next) => { setLogin(next); signup.reset(); }} /></div>}
            {problem}
            <div className="mt-8 flex justify-end"><Button type="submit" disabled={!role || (role === "buyer" && !name.trim())}>다음</Button></div>
          </form>
        </section>
      )}

      {step === 1 && (
        <section className="mt-10">
          <h1 className="title">어떤 스타일을 좋아하세요?</h1>
          <div className="mt-7 grid grid-cols-3 gap-2 sm:gap-5">
            {(Object.keys(tastes) as Taste[]).map((value) => (
              <button key={value} type="button" aria-pressed={taste === value} onClick={() => setTaste(value)} className="rounded-2xl border-2 border-stone-200 bg-[#f1efec] p-2 hover:border-ink aria-pressed:border-ink aria-pressed:bg-sun sm:p-4">
                <Worn body={exampleGuest.body} outfit={Object.fromEntries(tasteOutfits[value].map((id) => [slotOf(findProduct(id)!.kind), bestChoice(exampleGuest, id)]))} label="" className="h-[clamp(190px,34vw,380px)] w-full" />
                <b className="mt-2 block sm:text-xl">{tastes[value].name}</b>
              </button>
            ))}
          </div>
          <div className="mt-8 flex gap-3">
            <Button tone="line" onClick={() => setStep(0)}>이전</Button>
            <Button tone="line" className="ml-auto" onClick={() => { setTaste(null); setStep(2); window.scrollTo(0, 0); }}>건너뛰기</Button>
            <Button disabled={!taste} onClick={() => { setStep(2); window.scrollTo(0, 0); }}>다음</Button>
          </div>
        </section>
      )}

      {step === 2 && (
        <form className="mt-10 max-w-2xl" onSubmit={(event) => {
          event.preventDefault();
          setTried(true);
          if (!complete) return;
          // 앞 단계로 돌아왔다가 다시 와도 직접 고친 치수는 그대로 둔다.
          setBody({ ...estimateBody(info), ...(body && Object.fromEntries(measuredParts.map((part) => [part, body[part]]))) });
          setStep(3);
          window.scrollTo(0, 0);
        }}>
          <h1 className="title">내 마네킹을 만들어 볼까요?</h1>
          <p className="mt-3 text-[17px] text-stone-700">줄자가 없어도 괜찮아요. 가슴, 허리, 엉덩이 둘레는 저희가 짐작해서 채워 드려요.</p>
          <div className="mt-6 max-w-md empty:hidden"><NoRealInfo>실제 키와 몸무게는</NoRealInfo></div>
          <div className="mt-8 grid gap-6">
            <div>
              <Choices legend="성별" options={[{ value: "female", label: "여성" }, { value: "male", label: "남성" }]} value={sex} onChange={setSex} />
              {tried && !sex && <span className="error">성별을 골라 주세요.</span>}
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              {fields.map(({ key, label, unit }) => (
                <label key={key} htmlFor={`join-${key}`} className="font-bold">{label}
                  <span className="relative mt-2 block">
                    <input id={`join-${key}`} inputMode="numeric" value={numbers[key]} onChange={(event) => setNumbers({ ...numbers, [key]: event.target.value.replace(key === "age" ? /\D/g : /[^\d.]/g, "").slice(0, 5) })} className="field pr-12" />
                    <span className="absolute right-4 top-1/2 -translate-y-1/2 font-normal text-stone-600">{unit}</span>
                  </span>
                  {tried && !isValid(key) && <span className="error">{limits[key][0]}에서 {limits[key][1]} 사이로 적어 주세요.</span>}
                </label>
              ))}
            </div>
          </div>
          {problem}
          <div className="mt-9 flex gap-3">
            {!hasAccount && <Button tone="line" onClick={() => setStep(1)}>이전</Button>}
            <Button tone="line" className="ml-auto" disabled={isBusy} onClick={() => enter(null)}>건너뛰기</Button>
            <Button type="submit">다음</Button>
          </div>
        </form>
      )}

      {step === 3 && body && (
        <section className="mt-10 grid gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
          <div className="rounded-2xl bg-sunlight p-5">
            <Mannequin body={body} label="내 몸 치수로 그린 마네킹" className="h-[clamp(340px,62vh,600px)] w-full"
              items={(["knit", "slacks"] as const).map((id) => {
                const product = findProduct(id)!;
                const fit = bestFit(body, product, preference);
                return { garment: fit.garment, colorHex: product.colors[0].hex, detail: product.detail, hemCutCm: fit.hemCutCm };
              })} />
          </div>
          <div>
            <h1 className="title">{name.trim()} 님의 마네킹이에요</h1>
            <p className="mt-3 text-[17px] text-stone-700">다르면 직접 고쳐 주세요. 고치면 마네킹도 바로 바뀌어요.</p>
            <dl className="mt-6 divide-y divide-stone-200 border-y border-stone-200">
              {adjustable.map(({ key, label }) => (
                <div key={key} className="flex items-center justify-between py-2.5">
                  <dt className="font-medium">{label}</dt>
                  <dd className="flex items-center gap-1">
                    <button type="button" aria-label={`${label} 1cm 줄이기`} className="stepper" onClick={() => adjust(key, -1)}>−</button>
                    <b className="w-20 text-center text-xl tabular-nums">{body[key]}cm</b>
                    <button type="button" aria-label={`${label} 1cm 늘리기`} className="stepper" onClick={() => adjust(key, 1)}>+</button>
                  </dd>
                </div>
              ))}
            </dl>
            <div className="mt-7">
              <Choices legend="평소 어떤 핏을 좋아하세요?" options={(Object.keys(preferenceNames) as FitPreference[]).map((value) => ({ value, label: preferenceNames[value] }))} value={preference} onChange={setPreference} />
              <p className="mt-2 text-stone-700">{preferenceNotes[preference]}</p>
            </div>
            {problem}
            <div className="mt-9 flex gap-3">
              <Button tone="line" onClick={() => setStep(2)}>이전</Button>
              <Button className="flex-1" disabled={isBusy} onClick={() => enter({ name: name.trim(), info, body, preference, measuredParts })}>{returnTo?.startsWith("/products/") ? "보던 옷으로 돌아가기" : "쇼핑 시작하기"}</Button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
