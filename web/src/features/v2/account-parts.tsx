import { Check, ChevronRight, CircleAlert } from "lucide-react";
import Link from "next/link";
import type { InputHTMLAttributes, ReactNode } from "react";
import { lineButton, PageTitle, quiet } from "./order-parts";
import { TopBar } from "./shell";
import { type TermsKey, termsOf } from "./terms";

/* 로그인, 가입과 가입한 뒤의 화면이 함께 쓰는 모양 */

export const AlertText = ({ id, children }: { id?: string; children: string }) => <p id={id} role="alert" className="mt-2 flex items-center gap-1.5 text-[15px] font-medium leading-5 text-[#c4183c]"><CircleAlert size={18} className="shrink-0" />{children}</p>;

/** 이름이 위에 있는 칸. 까닭(error), 괜찮다는 말(good), 도움말(hint) 가운데 하나만 아래에 보인다. */
export function Field({ id, label, error, good, hint, unit, side, ...input }: { id: string; label: string; error?: string; good?: string; hint?: string; unit?: string; side?: ReactNode } & InputHTMLAttributes<HTMLInputElement>) {
  const note = error ?? good ?? hint;
  return (
    <div>
      <label htmlFor={id} className="block text-[15px] font-bold leading-5">{label}</label>
      <div className="relative mt-2 flex gap-2">
        <input id={id} autoCapitalize="none" aria-invalid={!!error} aria-describedby={note ? `${id}-note` : undefined} {...input}
          className={`h-13 w-full min-w-0 flex-1 rounded-[14px] border border-[#8b847c] bg-white pl-4 placeholder:text-[#5c5650] focus:border-ink focus:outline-1 focus:outline-ink aria-invalid:border-[#c4183c] aria-invalid:bg-[#fff5f6] disabled:border-transparent disabled:bg-[#ebe9e5] disabled:text-[#5c5650] ${unit ? "pr-12" : "pr-4"}`} />
        {unit && <span className={`pointer-events-none absolute right-4 top-3.5 font-medium ${quiet}`}>{unit}</span>}
        {side}
      </div>
      {error ? <AlertText id={`${id}-note`}>{error}</AlertText>
        : good ? <p id={`${id}-note`} role="status" className="mt-2 flex items-center gap-1.5 text-[15px] font-medium leading-5"><Check size={18} />{good}</p>
        : hint && <p id={`${id}-note`} className={`mt-2 text-[15px] leading-5 ${quiet}`}>{hint}</p>}
    </div>
  );
}

/** 둘 중 하나를 고르는 단추. 회원 종류와 성별에 쓴다. */
export function Pair<Value extends string>({ id, label, options, value, error, onPick }: { id: string; label: string; options: Record<Value, string>; value: Value | null; error?: string; onPick: (value: Value) => void }) {
  return (
    <div role="group" aria-labelledby={id}>
      <p id={id} className="text-[15px] font-bold leading-5">{label}</p>
      <div className="mt-2 grid grid-cols-2 gap-2">{(Object.keys(options) as Value[]).map((key, index) => <button key={key} id={index === 0 ? `${id}-first` : undefined} type="button" aria-pressed={value === key} onClick={() => onPick(key)} className="h-13 rounded-[14px] border border-[#8b847c] font-bold hover:border-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white">{options[key]}</button>)}</div>
      {error && <AlertText>{error}</AlertText>}
    </div>
  );
}

/** 동그란 체크 칸 */
export const RoundCheck = ({ children, className = "", ...input }: { children: ReactNode; className?: string } & InputHTMLAttributes<HTMLInputElement>) => (
  <label className={`flex min-h-11 cursor-pointer items-center gap-2.5 ${className}`}>
    <span className="relative grid size-6.5 shrink-0 place-items-center">
      <input type="checkbox" {...input} className="peer absolute inset-0 cursor-pointer appearance-none rounded-full border border-[#8b847c] bg-white checked:border-ink checked:bg-ink" />
      <Check size={17} strokeWidth={2.6} className="pointer-events-none relative text-sun opacity-0 peer-checked:opacity-100" />
    </span>
    <span>{children}</span>
  </label>
);

/** 약관 하나에 동의하는 줄. 화살표를 누르면 전문을 연다. */
export function AgreeRow({ term, checked, invalid = false, onCheck, onOpen }: { term: TermsKey; checked: boolean; invalid?: boolean; onCheck: (checked: boolean) => void; onOpen: (term: TermsKey) => void }) {
  const { label, required } = termsOf(term);
  return (
    <div className="flex items-center justify-between">
      <RoundCheck id={`terms-${term}`} checked={checked} aria-invalid={invalid} onChange={(event) => onCheck(event.target.checked)} className="min-h-11.5 min-w-0 flex-1 text-[15px] leading-5">({required ? "필수" : "선택"}) {label}</RoundCheck>
      <button type="button" aria-haspopup="dialog" aria-label={`${label} 전문 보기`} onClick={() => onOpen(term)} className="-mr-2.5 grid size-11 shrink-0 place-items-center"><ChevronRight size={20} /></button>
    </div>
  );
}

/** 화면의 틀. 휴대폰은 위쪽 줄에, 웹은 내용 위에 제목이 있다. backTo가 없으면 휴대폰의 왼쪽 단추는 메뉴다. */
export const AccountFrame = ({ title, sub, note, backTo, width = "max-w-110", onSkip, children }: { title: string; sub?: string; /** 임시: 모양만 있다는 안내. 서버에 이으면 지운다. */ note: string; backTo?: string; width?: string; onSkip?: () => void; children: ReactNode }) => (
  <>
    <TopBar title={title} backTo={backTo} toLast hasCart={false} />
    <div className={`flex flex-col px-5 pb-12 lg:min-h-dvh lg:px-14 lg:pb-8 lg:pt-12 ${sub ? "pt-5" : "pt-10.5"}`}>
      <div className={`mx-auto w-full lg:my-auto ${width}`}>
        <div className="text-center"><PageTitle>{title}</PageTitle>{sub && <p className={`lg:mt-1.5 ${quiet}`}>{sub}</p>}</div>
        <p className={`mx-auto mb-5.5 max-w-110 rounded-[14px] bg-ink/6 px-4 py-3 text-[15px] lg:mt-5 ${sub ? "mt-4" : ""}`}>{note}</p>
        {children}
      </div>
      {onSkip && <button type="button" onClick={onSkip} className={`${lineButton} h-12 self-center px-5 max-lg:mt-3 max-lg:border-0 lg:mt-6 lg:self-end`}>건너뛰기</button>}
    </div>
  </>
);

export const noSave = "모양만 있는 화면이에요. 적은 내용은 서버에 저장되지 않으니 실제 정보는 적지 마세요.";

/** 로그인과 가입을 오가는 줄. 뒤로를 눌렀을 때 둘 사이를 맴돌지 않게 기록을 바꿔 쓴다. */
export const OtherWay = ({ question, href, children }: { question: string; href: string; children: string }) => <p className={`mt-5 flex items-center justify-center gap-2.5 ${quiet}`}>{question}<Link replace href={href} className="press inline-flex min-h-11 items-center font-bold text-ink underline underline-offset-4">{children}</Link></p>;
