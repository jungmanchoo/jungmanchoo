"use client";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { type ReactNode, useEffect, useId, useRef, useState } from "react";
import { useShop } from "@/features/shell/shop-store";
import { pressLike, saveNickname, useLooklog } from "./looklog-store";
import { sunButton } from "./order-parts";
import { autoNickname, nicknameProblem, type Post } from "./sample-looklog";

/* 룩로그의 목록, 룩 상세, 룩 올리기가 함께 쓰는 모양 */
export const quiet = "text-[#57514b]";
export const pageStyle = "flex flex-col gap-5 px-4 pt-4 text-[17px] leading-normal lg:gap-7 lg:px-14 lg:pb-20 lg:pt-10";
export const columnsStyle = "grid items-start gap-5.5 lg:grid-cols-2 lg:gap-8 xl:grid-cols-[minmax(0,460px)_minmax(0,1fr)] xl:gap-14";
export const pageTitle = "text-[34px] font-bold leading-[1.3] tracking-[-0.05em]";
export const partTitle = "text-xl font-bold leading-[1.35] tracking-[-0.04em] lg:text-[22px]";
export const yellowButton = `${sunButton} press inline-flex h-11.5 shrink-0 items-center justify-center whitespace-nowrap px-4 lg:h-12 lg:px-5`;
export const lineButton = "press inline-flex h-11.5 shrink-0 items-center justify-center whitespace-nowrap rounded-xl border-[1.5px] border-[#a39c94] bg-white px-4 font-semibold hover:border-ink hover:bg-[#f2f2f2] lg:h-12 lg:px-5";
export const textButton = `h-11 whitespace-nowrap font-medium underline underline-offset-4 hover:text-ink ${quiet}`;
export const SampleNote = ({ children }: { children: ReactNode }) => <p className={`text-[15px] ${quiet}`}>{children}</p>;

/** 웹에서 제목 위에 두는 돌아가기 */
export const BackLink = ({ href, onNavigate, children }: { href: string; onNavigate?: (event: { preventDefault: () => void }) => void; children: ReactNode }) => (
  <Link href={href} onNavigate={onNavigate} className="press -mb-3 inline-flex h-11 items-center gap-2.5 self-start font-semibold underline-offset-4 hover:underline max-lg:hidden"><ArrowLeft size={22} />{children}</Link>
);

/** 바로 앞 화면이 그 화면이면 뒤로 가서 고른 조건과 보던 자리까지 되살린다. 아니면 링크의 주소로 간다. */
export const backIfFrom = (path: string) => (event: { preventDefault: () => void }) => {
  const { navigation } = window;
  const before = navigation?.entries()[(navigation.currentEntry?.index ?? 0) - 1]?.url;
  if (before && new URL(before).pathname === path) { event.preventDefault(); window.history.back(); }
};

/** 좋아요에 쓰는 고양이 발바닥 젤리. 누르기 전에는 진한 분홍 테두리만 있고, 누르면(isOn) 안이 분홍색으로 찬다. */
const Paw = ({ isOn }: { isOn: boolean }) => (
  <svg aria-hidden viewBox="0 0 24 24" strokeWidth={1.5} strokeLinejoin="round" className={`size-6 shrink-0 stroke-[#d93a72] ${isOn ? "pop fill-[#ffa3c0]" : "fill-none group-hover/like:fill-[#ffe6ee]"}`}>
    <ellipse cx="3.7" cy="11.3" rx="2.1" ry="2.7" transform="rotate(-22 3.7 11.3)" /><ellipse cx="8.8" cy="5.3" rx="2.3" ry="3" transform="rotate(-6 8.8 5.3)" /><ellipse cx="15.2" cy="5.3" rx="2.3" ry="3" transform="rotate(6 15.2 5.3)" /><ellipse cx="20.3" cy="11.3" rx="2.1" ry="2.7" transform="rotate(22 20.3 11.3)" />
    <path d="M12 11.3c-2.5 0-3.6 1.7-4.8 3.1-1.1 1.2-2.1 2.2-1.9 3.9.2 1.8 1.7 2.8 3.3 2.7 1.3-.1 2.1-.8 3.4-.8s2.1.7 3.4.8c1.6.1 3.1-.9 3.3-2.7.2-1.7-.8-2.7-1.9-3.9-1.2-1.4-2.3-3.1-4.8-3.1Z" />
  </svg>
);

