import { ChevronDown, ChevronLeft, Mic, X } from "lucide-react";
import type { ReactNode } from "react";
import { Clerk } from "./clerk";
import type { useClosetPlace } from "./closet-place";
import { Icon } from "./icon";
import { tellUnready } from "./notice";
import { photo } from "./sample-home";
import { type ClosetLook, feelOf, sayOf, spoken } from "./sample-closet";

/** 방에서 하나만 열리는 것. tips는 옷 정보, bag은 담은 뒤의 안내, worn은 휴대폰의 입은 옷 목록이다. */
export type Popup = "pose" | "tuck" | "feel" | "tips" | "bag" | "worn";
type Place = ReturnType<typeof useClosetPlace>;

/** 웹에서는 옷장 뒤까지 이어져, 옷장의 흐린 유리에 비친다. */
export const Wall = ({ isMirror }: { isMirror: boolean }) => isMirror
  ? <img src={photo("closet/room")} alt="" className="absolute inset-x-0 top-0 h-[calc(100%-var(--sheet)+26px)] w-full object-cover object-[34%_100%] lg:h-full lg:object-[72%_100%]" />
  : (
    <div aria-hidden className="absolute inset-0 bg-(--wall) bg-[radial-gradient(48%_58%_at_50%_42%,var(--lit),transparent),linear-gradient(90deg,var(--deep)_-12%,transparent_34%_74%,var(--deep)_122%)] lg:bg-[radial-gradient(38%_58%_at_var(--middle)_42%,var(--lit),transparent),linear-gradient(90deg,var(--deep)_-12%,transparent_30%_78%,var(--deep)_125%)]">
      <div className="absolute inset-x-0 bottom-0 top-[79%] bg-[linear-gradient(#0003,transparent_34%),radial-gradient(54%_120%_at_var(--middle,50%)_45%,var(--lit),var(--wall)_74%)] [mask:linear-gradient(transparent,#000_26%)]" />
    </div>
  );

/** 임시: 3D 아바타와 카메라 자리에 나오는 예시 사진. */
export function Figure({ worn, isMirror, className }: { worn: ClosetLook; isMirror?: boolean; className: string }) {
  const at = { translate: `calc(-50% + ${worn.shift ?? 0}%) 0` };
  return (
    <div key={worn.id} className={`enter pointer-events-none absolute w-0 ${className}`}>
      {!isMirror && <img src={worn.photo} alt="" style={at} className="absolute left-0 top-0 h-full max-w-none origin-bottom translate-x-0 opacity-20 blur-[9px] brightness-0 [transform:translate(26px,-3px)_scale(1.03,.985)] lg:blur-[16px] lg:[transform:translate(70px,-6px)_scale(1.03,.985)]" />}
      <span aria-hidden className="absolute -bottom-[1%] -left-[70px] h-[5%] w-40 rounded-[50%] bg-[radial-gradient(closest-side,#000a,transparent)] opacity-60 lg:-left-[150px] lg:w-[340px]" />
      <img src={worn.photo} alt={worn.alt} style={at} className="absolute left-0 top-0 h-full max-w-none" />
    </div>
  );
}

/** 웹에서 아이콘만 보이다가 마우스를 올리면 글자가 나온다. */
export const wordStyle = "overflow-hidden whitespace-nowrap font-semibold transition-all duration-200 lg:max-w-0 lg:opacity-0 lg:group-hover:max-w-32 lg:group-hover:opacity-100 lg:group-focus-visible:max-w-32 lg:group-focus-visible:opacity-100";
const floating = "bg-(--soft) shadow-[0_4px_14px_#0000001f] hover:bg-white";

