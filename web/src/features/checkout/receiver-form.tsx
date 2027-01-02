"use client";
import type { Receiver } from "@/api/contract";
import { NoRealInfo } from "@/features/shell/no-real-info";
import { useMyName } from "@/features/shell/shop-store";
import { Button } from "@/features/shell/ui";

export const emptyReceiver: Receiver = { name: "", phone: "", address: "", addressDetail: "", memo: "" };
/** "기본 배송지 쓰기"가 채우는 예시 주소. 회원의 배송지를 저장하는 기능이 생기면 바꾼다. 받는 사람에는 로그인한 손님의 이름을 넣는다. */
export const sampleReceiver: Omit<Receiver, "name"> = { phone: "010-0000-0000", address: "서울시 떼껄룩구 옷장길 12", addressDetail: "101호", memo: "문 앞에 놓아 주세요" };
const memos = ["문 앞에 놓아 주세요", "경비실에 맡겨 주세요", "오기 전에 전화해 주세요"];

export type ReceiverErrors = Partial<Record<keyof Receiver, string>>;
export function checkReceiver({ name, phone, address }: Receiver): ReceiverErrors {
  return {
    ...(name.trim() ? {} : { name: "받는 사람을 적어 주세요." }),
    ...(/^01\d{8,9}$/.test(phone.replace(/\D/g, "")) ? {} : { phone: phone ? "휴대폰 번호를 끝까지 적어 주세요." : "휴대폰 번호를 적어 주세요." }),
    ...(address.trim().length >= 5 ? {} : { address: "받을 주소를 적어 주세요." }),
  };
}
/** 숫자만 쳐도 010-1234-5678 모양이 되게 한다. */
export const phoneShape = (text: string) => {
  const digits = text.replace(/\D/g, "").slice(0, 11);
  const middle = digits.length > 10 ? 7 : 6;
  return [digits.slice(0, 3), digits.slice(3, middle), digits.slice(middle)].filter(Boolean).join("-");
};

/** hasSaved: 저장해 둔 배송지를 불러올 수 있는지. 선물을 받는 사람은 회원이 아닐 수 있다. */
export function ReceiverForm({ value, errors, hasSaved = true, onChange }: { value: Receiver; errors: ReceiverErrors; hasSaved?: boolean; onChange: (value: Receiver) => void }) {
  const myName = useMyName() ?? "";
  const field = (key: keyof Receiver, label: string, autoComplete: string, extra: { type?: string; maxLength: number }) => (
    <div>
      <label htmlFor={`receiver-${key}`} className="font-bold">{label}</label>
      <input id={`receiver-${key}`} name={key} autoComplete={autoComplete} type={extra.type} maxLength={extra.maxLength} value={value[key]} aria-invalid={!!errors[key]} aria-describedby={errors[key] ? `receiver-${key}-error` : undefined}
        onChange={(event) => onChange({ ...value, [key]: key === "phone" ? phoneShape(event.target.value) : event.target.value })} className="field mt-2 aria-invalid:!border-alert" />
      {errors[key] && <p id={`receiver-${key}-error`} className="mt-1.5 font-medium text-alert">{errors[key]}</p>}
    </div>
  );
  return (
    <section aria-labelledby="receiver-title">
      <div className="flex min-h-11 items-center justify-between"><h2 id="receiver-title" className="text-xl font-black">받을 곳</h2>{hasSaved && !value.name && !value.address && <Button tone="line" className="!min-h-11" onClick={() => onChange({ ...sampleReceiver, name: myName })}>기본 배송지 쓰기</Button>}</div>
      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        <div className="empty:hidden sm:col-span-2"><NoRealInfo>실제 이름, 전화번호, 주소는</NoRealInfo></div>
        {field("name", "받는 사람", "name", { maxLength: 20 })}
        {field("phone", "휴대폰 번호", "tel", { type: "tel", maxLength: 13 })}
        <div className="sm:col-span-2">{field("address", "주소", "street-address", { maxLength: 80 })}</div>
        <div className="sm:col-span-2">{field("addressDetail", "자세한 주소", "address-line2", { maxLength: 40 })}</div>
        <div className="sm:col-span-2"><label htmlFor="receiver-memo" className="font-bold">배송 부탁</label><select id="receiver-memo" value={value.memo} onChange={(event) => onChange({ ...value, memo: event.target.value })} className="field mt-2"><option value="">없음</option>{memos.map((memo) => <option key={memo}>{memo}</option>)}</select></div>
      </div>
    </section>
  );
}
