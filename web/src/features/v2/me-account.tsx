"use client";
import { type FormEvent, useState } from "react";
import { phoneShape } from "@/features/checkout/receiver-form";
import { useMyName } from "@/features/shell/shop-store";
import { Field } from "./account-parts";
import { Basic, Panel, redLine, row, smallLine, textButton } from "./me-parts";
import { tellUnready } from "./notice";
import { quiet, sunButton } from "./order-parts";
import { nicknameProblem, sampleLogin } from "./sample-account";
import { type Address, graphics, sampleAddress, sampleProfile, useMeSample } from "./sample-me";
import { Face } from "./shell";

/* 배송지, 카드, 개인정보, 설정. 서버에 저장할 곳이 없어서 모양만 있다. */

/** 첫 번째가 기본이라, 기본으로 하면 맨 앞으로 옮긴다. */
const first = <Item extends { id: string }>(items: Item[], id: string) => [...items.filter((item) => item.id === id), ...items.filter((item) => item.id !== id)];
const without = <Item extends { id: string }>(items: Item[], id: string) => items.filter((item) => item.id !== id);
const phoneProblem = (phone: string) => (/^01\d{8,9}$/.test(phone.replace(/\D/g, "")) ? undefined : phone ? "휴대폰 번호를 끝까지 적어주세요" : "휴대폰 번호를 적어주세요");
/** 첫 번째 틀린 칸으로 보낸다. 틀린 칸이 없으면 false */
const goWrong = (errors: Record<string, string | undefined>, prefix: string) => { const wrong = Object.keys(errors).find((key) => errors[key]); if (wrong) document.getElementById(`${prefix}-${wrong}`)?.focus(); return !!wrong; };

function AddressForm({ address, onSave, onClose }: { address?: Address; onSave: (draft: Omit<Address, "id">) => void; onClose: () => void }) {
  const [draft, setDraft] = useState<Omit<Address, "id">>(address ?? sampleAddress);
  const [triedOnce, setTriedOnce] = useState(false);
  const problems = { name: draft.name.trim() ? undefined : "받는 사람을 적어주세요", phone: phoneProblem(draft.phone), address: draft.address.trim() ? undefined : "주소를 적어주세요" };
  const field = (key: keyof typeof problems) => ({ id: `address-${key}`, value: draft[key], error: triedOnce ? problems[key] : undefined, onChange: (event: { target: { value: string } }) => setDraft({ ...draft, [key]: key === "phone" ? phoneShape(event.target.value) : event.target.value }) });
  const save = (event: FormEvent) => { event.preventDefault(); setTriedOnce(true); if (!goWrong(problems, "address")) onSave(draft); };
  const title = address ? "배송지 고치기" : "새 배송지";
  return (
    <Panel label={title} className="mt-5 max-w-140">
      <form noValidate onSubmit={save}>
        <h2 className="mb-4 text-lg font-bold">{title}</h2>
        <div className="grid gap-4.5">
          <Field label="받는 사람" placeholder="이름" maxLength={20} {...field("name")} />
          <Field label="휴대폰 번호" type="tel" placeholder="010-0000-0000" maxLength={13} {...field("phone")} />
          <Field label="주소" placeholder="주소" maxLength={100} {...field("address")} />
        </div>
        <div className="mt-4.5 flex gap-2"><button type="submit" className={`${sunButton} press h-11 rounded-xl px-4 text-base`}>저장하기</button><button type="button" onClick={onClose} className={smallLine}>그만두기</button></div>
      </form>
    </Panel>
  );
}

export function Addresses() {
  const addresses = useMeSample((state) => state.addresses);
  const put = (next: Address[]) => useMeSample.setState({ addresses: next });
  /** 고치는 배송지의 번호. 새로 적는 중이면 new */
  const [editing, setEditing] = useState<string | null>(null);
  const close = () => setEditing(null);
  return (
    <>
      <ul>{addresses.map((address, index) => (
        <li key={address.id} className={`py-5 ${row}`}>
          <div className="flex flex-wrap items-center justify-between gap-x-5">
            <div className="min-w-0 wrap-anywhere max-lg:flex-1 max-lg:basis-60"><p className="font-bold">{address.name}{index === 0 && <Basic />}</p><p>{address.address}</p><p className={`tabular-nums ${quiet}`}>{address.phone}</p></div>
            <div className="flex gap-4.5">
              {index > 0 && <button type="button" onClick={() => put(first(addresses, address.id))} className={textButton}>기본으로 하기</button>}
              <button type="button" onClick={() => setEditing(address.id)} className={textButton}>고치기</button>
              {index > 0 && <button type="button" onClick={() => { put(without(addresses, address.id)); if (editing === address.id) close(); }} className={textButton}>지우기</button>}
            </div>
          </div>
          {editing === address.id && <AddressForm address={address} onClose={close} onSave={(draft) => { put(addresses.map((one) => (one.id === address.id ? { ...one, ...draft } : one))); close(); }} />}
        </li>
      ))}</ul>
      {editing === "new" ? <AddressForm onClose={close} onSave={(draft) => { put([...addresses, { ...draft, id: crypto.randomUUID() }]); close(); }} />
        : <button type="button" onClick={() => setEditing("new")} className={`${smallLine} mt-5`}>배송지 추가하기</button>}
    </>
  );
}

