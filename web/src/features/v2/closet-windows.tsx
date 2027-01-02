import { Check, X } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { won } from "@/features/catalog/sample-products";
import { Figure, Wall } from "./closet-room";
import { tellUnready } from "./notice";
import type { ClosetLook } from "./sample-closet";

const light = "h-13 flex-1 rounded-full bg-(--milk) font-semibold hover:bg-white lg:h-14.5 lg:text-lg";
const main = "closet-buy h-13 rounded-full text-lg font-bold lg:h-14.5 lg:text-[19px]";

/** 화면 위에 뜨는 창. Esc, 바깥 누르기, 브라우저의 뒤로 가기로 닫힌다. */
function Window({ label, onClose, className, children }: { label: string; onClose: () => void; className: string; children: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { dialog.current?.showModal(); }, []);
  return (
    <dialog ref={dialog} aria-label={label} onCancel={(event) => { event.preventDefault(); onClose(); }} onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
      className={`enter bg-(--pane) text-ink shadow-[inset_0_0_0_1px_#ffffff80,0_18px_50px_#00000040] backdrop:bg-[color-mix(in_srgb,color-mix(in_srgb,var(--deep)_60%,#17130f)_52%,transparent)] ${className}`}>{children}</dialog>
  );
}
const sheet = "mx-0 mb-0 mt-auto w-full max-w-none rounded-t-[28px] lg:m-auto lg:w-[440px] lg:rounded-[28px]";

/** 입은 옷 가운데 담을 것을 고른다. */
export function BagWindow({ worn, size, onClose, onDone }: { worn: ClosetLook; size: string; onClose: () => void; onDone: (names: string[]) => void }) {
  const [picked, setPicked] = useState(worn.pieces.map(({ name }) => name));
  return (
    <Window label="장바구니에 담을 옷 고르기" onClose={onClose} className={`${sheet} max-lg:h-[55dvh] max-lg:backdrop:bg-transparent`}>
      <div className="flex h-full flex-col px-5 pb-[calc(12px+env(safe-area-inset-bottom))] pt-6 lg:p-6">
        <div className="flex shrink-0 items-center justify-between">
          <h2 className="text-[19px] font-bold tracking-[-0.045em] lg:text-2xl"><span className="max-lg:hidden">장바구니에 담을까요?</span><span className="lg:hidden">담을 옷을 골라주세요</span></h2>
          <button type="button" aria-label="닫기" onClick={onClose} className="-mr-2.5 grid size-11 place-items-center rounded-full hover:bg-(--milk) lg:hidden"><X size={23} strokeWidth={1.6} /></button>
        </div>
        <p className="mb-4 mt-1 text-[17px] text-[#48433e] max-lg:hidden">입은 옷 중에서 담을 옷을 골라주세요.</p>
        <ul className="min-h-0 flex-1 overflow-y-auto overscroll-contain lg:border-t lg:border-ink/12">
          {worn.pieces.map((piece, index) => (
            <li key={piece.name} className="border-b border-ink/12"><label className="flex cursor-pointer items-center gap-3.5 py-2 lg:py-2.5">
              <input type="checkbox" checked={picked.includes(piece.name)} onChange={({ target }) => setPicked(target.checked ? [...picked, piece.name] : picked.filter((name) => name !== piece.name))} className="peer sr-only" />
              <span aria-hidden className="grid size-6.5 shrink-0 place-items-center rounded-full border-[1.5px] border-[#6f6860] text-transparent peer-checked:border-ink peer-checked:bg-ink peer-checked:text-sun peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#1d6fd8]"><Check size={17} strokeWidth={3} /></span>
              <img src={piece.photo} alt="" className="size-13.5 rounded-full object-cover lg:size-18" />
              <span className="min-w-0 flex-1 leading-[1.4]"><span className="block truncate font-semibold lg:text-lg">{piece.name}</span><span className="text-[#48433e]">{piece.color}, {index === 0 ? size : piece.size}</span></span>
              <span className="whitespace-nowrap font-semibold lg:text-lg">{won(piece.price)}</span>
            </label></li>
          ))}
        </ul>
        <div className="mt-3.5 flex shrink-0 gap-2"><button type="button" onClick={onClose} className={light}>취소</button><button type="button" disabled={picked.length === 0} onClick={() => onDone(picked)} className={`${main} flex-2`}>{picked.length}개 담기</button></div>
      </div>
    </Window>
  );
}

export function ExitWindow({ worn, onClose, onLeave }: { worn: ClosetLook; onClose: () => void; onLeave: () => void }) {
  return (
    <Window label="옷장에서 나가기" onClose={onClose} className={sheet}>
      <div className="px-4 pb-[calc(16px+env(safe-area-inset-bottom))] pt-5 lg:p-6">
        <h2 className="text-2xl font-bold tracking-[-0.045em]">옷장에서 나갈까요?</h2>
        <p className="mb-4 mt-1 text-[#48433e] lg:text-[17px]">지금 입은 코디가 룩북에 저장되지 않았어요.</p>
        <div className="mb-4.5 flex gap-3">{worn.pieces.map(({ name, photo }) => <img key={name} src={photo} alt={name} className="size-24 rounded-full object-cover" />)}</div>
        <button type="button" onClick={() => { tellUnready("룩북에 저장하기는"); onLeave(); }} className={`${main} w-full`}>룩북에 저장하고 나가기</button>
        <div className="mt-2 flex gap-2"><button type="button" onClick={onClose} className={light}>계속 입어보기</button><button type="button" onClick={onLeave} className={light}>나가기</button></div>
      </div>
    </Window>
  );
}

export function PhotoWindow({ worn, onClose }: { worn: ClosetLook; onClose: () => void }) {
  return (
    <Window label="찍은 사진" onClose={onClose} className="m-auto w-[min(380px,calc(100vw-32px))] rounded-[28px]">
      <div className="p-6 text-center">
        <div className="relative mx-auto mb-4 h-[150px] w-30 overflow-hidden [--middle:50%]"><Wall isMirror={false} /><Figure worn={worn} className="inset-y-2 left-1/2" /></div>
        <h2 className="text-2xl font-bold tracking-[-0.045em]">사진을 저장했어요</h2>
        <p className="mt-1 text-[17px] text-[#48433e]">이 룩을 룩로그에도 올릴까요?</p>
        <p className="mb-4 mt-1 text-[15px] text-[#48433e]">예시라서 실제로 저장되지는 않아요</p>
        <div className="flex gap-2"><button type="button" onClick={onClose} className={light}>나중에 하기</button><button type="button" onClick={() => { onClose(); tellUnready("룩로그에 올리기는"); }} className={`${main} flex-1`}>올리기</button></div>
      </div>
    </Window>
  );
}
