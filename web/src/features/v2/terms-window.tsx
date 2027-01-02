"use client";
import { X } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { sunButton } from "./order-parts";
import { type TermsKey, termsKeys, termsOf } from "./terms";

/** 뒤로 가면 창만 닫히고 적던 내용은 남도록, 열린 약관을 주소(terms)에 적는다. 이름표(place.tsx)는 이어 준다. */
export function useTermsWindow() {
  const openKey = useSearchParams().get("terms");
  const opened = termsKeys.find((key) => key === openKey);
  const placeNow = () => ({ place: window.history.state?.place });
  const address = (key?: TermsKey) => { const url = new URL(window.location.href); if (key) url.searchParams.set("terms", key); else url.searchParams.delete("terms"); return url.pathname + url.search; };
  const close = () => { if (window.history.state?.termsWindow) window.history.back(); else window.history.replaceState(placeNow(), "", address()); };
  return {
    open: (key: TermsKey) => window.history.pushState({ ...placeNow(), termsWindow: true }, "", address(key)),
    termsWindow: opened && <TermsWindow key={opened} terms={termsOf(opened)} onClose={close} />,
  };
}

/** 약관 전문을 보여 주는 창. 확인은 닫기만 하고 동의를 바꾸지 않는다. */
function TermsWindow({ terms: { title, rows, parts }, onClose }: { terms: ReturnType<typeof termsOf>; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const opener = document.activeElement;
    dialog.current?.showModal();
    return () => { if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true }); };
  }, []);
  return (
    <dialog ref={dialog} aria-labelledby="terms-title" onCancel={(event) => { event.preventDefault(); onClose(); }} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
      className="terms-window m-auto max-h-[calc(100dvh-40px)] w-[min(560px,calc(100vw-40px))] max-w-none overflow-hidden rounded-[20px] bg-white text-ink open:flex backdrop:bg-[#17130f]/55">
      <div className="flex min-h-0 w-full flex-col">
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-ink/12 py-4 pl-5 pr-3 lg:pl-7 lg:pr-4">
          <h2 id="terms-title" className="text-lg font-bold leading-7 tracking-[-0.03em] lg:text-xl">{title}</h2>
          <button type="button" aria-label="닫기" onClick={onClose} className="grid size-11 shrink-0 place-items-center"><X size={22} /></button>
        </div>
        <div tabIndex={0} role="group" aria-labelledby="terms-title" className="min-h-0 space-y-4.5 overflow-y-auto overscroll-contain px-5 pt-5 text-[15px] leading-6.5 lg:px-7">
          {rows && <table className="mb-2 w-full border-t border-ink"><tbody>{rows.map(([name, text]) => <tr key={name} className="border-b border-ink/12 align-top"><th scope="row" className="w-[33%] bg-[#f2f2f2] px-3 py-3 text-left font-bold lg:w-[150px] lg:px-3.5">{name}</th><td className="whitespace-pre-line px-3 py-3 lg:px-3.5">{text}</td></tr>)}</tbody></table>}
          {parts.map((part, index) => <section key={index}>{part.title && <h3 className="mb-1 text-base font-bold">{part.title}</h3>}{part.lines.map((line) => <p key={line} className="mt-1">{line}</p>)}</section>)}
        </div>
        <div className="shrink-0 px-5 pb-5 pt-5 lg:px-7 lg:pb-6"><button type="button" onClick={onClose} className={`${sunButton} press h-14 w-full`}>확인</button></div>
      </div>
    </dialog>
  );
}