export function LikeButton({ post, className = "" }: { post: Post; className?: string }) {
  const isOn = useLooklog((state) => state.likes.includes(post.id));
  const count = post.likes + (isOn ? 1 : 0);
  return (
    <button type="button" aria-pressed={isOn} aria-label={`${post.who}의 룩 좋아요 ${count}개`} onClick={() => pressLike(post.id)} className={`group/like flex shrink-0 items-center gap-1.5 font-semibold tabular-nums ${className}`}>
      <Paw key={String(isOn)} isOn={isOn} />{count}
    </button>
  );
}

/** 체형을 쓰는 표시라서, 체형을 넣고 맞춤 추천을 켠 손님에게만 보여 준다. */
export function Tags({ post, tags = post.tags }: { post: Post; tags?: string[] }) {
  const canCompare = useShop((state) => state.member !== null && state.personalized);
  return (
    <p className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 ${quiet}`}>
      <span>{tags.map((tag) => `#${tag}`).join(" ")}</span>
      {canCompare && post.isMyBody && <span className="whitespace-nowrap rounded-md bg-[#eceae7] px-2 py-0.5 text-sm font-semibold leading-[1.5] tracking-[-0.02em] text-ink">비슷한 체형</span>}
    </p>
  );
}

/** 닉네임 창이 열린 것을 주소에 적는다. 휴대폰에서 뒤로 가면 창만 닫힌다. */
export function useNicknameWindow() {
  const isOpen = useSearchParams().has("nickname");
  const address = (open: boolean) => { const url = new URL(window.location.href); if (open) url.searchParams.set("nickname", "open"); else url.searchParams.delete("nickname"); return url; };
  return {
    isOpen,
    open: () => window.history.pushState({ hasNicknameWindow: true }, "", address(true)),
    /** then은 창을 연 기록까지 지운 뒤에 한다. */
    close: (then?: () => void) => {
      if (!(window.history.state as { hasNicknameWindow?: boolean } | null)?.hasNicknameWindow) { window.history.replaceState(null, "", address(false)); then?.(); return; }
      if (then) window.addEventListener("popstate", () => window.setTimeout(then), { once: true });
      window.history.back();
    },
  };
}

/** 닉네임 고치기. isPosting이면 처음 올리기 전에 확인하는 창이다. */
export function NicknameWindow({ isPosting = false, onClose, onSaved }: { isPosting?: boolean; onClose: () => void; onSaved: () => void }) {
  const nickname = useLooklog((state) => state.nickname);
  const [text, setText] = useState(nickname);
  const [problem, setProblem] = useState<string>();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  useEffect(() => { dialog.current?.showModal(); }, []);
  const save = () => {
    const found = nicknameProblem(text, nickname);
    setProblem(found);
    if (found) { input.current?.focus(); return; }
    saveNickname(text);
    onSaved();
  };
  const half = "h-13 flex-1 px-0";
  return (
    <dialog ref={dialog} aria-labelledby={`${id}-title`} onCancel={(event) => { event.preventDefault(); onClose(); }} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
      className="enter m-auto w-[min(400px,calc(100vw-32px))] rounded-3xl bg-white text-[17px] leading-normal text-ink backdrop:bg-[#17130f8c]">
      <form noValidate onSubmit={(event) => { event.preventDefault(); save(); }} className="flex flex-col gap-1.5 px-6 pb-6 pt-7 text-center">
        <img src="/v2/icons/profile-cat-cheese.svg" alt="" className="mx-auto mb-2 size-18 rounded-full" />
        <h2 id={`${id}-title`} className="text-[22px] font-bold leading-[1.35] tracking-[-0.04em]">{isPosting ? "이 닉네임으로 올릴까요?" : "닉네임 바꾸기"}</h2>
        <p className={quiet}>룩로그와 후기에 이름 대신 보여요</p>
        <input ref={input} value={text} onChange={(event) => { setText(event.target.value); setProblem(undefined); }} aria-label="닉네임" aria-invalid={!!problem} aria-describedby={`${id}-help`} maxLength={20} placeholder={`비우면 ${autoNickname}`}
          className={`mt-3.5 h-13.5 w-full rounded-xl border-[1.5px] bg-white px-4 placeholder:text-[#6b645d] ${problem ? "border-[#d0213f]" : "border-[#a39c94]"}`} />
        <p id={`${id}-help`} role={problem ? "alert" : undefined} className={`text-left text-base ${problem ? "font-semibold text-[#c01a37]" : quiet}`}>{problem ?? "2자에서 12자까지 쓸 수 있어요"}</p>
        <div className="mt-4 flex gap-2"><button type="button" onClick={onClose} className={`${lineButton} ${half}`}>취소</button><button type="submit" className={`${yellowButton} ${half}`}>{isPosting ? "올리기" : "저장하기"}</button></div>
      </form>
    </dialog>
  );
}