/** 웹은 오른쪽 위에 늘 보이고, 휴대폰은 옷걸이를 눌러 펼친다. */
function Worn({ worn, isOpen, inChat, onBag }: { worn: ClosetLook; isOpen: boolean; inChat: boolean; onBag: () => void }) {
  const button = `group flex h-11 items-center justify-center rounded-full max-lg:flex-1 max-lg:px-3.5 ${inChat ? "lg:[@media(height<=930px)]:hidden" : ""}`;
  return (
    <div className={`flex-col lg:flex lg:items-end lg:gap-2 ${isOpen ? "flex max-lg:w-61 max-lg:rounded-[26px] max-lg:bg-(--soft) max-lg:p-3.5 max-lg:shadow-[0_10px_30px_#0000003a]" : "hidden"} ${inChat ? "lg:[@media(height<=890px)]:hidden" : ""}`}>
      <ul aria-label="입은 옷" className="flex flex-col gap-2 lg:gap-[7px] lg:rounded-[50px] lg:bg-(--glass) lg:p-1.5 lg:shadow-[inset_0_0_0_1px_#ffffff80,0_6px_20px_#0000001f] lg:backdrop-blur-[30px]">
        {worn.pieces.map(({ name, photo }) => (
          <li key={name}><button type="button" title={name} onClick={() => tellUnready("입은 옷을 벗거나 바꾸기는")} className="flex w-full items-center gap-3 rounded-full text-left font-medium hover:shadow-[0_0_0_3px_var(--color-ink)]">
            <img src={photo} alt="" className="size-12 rounded-full object-cover lg:size-[58px] lg:[@media(height>930px)]:size-[70px]" /><span className="lg:sr-only">{name}</span>
          </button></li>
        ))}
      </ul>
      <div className="contents max-lg:mt-3.5 max-lg:flex max-lg:gap-1.5">
        <button type="button" aria-label="룩북에 저장" onClick={() => tellUnready("룩북에 저장하기는")} className={`${button} max-lg:border-[1.5px] max-lg:border-ink lg:bg-(--soft) lg:shadow-[0_4px_14px_#0000001f] lg:hover:bg-white`}><span className={`${wordStyle} lg:group-hover:pl-4.5 lg:group-focus-visible:pl-4.5`}>룩북에 저장</span><Icon name="bookmark" className="mx-[11px] size-[22px] max-lg:hidden" /></button>
        <button type="button" aria-label="모두 담기" aria-haspopup="dialog" onClick={onBag} className={`${button} bg-ink text-white`}><span className={`${wordStyle} lg:group-hover:pl-4.5 lg:group-focus-visible:pl-4.5`}>모두 담기</span><Icon name="bag-line" className="mx-[11px] size-[22px] max-lg:hidden" /></button>
      </div>
    </div>
  );
}

const Rows = ({ rows }: { rows: string[][] }) => <>{rows.map(([name, value]) => <span key={name} className="mt-[3px] flex gap-3.5 leading-[1.45]"><span className="shrink-0 text-[#48433e]">{name}</span><span>{value}</span></span>)}</>;

export const Bagged = ({ onUndo }: { onUndo: () => void }) => <><b className="mb-1.5 block font-bold lg:text-[17px]">장바구니에 담았어요</b><p className="mb-1 text-[15px] text-[#48433e]">예시라서 실제로 담기지는 않아요</p><button type="button" onClick={onUndo} className="font-semibold underline underline-offset-4">되돌리기</button></>;

