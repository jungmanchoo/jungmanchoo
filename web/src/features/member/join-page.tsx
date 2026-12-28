"use client";
import { ShoppingBag, Store } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { BodyPart } from "@/api/contract";
import { useSaveBody, useSaveTaste, useSignup } from "@/api/queries";
import { SERVER } from "@/api/server";
import { findProduct } from "@/features/catalog/products";
import { type Body, type FitPreference, stepCm } from "@/features/fit/body";
import { bestFit, preferenceNames } from "@/features/fit/fit-rules";
import { Mannequin } from "@/features/fit/mannequin";
import { useLife } from "@/features/shell/life-store";
import { BoxLoading } from "@/features/shell/loading";
import { useShop } from "@/features/shell/shop-store";
import { Button, Choices } from "@/features/shell/ui";
import { LookPicture } from "@/features/today/look-picture";
import { type LookRule, makeLooks, type Taste, tastes } from "@/features/today/looks";
import { useWardrobe } from "@/features/today/use-wardrobe";
import { NoRealInfo } from "@/features/shell/no-real-info";
import { AccountFields, checkAccount } from "./account-fields";
import { BodyFields, bodyFrom, emptyDraft, infoOf } from "./body-fields";

const steps = ["회원", "추구미", "체형", "내 마네킹"];
const tasteNames = Object.keys(tastes) as Taste[];
const tasteRules = tasteNames.map((taste): LookRule => ({ taste, slots: ["bottom", "top", "outer"] }));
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
  // 체형을 넣지 않은 회원이 다시 오면 체형부터 묻는다. 가입하다가 새로고침한 손님도 여기로 온다.
  const [isLate] = useState(!!account && !joined);
  const [step, setStep] = useState(isLate ? 2 : 0);
  // 상품을 보다가 온 손님은 옷을 사려는 것이므로 어떤 회원인지 묻지 않는다.
  const [fromProduct] = useState(!!returnTo?.startsWith("/products/"));
  const [role, setRole] = useState<"buyer" | "seller" | null>(fromProduct ? "buyer" : null);
  const [name, setName] = useState(isLate ? account! : "");
  const [login, setLogin] = useState({ email: "", password: "" });
  const [triedAccount, setTriedAccount] = useState(false);
  const signup = useSignup();
  const saveBody = useSaveBody();
  const saveTaste = useSaveTaste();
  const accountErrors = SERVER ? checkAccount(login) : {};
  // 가입하기 전에 추구미를 찾아 둔 손님은 그대로 이어 간다.
  const [taste, setTaste] = useState(useLife((state) => state.taste) as Taste | null);
  const wardrobe = useWardrobe();
  const tasteLooks = useMemo(() => makeLooks(wardrobe.pieces, tasteRules), [wardrobe.pieces]);
  const [draft, setDraft] = useState(emptyDraft);
  const [body, setBody] = useState<Body | null>(null);
  const [measuredParts, setMeasuredParts] = useState<BodyPart[]>([]);
  const [preference, setPreference] = useState<FitPreference>("snug");
  const [tried, setTried] = useState(false);

  const info = infoOf(draft);

  const adjust = (part: BodyPart, by: 1 | -1) => {
    if (!body) return;
    setBody({ ...body, [part]: stepCm(body[part], by) });
    setMeasuredParts([...new Set([...measuredParts, part])]);
  };

  const go = (next: number) => { setStep(next); window.scrollTo(0, 0); };
  /** 첫 단계에서 바로 가입한다. 이미 가입한 이메일은 여기서 알 수 있고, 뒤 단계를 그만둬도 회원으로 남는다. */
  const start = () => {
    if (signup.isPending) return;
    // 판매자는 추구미와 체형을 묻지 않고 입점 신청으로 보낸다.
    const next = () => { if (role === "seller") { set({ returnTo: null }); router.push("/seller"); } else go(1); };
    if (!SERVER) { signUp(name.trim()); next(); return; }
    signup.mutate({ email: login.email.trim(), password: login.password, name: name.trim(), taste: null }, { onSuccess: next });
  };
  const finish = () => {
    set({ returnTo: null });
    router.push(returnTo ?? "/");
  };

  const problemOf = (what: string, error: Error | null) => error && <p role="alert" className="mt-5 max-w-md rounded-xl border-2 border-alert px-4 py-3 font-bold">{what} {error.message}</p>;

  return (
    <div className="wrap max-w-5xl pt-10">
      <ol className="flex gap-2 text-[15px] font-bold sm:text-base">
        {steps.map((title, index) => (
          <li key={title} aria-current={index === step ? "step" : undefined} className={`flex-1 border-t-4 pt-2 ${index <= step ? "border-ink" : "border-stone-300 text-stone-500"}`}>{title}</li>
        ))}
      </ol>

      {step === 0 && (
        <section className="mt-10">
          <h1 className="title">{!fromProduct ? "어떤 회원으로 시작할까요?" : role === "seller" ? "판매자로 가입하기" : "가입하고 내 몸에 입혀 보세요"}</h1>
          {!fromProduct && <div className="mt-8 grid gap-4 sm:grid-cols-2">
            {([["buyer", "구매자", "내 몸에 입혀 보고 옷을 사요", ShoppingBag], ["seller", "판매자", "내 브랜드의 옷을 올리고 팔아요", Store]] as const).map(([value, title, text, Icon]) => (
              <button key={value} type="button" aria-pressed={role === value} onClick={() => setRole(value)}
                className="flex min-h-44 flex-col items-start justify-between rounded-2xl border-2 border-stone-300 p-6 text-left hover:border-ink aria-pressed:border-ink aria-pressed:bg-sun">
                <Icon size={38} strokeWidth={1.9} />
                <span><b className="block text-2xl">{title}</b><span className="text-[17px]">{text}</span></span>
              </button>
            ))}
          </div>}
          <form noValidate onSubmit={(event) => { event.preventDefault(); if (Object.keys(accountErrors).length > 0) { setTriedAccount(true); document.getElementById(`account-${Object.keys(accountErrors)[0]}`)?.focus(); } else if (name.trim()) start(); }}>
            {role && <div className="enter mt-8 max-w-md empty:hidden"><NoRealInfo>실제 이름과 이메일은</NoRealInfo></div>}
            {role && <label htmlFor="join-name" className="enter mt-8 block max-w-md font-bold">이름<input id="join-name" value={name} maxLength={12} autoComplete="name" onChange={(event) => setName(event.target.value)} className="field mt-2" /></label>}
            {role && SERVER && <div className="enter mt-5 grid max-w-md gap-5"><AccountFields isNew value={login} errors={triedAccount ? accountErrors : {}} onChange={(next) => { setLogin(next); signup.reset(); }} /></div>}
            {problemOf("가입하지 못했어요.", signup.error)}
            <div className="mt-8 flex justify-end"><Button type="submit" disabled={!role || !name.trim() || signup.isPending}>가입하기</Button></div>
          </form>
          {fromProduct && <p className="mt-6 text-stone-600">{role === "seller" ? "옷을 사고 싶으세요?" : "옷을 팔고 싶으세요?"} <button type="button" onClick={() => setRole(role === "seller" ? "buyer" : "seller")} className="min-h-11 underline underline-offset-4">{role === "seller" ? "구매자로 가입하기" : "판매자로 가입하기"}</button></p>}
        </section>
      )}

      {step === 1 && (
        <section className="mt-10">
          <h1 className="title">어떤 스타일을 좋아하세요?</h1>
          <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-5">
            {tasteNames.map((value, index) => (
              <button key={value} type="button" aria-pressed={taste === value} onClick={() => setTaste(value)} className="flex flex-col justify-between rounded-2xl border-2 border-stone-200 bg-[#f1efec] p-2 hover:border-ink aria-pressed:border-ink aria-pressed:bg-sun sm:p-4">
                {/* 옷을 못 받아도 이름으로 고를 수 있다. */}
                {tasteLooks[index] ? <LookPicture look={tasteLooks[index]} className="mx-auto max-w-72" /> : wardrobe.isPending && <BoxLoading />}
                <b className="mt-2 block w-full sm:text-xl">{tastes[value].name}</b>
              </button>
            ))}
          </div>
          {problemOf("추구미를 저장하지 못했어요.", saveTaste.error)}
          <div className="mt-8 flex justify-end gap-3">
            <Button tone="line" disabled={saveTaste.isPending} onClick={() => go(2)}>건너뛰기</Button>
            <Button disabled={!taste || saveTaste.isPending} onClick={() => taste && saveTaste.mutate(taste, { onSuccess: () => go(2) })}>다음</Button>
          </div>
        </section>
      )}

      {step === 2 && (
        <form className="mt-10 max-w-2xl" onSubmit={(event) => {
          event.preventDefault();
          setTried(true);
          if (!info) return;
          // 앞 단계로 돌아왔다가 다시 와도 직접 고친 치수는 그대로 둔다.
          setBody(bodyFrom(info, body, measuredParts));
          setStep(3);
          window.scrollTo(0, 0);
        }}>
          <h1 className="title">내 마네킹을 만들어 볼까요?</h1>
          <p className="mt-3 text-[17px] text-stone-700">줄자가 없어도 괜찮아요. 가슴, 허리, 엉덩이 둘레는 저희가 짐작해서 채워 드려요.</p>
          <div className="mt-6 max-w-md empty:hidden"><NoRealInfo>실제 키와 몸무게는</NoRealInfo></div>
          <div className="mt-8"><BodyFields value={draft} showErrors={tried} onChange={setDraft} /></div>
          <div className="mt-9 flex gap-3">
            {!isLate && <Button tone="line" onClick={() => setStep(1)}>이전</Button>}
            <Button tone="line" className="ml-auto" onClick={finish}>건너뛰기</Button>
            <Button type="submit">다음</Button>
          </div>
        </form>
      )}

      {step === 3 && body && info && (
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
            {problemOf("체형을 저장하지 못했어요.", saveBody.error)}
            <div className="mt-9 flex gap-3">
              <Button tone="line" onClick={() => setStep(2)}>이전</Button>
              <Button className="flex-1" disabled={saveBody.isPending} onClick={() => saveBody.mutate({ name: name.trim(), info, body, preference, measuredParts }, { onSuccess: finish })}>{returnTo?.startsWith("/products/") ? "보던 옷으로 돌아가기" : "쇼핑 시작하기"}</Button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