export function Cards() {
  const cards = useMeSample((state) => state.cards);
  return (
    <>
      <ul>{cards.map(({ id, name, last, color }, index) => (
        <li key={id} className={`flex flex-wrap items-center gap-x-4 py-4 ${row}`}>
          <span aria-hidden className="relative h-10 w-15.5 shrink-0 rounded-md" style={{ background: color }}><span className="absolute left-2 top-2 h-2 w-3 rounded-sm bg-white/70" /><span className="absolute bottom-2 left-2 h-0.5 w-7.5 bg-white/50" /></span>
          <div className="min-w-0 flex-1"><p className="font-bold">{name}{index === 0 && <Basic />}</p><p className={`text-[15px] ${quiet}`}>끝자리 {last}</p></div>
          {index > 0 && <div className="flex gap-4.5 max-lg:w-full"><button type="button" onClick={() => useMeSample.setState({ cards: first(cards, id) })} className={textButton}>기본으로 하기</button><button type="button" onClick={() => useMeSample.setState({ cards: without(cards, id) })} className={textButton}>지우기</button></div>}
        </li>
      ))}</ul>
      {/* 카드 번호는 화면에서 받지 않는다. 결제사가 정해지면 그 창을 연다. */}
      <button type="button" onClick={() => tellUnready("카드 추가는")} className={`${smallLine} mt-5`}>카드 추가하기</button>
    </>
  );
}

export function Profile() {
  const myName = useMyName();
  const [draft, setDraft] = useState({ ...sampleProfile, name: myName ?? "", oldPassword: "", newPassword: "" });
  const [isChanging, setIsChanging] = useState(false);
  const [triedOnce, setTriedOnce] = useState(false);
  const [isSaved, setIsSaved] = useState(false);
  const problems: Record<string, string | undefined> = {
    nickname: nicknameProblem(draft.nickname.trim()), name: draft.name.trim() ? undefined : "이름을 적어주세요", phone: phoneProblem(draft.phone),
    ...(isChanging && { oldPassword: draft.oldPassword ? undefined : "지금 비밀번호를 적어주세요", newPassword: draft.newPassword.length >= 8 ? undefined : "8자 이상 적어주세요" }),
  };
  const field = (key: keyof typeof draft, label: string) => ({ id: `profile-${key}`, label, value: draft[key], error: triedOnce ? problems[key] : undefined, onChange: (event: { target: { value: string } }) => { setIsSaved(false); setDraft({ ...draft, [key]: key === "phone" ? phoneShape(event.target.value) : event.target.value }); } });
  /** 임시: 저장하지 않고 저장했을 때의 모양만 보여 준다. 닉네임을 비우면 정해 주는 이름으로 채운다. 이름은 서버에 PATCH /me가 있고, 닉네임, 전화번호, 비밀번호 바꾸기는 아직 없다. */
  const save = (event: FormEvent) => { event.preventDefault(); setTriedOnce(true); if (!goWrong(problems, "profile")) { setIsSaved(true); setIsChanging(false); setTriedOnce(false); setDraft({ ...draft, nickname: draft.nickname.trim() || sampleProfile.nickname, oldPassword: "", newPassword: "" }); } };
  return (
    <form noValidate onSubmit={save} className="mt-6 max-w-130">
      <div className="flex items-start gap-4.5">
        <Face name={myName} size="size-18 text-2xl" />
        <div className="relative">
          <button type="button" popoverTarget="face-menu" className={`${smallLine} [anchor-name:--face]`}>사진 바꾸기</button>
          <div id="face-menu" popover="auto" className="inset-auto m-0 mt-1.5 w-46 rounded-xl border border-ink/12 bg-white p-1.5 text-ink shadow-[0_12px_30px_#00000026] [left:anchor(left)] [position-anchor:--face] [top:anchor(bottom)]">
            {[["사진 고르기", () => tellUnready("사진 올리기는")], ["기본 이미지로 바꾸기", () => useMeSample.setState({ isBasicFace: true })]].map(([name, act]) => <button key={name as string} type="button" popoverTarget="face-menu" popoverTargetAction="hide" onClick={act as () => void} className="h-11 w-full rounded-lg px-3 text-left hover:bg-ink/6">{name as string}</button>)}
          </div>
          <p className={`mt-1 text-[15px] ${quiet}`}>JPG, PNG / 5MB 이하</p>
        </div>
      </div>
      <div className="mt-5.5 grid gap-5.5">
        <Field {...field("nickname", "닉네임 (선택)")} placeholder={`비우면 ${sampleProfile.nickname}`} maxLength={20} hint="룩로그와 후기에 이름 대신 보여요" />
        <Field {...field("name", "이름")} placeholder="이름" maxLength={20} />
        {/* 임시: 서버가 이메일을 주지 않아서 예시를 적는다. */}
        <Field id="profile-email" label="이메일" value={sampleLogin.email} disabled hint="로그인할 때 쓰는 이메일이라 바꿀 수 없어요" />
        <Field {...field("phone", "전화번호")} type="tel" placeholder="010-0000-0000" maxLength={13} />
      </div>
      <div className="mt-5.5 flex items-center justify-between border-t border-ink/12 pt-5"><b className="text-[15px]">비밀번호</b><button type="button" aria-expanded={isChanging} onClick={() => setIsChanging(!isChanging)} className={smallLine}>{isChanging ? "그만두기" : "바꾸기"}</button></div>
      {isChanging && <div className="mt-4 grid gap-5.5"><Field {...field("oldPassword", "지금 비밀번호")} type="password" autoComplete="off" placeholder="지금 비밀번호" maxLength={100} /><Field {...field("newPassword", "새 비밀번호")} type="password" autoComplete="off" placeholder="8자 이상" maxLength={100} /></div>}
      <button type="submit" className={`${sunButton} press mt-5.5 h-14 w-full`}>저장하기</button>
      <p role="status" className={`mt-4 text-center ${quiet}`}>{isSaved && "바꾼 내용을 저장했어요"}</p>
    </form>
  );
}