/** 껄룩이의 말. 누르면 옷 정보가 펼쳐진다. */
function Say({ worn, size, popup, isMic, isMirror, isSimilar, onToggle }: { worn: ClosetLook; size: string; popup?: Popup; isMic: boolean; isMirror: boolean; isSimilar: boolean; onToggle: (name: Popup) => void }) {
  // 휴대폰에서는 왼쪽의 옷장 단추와 오른쪽의 도구 사이에 들어가는 너비(152px를 뺀 나머지)로 둔다.
  const line = "pointer-events-auto max-w-[min(192px,calc(100vw-152px))] rounded-[19px_19px_7px_19px] bg-(--talk) px-3.5 py-2 text-left font-medium leading-[1.35] shadow-[0_6px_18px_#00000026] lg:max-w-[340px] lg:text-[17px]";
  const card = "pointer-events-auto block max-[359px]:max-h-[200px] max-[359px]:overflow-y-auto max-w-[min(236px,calc(100vw-152px))] rounded-[22px_22px_7px_22px] bg-(--talk) px-4 pb-3.5 pt-3 text-left shadow-[0_8px_24px_#00000030] lg:max-w-[330px] lg:px-4.5 lg:pb-4 lg:pt-3.5";
  const title = "mb-1.5 block font-bold lg:text-[17px]";
  if (popup === "bag") return <div role="status" className={card}><Bagged onUndo={() => onToggle("bag")} /></div>;
  const feel = feelOf(worn, size);
  if (popup === "feel") return <div role="status" className={card}><b className={title}>{feel.title}</b><Rows rows={feel.notes} /></div>;
  if (isMic) return <div className="flex flex-col items-end gap-1.5"><p className="max-w-[calc(100vw-152px)] rounded-[19px_19px_6px_19px] lg:max-w-none lg:whitespace-nowrap bg-ink px-4 pb-3 pt-2.5 text-lg font-bold leading-[1.35] tracking-[-0.03em] text-white lg:px-5 lg:text-[22px]"><small className="block text-sm font-medium tracking-normal text-[#d8d2ca]">듣고 있어요</small>“{spoken.ask}”</p><p className={line}>{spoken.answer}</p></div>;
  if (popup === "tips") return <button type="button" aria-expanded onClick={() => onToggle("tips")} className={card}><b className={title}>{sayOf(worn, size)}</b><Rows rows={[["리뷰", worn.review], ["소재", worn.cloth], ["세탁", worn.wash]]} /></button>;
  if (isMirror) return <p className={line}>두 걸음 물러서면 전신이 보여요</p>;
  if (isSimilar) return <p role="status" className={`${line} lg:max-w-[232px]`}>비슷한 옷 6개 꺼내뒀어요. <span className="max-lg:hidden">오른쪽 옷장에서</span><span className="lg:hidden">아래에서</span> 눌러보세요</p>;
  return <button type="button" aria-expanded={false} onClick={() => onToggle("tips")} className={line}>{popup === "tuck" ? "깔끔해요. 겉옷을 벗으면 더 잘 보여요" : sayOf(worn, size)}</button>;
}

const poses = ["서기", "걷기", "앉기"];
const round = "grid size-13 max-lg:[@media(height<=740px)]:size-11 shrink-0 place-items-center rounded-full bg-ink text-white";

type RoomProps = {
  worn: ClosetLook; size: string; popup?: Popup; onToggle: (name: Popup) => void; place: Place;
  /** isFolded는 웹에서 옷장을 접은 것이고, isLow는 휴대폰에서 옷장이 내려간 것이다. */
  isFolded: boolean; isLow: boolean; onFold: (folded: boolean) => void;
  isMic: boolean; onMic: () => void; onMirror: (on: boolean) => void; onPhoto: () => void;
};

