"use client";
import type { FormEvent, ReactNode } from "react";
import { Icon } from "./icon";
import { tellUnready } from "./notice";

type AskBoxProps = { label: string; hint: ReactNode; onAsk: (text: string) => void; /** 사진 더하기와 말로 하기(휴대폰)를 함께 보인다. */ canAttach?: boolean; className: string };

export function AskBox({ label, hint, onAsk, canAttach, className }: AskBoxProps) {
  const send = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = String(new FormData(event.currentTarget).get("text")).trim();
    if (!text) return;
    event.currentTarget.reset();
    onAsk(text);
  };
  const round = "grid size-11 shrink-0 place-items-center rounded-full";
  return (
    <form onSubmit={send} className={`flex items-center bg-white px-[7px] text-ink ${className}`}>
      {canAttach && <button type="button" aria-label="사진 더하기" onClick={() => tellUnready("사진으로 묻기는")} className={`${round} hover:bg-ink/6`}><Icon name="plus" /></button>}
      {/* 안내 문구가 화면 너비에 따라 달라서 placeholder 대신 글자를 겹친다. */}
      <label className="relative flex h-full min-w-0 flex-1 items-center lg:text-[17px]">
        <input name="text" autoComplete="off" aria-label={label} placeholder=" " className={`peer size-full outline-none lg:px-2 ${canAttach ? "px-1" : "px-3"}`} />
        <span aria-hidden className={`pointer-events-none absolute right-0 hidden truncate text-[#5c5650] peer-placeholder-shown:block lg:left-2 ${canAttach ? "left-1" : "left-3"}`}>{hint}</span>
      </label>
      {canAttach && <button type="button" aria-label="말로 하기" onClick={() => tellUnready("말로 묻기는")} className={`${round} hover:bg-ink/6 lg:hidden`}><Icon name="mic" /></button>}
      <button type="submit" aria-label="보내기" className={`${round} bg-ink text-white lg:size-[46px]`}><Icon name="send" /></button>
    </form>
  );
}