export function Graphics() {
  const graphic = useMeSample((state) => state.graphic);
  return (
    <div className={`flex items-center justify-between py-2.5 ${row}`}>
      <span id="graphics" className="font-medium">3D 그래픽</span>
      <div role="group" aria-labelledby="graphics" className="grid w-42.5 grid-cols-3 rounded-xl bg-[#f2f2f2] p-1">{graphics.map((name) => <button key={name} type="button" aria-pressed={name === graphic} onClick={() => useMeSample.setState({ graphic: name })} className="h-10.5 rounded-lg font-medium aria-pressed:bg-ink aria-pressed:font-bold aria-pressed:text-white">{name}</button>)}</div>
    </div>
  );
}

function Switch({ name, label }: { name: keyof ReturnType<typeof useMeSample.getState>["isOn"]; label: string }) {
  const isOn = useMeSample((state) => state.isOn);
  return (
    <div className={`flex min-h-17.5 items-center justify-between ${row}`}>
      <span id={`set-${name}`} className="font-medium">{label}</span>
      {/* 오른쪽의 상, 중, 하와 왼쪽 끝을 맞춘다. */}
      <span className="w-42.5"><button type="button" role="switch" aria-checked={isOn[name]} aria-labelledby={`set-${name}`} onClick={() => useMeSample.setState({ isOn: { ...isOn, [name]: !isOn[name] } })} className="group relative block h-8 w-13.5 rounded-full bg-[#a8a19a] transition-colors after:absolute after:-inset-2 after:content-[''] aria-checked:bg-ink"><span className="absolute left-0.75 top-0.75 size-6.5 rounded-full bg-white transition-transform group-aria-checked:translate-x-5.5 group-aria-checked:bg-sun" /></button></span>
    </div>
  );
}

export function Settings() {
  const [isLeaving, setIsLeaving] = useState(false);
  return (
    <div className="max-w-130">
      <Switch name="alerts" label="알림" />
      <Graphics />
      <h2 className="mt-7 text-lg font-bold">개인정보 이용 동의</h2>
      <Switch name="adMail" label="광고성 정보 이메일 수신" />
      <Switch name="marketing" label="마케팅 목적 이용" />
      <Switch name="body" label="체형 정보 이용" />
      {isLeaving
        ? <Panel label="회원 탈퇴" className="mt-4"><p className="font-bold">정말 탈퇴할까요?</p><p className={quiet}>내 옷장, 룩북, 내 스타일이 모두 지워지고 되돌릴 수 없어요</p><div className="mt-4 flex gap-2"><button type="button" onClick={() => tellUnready("회원 탈퇴는")} className={redLine}>탈퇴하기</button><button type="button" onClick={() => setIsLeaving(false)} className={smallLine}>그만두기</button></div></Panel>
        : <button type="button" onClick={() => setIsLeaving(true)} className={`${textButton} mt-3`}>회원 탈퇴</button>}
    </div>
  );
}