export function ClosetRoom({ worn, size, popup, onToggle, isFolded, isLow, onFold, isMic, onMic, onMirror, onPhoto, place }: RoomProps) {
  const { isMirror } = place;
  const inChat = place.open === "chat";
  const tool = (name: Popup, icon: "pose" | "tuck" | "feel", label: ReactNode, onPress?: () => void) => (
    <button type="button" aria-pressed={popup === name} onClick={() => { onToggle(name); if (popup !== name) onPress?.(); }} className={`flex h-14 max-lg:[@media(height<=740px)]:h-12 w-16 flex-col items-center justify-center gap-0.5 whitespace-nowrap rounded-[18px] text-[15px] font-semibold tracking-[-0.05em] aria-pressed:bg-ink aria-pressed:text-white max-lg:not-aria-pressed:bg-(--soft) max-lg:shadow-[0_4px_14px_#0000001f] lg:w-[70px] lg:not-aria-pressed:hover:bg-white/70`}><Icon name={icon} className="size-6" />{label}</button>
  );
  return (
    <section aria-label="입어 보기" className="absolute inset-0 lg:relative">
      <Figure worn={worn} isMirror={isMirror} className={`left-1/2 transition-[bottom] duration-[400ms] ${isMic ? "bottom-[calc(272px+env(safe-area-inset-bottom))]" : isLow ? "bottom-[calc(200px+env(safe-area-inset-bottom))]" : "bottom-[calc(var(--sheet)+66px)]"} ${isLow ? "top-24" : "top-20.5"} ${isMirror ? "lg:bottom-26 lg:top-22" : "lg:bottom-29 lg:top-7.5"} ${inChat && !isFolded ? "lg:max-[1330px]:left-[36%]" : ""}`} />

      <button type="button" aria-label="나가기" aria-haspopup="dialog" onClick={() => place.show("exit")} className={`group absolute left-3 top-[9px] z-2 flex h-12 items-center rounded-full lg:left-5 lg:top-5 lg:h-11 ${floating}`}>
        <span className="grid w-12 place-items-center lg:w-11"><X size={28} strokeWidth={1.6} className="lg:hidden" /><ChevronLeft size={22} className="max-lg:hidden" /></span>
        <span className={`${wordStyle} max-lg:hidden lg:group-hover:pr-4.5 lg:group-focus-visible:pr-4.5`}>나가기</span>
      </button>

      <div className={`absolute left-3 top-17 flex flex-col items-start gap-1.5 lg:left-auto lg:right-5 lg:top-5 lg:items-end lg:gap-2 ${popup === "worn" ? "z-5" : "z-2"}`}>
        {isFolded && <button type="button" aria-label="옷장 펼치기" onClick={() => onFold(false)} className={`group hidden h-11 items-center rounded-full lg:flex ${floating}`}><span className={`${wordStyle} lg:group-hover:pl-4 lg:group-focus-visible:pl-4`}>펼치기</span><Icon name="fold" className="mx-3 size-5 -scale-x-100" /></button>}
        <button type="button" aria-label="입은 옷 보기" aria-expanded={popup === "worn"} onClick={() => onToggle("worn")} className={`flex h-11 items-center gap-[7px] rounded-full px-[13px] lg:hidden ${floating}`}><Icon name="hanger" className="size-6" /><ChevronDown size={15} strokeWidth={2.4} className={popup === "worn" ? "rotate-180" : ""} /></button>
        <Worn worn={worn} isOpen={popup === "worn"} inChat={inChat} onBag={() => place.show("bag")} />
      </div>

      {/* 휴대폰은 보기 고르기가 위쪽, 도구가 오른쪽 세로줄에 따로 놓이고, 웹은 아래의 한 줄로 모인다. */}
      <div className={`lg:absolute lg:bottom-5 lg:left-1/2 lg:z-2 lg:flex lg:h-18 lg:-translate-x-1/2 lg:items-center lg:gap-2.5 lg:rounded-full lg:bg-(--glass) lg:px-2.5 lg:shadow-[inset_0_1px_#ffffff8c,0_8px_26px_#0000002b] lg:backdrop-blur-[30px] ${isFolded ? "" : "lg:max-[1330px]:left-5 lg:max-[1330px]:translate-x-0"}`}>
        <div role="group" aria-label="보기" className="absolute left-1/2 top-[11px] z-2 flex h-11 -translate-x-1/2 rounded-full bg-(--glass) shadow-[inset_0_1px_#ffffff8c,0_8px_26px_#0000002b] lg:static lg:h-13 lg:translate-x-0 lg:bg-(--milk) lg:shadow-none">
          {["3D 아바타", "AR 거울"].map((name, index) => <button key={name} type="button" aria-pressed={isMirror === (index === 1)} onClick={() => onMirror(index === 1)} className="h-full whitespace-nowrap rounded-full px-3 text-[15px] font-semibold tracking-[-0.04em] lg:px-[15px] lg:text-base lg:tracking-normal aria-pressed:bg-ink aria-pressed:text-white">{name}</button>)}
        </div>
        <div role="group" aria-label="도구" className="absolute right-3 top-16 z-2 flex flex-col items-center gap-1 max-lg:[@media(height<=740px)]:gap-0.5 lg:static lg:flex-row lg:gap-0.5">
          {!isMirror && <>{tool("pose", "pose", "포즈")}{tool("tuck", "tuck", "넣어 입기", () => tellUnready("넣어 입은 모습은"))}{tool("feel", "feel", "착용감")}</>}
          <button type="button" aria-label="사진 찍기" aria-haspopup="dialog" onClick={onPhoto} className={`${round} lg:ml-1.5`}><Icon name="camera" className="size-[23px]" /></button>
          {isMirror && <button type="button" aria-label="껄룩이에게 말로 묻기" aria-pressed={isMic} onClick={onMic} className={`${round} aria-pressed:bg-sun aria-pressed:text-ink aria-pressed:shadow-[0_0_0_5px_#ffd23f59] max-lg:mt-0.5 lg:ml-2`}><Mic size={23} strokeWidth={1.7} /></button>}
        </div>
        {popup === "pose" && !isMirror && (
          <div role="group" aria-label="포즈 고르기" className="enter absolute right-20.5 top-16 z-3 flex gap-0.5 rounded-full bg-(--soft) p-[5px] shadow-[0_8px_24px_#00000030] lg:bottom-20 lg:left-[200px] lg:right-auto lg:top-auto">
            {poses.map((name, index) => <button key={name} type="button" aria-pressed={index === 0} onClick={() => { if (index > 0) tellUnready(`${name} 포즈는`); }} className="h-11.5 whitespace-nowrap rounded-full px-[15px] font-semibold aria-pressed:bg-ink aria-pressed:text-white lg:h-11 lg:px-5">{name}</button>)}
          </div>
        )}
      </div>

      {/* 대화 중에 누르면 대화를 닫고 옷장으로 돌아온다. */}
      <button type="button" aria-label={inChat ? "옷장으로 돌아가기" : isLow ? "옷장 펼치기" : "옷장 접기"} onClick={() => (inChat ? place.close() : onFold(!isLow))}
        className={`absolute bottom-[calc(var(--sheet)+10px)] left-3 z-2 grid size-14 place-items-center rounded-full shadow-[0_6px_18px_#00000033] lg:hidden ${isLow || inChat ? "bg-(--talk)" : "bg-ink text-white"}`}><Icon name="wardrobe" className="size-7" /></button>

      {/* 감싼 칸은 눌리지 않게 두어, 말풍선 옆의 빈 곳이 도구를 막지 않는다. */}
      <div className="pointer-events-none absolute bottom-[calc(var(--sheet)+10px)] right-3 z-2 flex items-end gap-2 lg:bottom-5 lg:right-5 lg:flex-col lg:gap-2.5">
        {!inChat && popup !== "worn" && <Say worn={worn} size={size} popup={popup} isMic={isMic} isMirror={isMirror} isSimilar={place.tab === "similar"} onToggle={onToggle} />}
        <button type="button" aria-label={inChat ? "대화 닫기" : "껄룩이와 대화하기"} aria-expanded={inChat} onClick={() => (inChat ? place.close() : place.show("chat"))} className={`pointer-events-auto shrink-0 rounded-full shadow-[0_6px_18px_#00000033] ${inChat ? "max-lg:ring-4 max-lg:ring-ink" : ""}`}><Clerk className="size-14 lg:size-17" /></button>
      </div>
    </section>
  );
}
