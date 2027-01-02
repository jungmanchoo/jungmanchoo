import { AlignJustify, ChevronDown, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import { won } from "@/features/catalog/sample-products";
import { pressSampleWish, useSampleWishes } from "./chat-store";
import type { useClosetPlace } from "./closet-place";
import { wordStyle } from "./closet-room";
import { Icon } from "./icon";
import { useLooklog } from "./looklog-store";
import { tellUnready } from "./notice";
import { HeartButton } from "./product-card";
import { type ClosetItem, closetKinds, type ClosetLook, closetSizes, type ClosetTab, closetTabs, lookbooks, lookOf, similarItems, withAnd } from "./sample-closet";
import { posts } from "./sample-looklog";
import { productOf } from "./sample-chat";
import { outfitOf, outfitPage } from "./sample-outfits";

type Place = ReturnType<typeof useClosetPlace>;

const chip = "flex h-11 shrink-0 items-center justify-center whitespace-nowrap rounded-full bg-(--milk) px-3.5 font-semibold tracking-[-0.03em] hover:bg-white lg:h-10 lg:px-[11px] lg:text-[15px]";
const chosen = "bg-ink! text-white";

/** 처음에는 네 묶음, 하나를 고르면 그 묶음의 종류가 나온다. */
function Tabs({ place: { tab, kind, picks, showTab } }: { place: Place }) {
  const close = <button type="button" aria-label="모든 옷 보기" onClick={() => showTab(null)} className={`${chip} w-11 px-0! lg:w-10`}><X size={27} strokeWidth={1.6} /></button>;
  return (
    <nav aria-label="옷장 고르기" className={`no-bar flex shrink-0 gap-1.5 overflow-x-auto px-4 pb-2.5 pt-2 ${!tab && picks !== null ? "lg:flex-wrap" : ""} lg:gap-[5px] lg:px-5 lg:py-3`}>
      {!tab ? <>{picks !== null && <button type="button" onClick={() => showTab("similar")} className={chip}>껄룩이 추천</button>}{(Object.keys(closetTabs) as ClosetTab[]).map((name) => <button key={name} type="button" onClick={() => showTab(name)} className={`${chip} max-lg:flex-auto max-lg:px-2`}>{closetTabs[name]}</button>)}</>
        : tab === "similar" ? <>{close}<span className={`${chip} ${chosen}`}>껄룩이 추천</span></>
        : <>
          {close}
          <button type="button" aria-pressed={!kind} onClick={() => showTab(tab)} className={`${chip} ${chosen} relative z-1`}>{closetTabs[tab]}</button>
          {tab !== "book" && closetKinds.filter((name) => !kind || name === kind).map((name) => <button key={name} type="button" aria-pressed={name === kind} onClick={() => showTab(tab, name === kind ? null : name)} className={`${chip} ${name === kind ? "-ml-7.5 rounded-l-none bg-[#5b544d]! pl-9! text-white" : ""}`}>{name}</button>)}
        </>}
    </nav>
  );
}

type CellProps = { photo: string; name: string; /** 이름 아래의 글. 가격이나 룩북의 옷 수 */ note?: string; isWorn?: boolean; isPicked?: boolean; inRows: boolean; /** 휴대폰의 작은 사진 아래에도 이름을 보여 준다. */ showsName?: boolean; onPress: () => void; children?: ReactNode };

/** 목록의 한 칸. 내 옷, 껄룩이 추천, 룩북이 함께 쓴다. */
const Cell = ({ photo, name, note, isWorn, isPicked, inRows, showsName, onPress, children }: CellProps) => (
  <li className="relative">
    <button type="button" aria-current={isPicked} onClick={onPress} className={`press-card w-full ${inRows ? "flex items-center gap-4 text-left" : "block text-center"}`}>
      <span className={`relative block ${inRows ? "w-19 shrink-0" : ""}`}>
        <img src={photo} alt="" className={`aspect-square w-full rounded-full object-cover object-[50%_30%] transition-shadow ${isPicked ? "shadow-[0_0_0_3px_var(--pane),0_0_0_7px_var(--buy)]" : "hover:shadow-[0_0_0_3px_var(--pane),0_0_0_6px_#ffffffd0]"}`} />
        {isWorn && <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-sun px-2 text-[15px] font-semibold leading-6 tracking-[-0.04em] text-ink shadow-[0_0_0_2px_var(--pane)] lg:px-2.5 lg:shadow-[0_0_0_3px_var(--pane)]">입는 중</span>}
      </span>
      <span className={inRows ? "min-w-0" : "mt-2.5 block lg:mt-3"}>
        <span className={`block truncate font-semibold tracking-[-0.03em] lg:text-[17px] ${inRows ? "" : showsName ? "max-lg:tracking-[-0.06em]" : "max-lg:sr-only"}`}>{name}</span>
        {note && <span className={`block text-[15px] tracking-[-0.03em] lg:text-base lg:text-[#48433e] ${showsName && !inRows ? "max-lg:sr-only" : ""}`}>{note}</span>}
      </span>
    </button>
    {children}
  </li>
);

type ListProps = {
  items: ClosetItem[]; worn: ClosetLook; size: string; place: Place;
  /** isFolded는 웹에서 접은 것, isLow는 휴대폰에서 내려간 것, isHidden은 휴대폰에서 대화가 대신 나온 것이다. */
  isFolded: boolean; isLow: boolean; isHidden: boolean; isInBag: boolean;
  onFold: () => void; onWear: (look: string, keepsSize?: boolean) => void; onSize: (size: string) => void; onBag: () => void;
};

export function ClosetList({ items, worn, size, place, isFolded, isLow, isHidden, isInBag, onFold, onWear, onSize, onBag }: ListProps) {
  const [inRows, setInRows] = useState(false);
  const [isTall, setIsTall] = useState(false);
  const [isShort, setIsShort] = useState(false);
  const wishes = useSampleWishes();
  const router = useRouter();
  /** 룩로그와 코디에서 저장한 룩. 룩북의 맨 앞에 두고, 누르면 그 화면으로 간다. */
  const savedLooks = useLooklog((state) => state.saved).flatMap((id) => {
    const post = posts.find((post) => post.id === id), outfit = outfitOf(id);
    return post ? { id, name: post.who, photo: post.photo, count: post.items.length, href: `/v2/looklog/${id}` } : outfit ? { id, name: outfit.title, photo: productOf(outfit.picks[0].id).photo, count: outfit.picks.length, href: outfitPage(id) } : [];
  });
  const { tab, kind } = place;
  const tall = isTall && !isLow;
  const lowered = isLow ? "max-lg:hidden" : "";
  const shown = items.filter((item) => !tab || (item.from === tab && (!kind || item.kind === kind)));
  const inSimilar = tab === "similar";
  /** 추천을 받을 때 입고 있던 옷. 그 뒤에 갈아입어도 추천은 그대로다. */
  const asked = lookOf(place.picks ?? "");
  const wear = ({ look, name, isPicked, isWorn }: ClosetItem) => { if (look) onWear(look); else if (!isPicked) tellUnready(isWorn ? "입은 옷을 벗거나 바꾸기는" : `${name} 입어보기는`); };
  return (
    <aside aria-label="옷장" className={`absolute inset-x-0 bottom-0 z-4 flex flex-col bg-(--pane) transition-[height] duration-[400ms] lg:static lg:z-auto lg:h-auto lg:min-h-0 lg:bg-(--glass) lg:pt-3.5 lg:shadow-[inset_1px_0_#ffffff80] lg:backdrop-blur-[30px] ${tall ? "h-[calc(100%-56px)]" : "h-(--sheet)"} ${isLow ? "" : "rounded-t-[26px] pt-6 lg:rounded-none"} ${isFolded ? "lg:hidden" : ""} ${isHidden ? "max-lg:hidden" : ""}`}>
      <button type="button" aria-label={tall ? "옷장 작게 보기" : "옷장 크게 보기"} onClick={() => { setIsTall(!tall); setInRows(false); }} className={`absolute left-1/2 top-0 z-1 grid h-7.5 w-30 -translate-x-1/2 place-items-start justify-center pt-2 lg:hidden ${lowered}`}><span className="h-1 w-10.5 rounded-full bg-ink/40" /></button>
      <button type="button" aria-label="옷장 접기" onClick={onFold} className="group ml-2 hidden h-11 shrink-0 items-center self-start rounded-full hover:bg-(--milk) lg:flex"><Icon name="fold" className="mx-3 size-5 -scale-x-100" /><span className={`${wordStyle} lg:group-hover:pr-4 lg:group-focus-visible:pr-4`}>접기</span></button>

      <div className={`flex min-h-0 flex-1 flex-col ${lowered}`}>
        <Tabs place={place} />
        <div className={`shrink-0 items-center justify-between pb-2 pl-5 pr-2 lg:flex ${tall || inSimilar ? "flex" : "hidden"}`}>
          {inSimilar ? <h2 className="min-w-0 truncate font-semibold tracking-[-0.03em]">{withAnd(asked.pieces[0].name)} 비슷한 옷</h2>
            : <button type="button" onClick={() => tellUnready("순서 바꾸기는")} className="flex h-11 items-center gap-2 font-semibold underline-offset-4 hover:underline lg:h-10">최근순<ChevronDown size={15} strokeWidth={2.4} /></button>}
          <span role="group" aria-label="보는 방법" className={`shrink-0 lg:flex ${tall ? "flex" : "hidden"}`}>
            <button type="button" aria-label="사진으로 보기" aria-pressed={!inRows} onClick={() => setInRows(false)} className="grid size-11 place-items-center not-aria-pressed:opacity-40 hover:opacity-100 lg:size-10"><Icon name="dots" className="size-[17px]" /></button>
            <button type="button" aria-label="목록으로 보기" aria-pressed={inRows} onClick={() => setInRows(true)} className="grid size-11 place-items-center not-aria-pressed:opacity-40 hover:opacity-100 lg:size-10"><AlignJustify size={20} strokeWidth={1.8} /></button>
          </span>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-4 pt-2.5 [scrollbar-color:#17130f40_transparent] [scrollbar-width:thin] lg:pl-5 lg:pr-3">
          <ul className={`grid ${inRows ? "grid-cols-1 gap-4" : "grid-cols-4 gap-x-2.5 gap-y-3.5 lg:grid-cols-2 lg:gap-x-3.5 lg:gap-y-4.5"}`}>
            {tab === "book" ? <>{savedLooks.map(({ id, name, photo, count, href }) => <Cell key={id} photo={photo} name={name} note={`옷 ${count}벌`} inRows={inRows} showsName onPress={() => router.push(href)} />)}{lookbooks.map(({ id, name, count, photo }) => <Cell key={id} photo={photo} name={name} note={`옷 ${count}벌`} inRows={inRows} showsName onPress={() => router.push(outfitPage(id))} />)}</>
              : inSimilar ? <>
                <Cell photo={asked.cover} name={asked.pieces[0].name} note={won(asked.pieces[0].price)} isWorn={asked.id === worn.id} isPicked={asked.id === worn.id} inRows={inRows} onPress={() => { if (asked.id !== worn.id) onWear(asked.id); }} />
                {similarItems.map(({ id, name, price, photo }) => <Cell key={id} photo={photo} name={name} note={won(price)} inRows={inRows} onPress={() => tellUnready(`${name} 입어보기는`)}><HeartButton name={name} wished={wishes.includes(id)} onPress={() => pressSampleWish(id)} className={`size-7.5 shadow-[0_2px_8px_#0000001a] ${inRows ? "right-2 top-5.5" : "-right-1 -top-1 lg:right-1 lg:top-1"}`} /></Cell>)}
              </>
              : shown.map((item) => <Cell key={item.id} photo={item.photo} name={item.name} isWorn={item.isWorn} isPicked={item.isPicked} inRows={inRows} onPress={() => wear(item)} />)}
          </ul>
          {!tab || tab === "book" || tab === "similar" || shown.length > 0 ? null : <p className="py-6 text-center text-[#48433e]">여기에는 아직 옷이 없어요</p>}
          <p className="mt-7 text-[15px] leading-normal text-[#48433e]">새로 만드는 중인 화면이에요. 옷과 사람, 추천 사이즈는 예시예요.</p>
        </div>
      </div>

      <Choices worn={worn} size={size} isShort={isShort} isInBag={isInBag} onShort={() => setIsShort(!isShort)} onWear={onWear} onSize={onSize} onBag={onBag} />
    </aside>
  );
}

/** 고른 옷의 색과 사이즈. 휴대폰은 늘 화면 아래에 붙어 있다. isShort면 웹에서 이름과 가격만 남는다. */
function Choices({ worn, size, isShort, isInBag, onShort, onWear, onSize, onBag }: { worn: ClosetLook; size: string; isShort: boolean; isInBag: boolean; onShort: () => void; onWear: ListProps["onWear"]; onSize: (size: string) => void; onBag: () => void }) {
  const [{ name, price, color, size: best }] = worn.pieces;
  const long = isShort ? "lg:hidden" : "";
  return (
    <section aria-label="고른 옷" className="relative grid shrink-0 grid-cols-2 gap-x-2 items-center border-t border-ink/12 px-5 pb-[env(safe-area-inset-bottom)] lg:block lg:pb-5">
      <button type="button" aria-label="고른 옷 정보" aria-expanded={!isShort} onClick={onShort} className="mx-auto mb-1 hidden h-5.5 w-13 place-items-center rounded-full bg-(--milk) hover:bg-white lg:grid"><ChevronDown size={20} strokeWidth={1.8} className={isShort ? "rotate-180" : ""} /></button>
      <p className={`text-[#48433e] max-lg:hidden ${long}`}>{worn.brand}</p>
      <div className="col-span-2 row-start-2 h-[66px] border-t border-ink/12 pr-36 pt-2.5 leading-[1.4] lg:flex lg:h-auto lg:items-baseline lg:justify-between lg:gap-2 lg:border-0 lg:p-0"><h2 className="truncate font-semibold tracking-[-0.03em] lg:text-[22px] lg:tracking-[-0.045em]">{name}</h2><b className="block whitespace-nowrap text-lg tracking-[-0.03em] lg:font-semibold">{won(price)}</b></div>
      <div className={`flex min-w-0 items-center lg:mt-2.5 lg:items-start ${long}`}>
        <span className="w-13 shrink-0 text-[#48433e] max-lg:hidden lg:leading-10">색상</span>
        <div role="group" aria-label="색상" className="no-bar -ml-1 flex gap-3.5 overflow-x-auto overscroll-x-contain px-2 py-2 lg:ml-0 lg:flex-wrap lg:gap-3 lg:overflow-visible lg:py-1 lg:pl-[3px] lg:pr-0">
          {worn.colors.map(({ name: other, photo, code, look }) => <button key={other} type="button" aria-label={other} title={other} aria-pressed={other === color} onClick={() => { if (other === color) return; if (look) onWear(look, true); else tellUnready("다른 색으로 입은 모습은"); }} className="relative size-7 shrink-0 rounded-full shadow-[inset_0_0_0_1px_#17130f33] outline-offset-3 after:absolute after:-inset-2 after:content-[''] aria-pressed:outline-[2.5px] aria-pressed:outline-ink lg:size-8.5" style={{ background: code }}>{photo && <img src={photo} alt="" className="size-full rounded-full object-cover" />}</button>)}
        </div>
      </div>
      <div className={`flex h-[62px] items-center lg:mt-2.5 lg:h-auto ${long}`}>
        <span className="w-13 shrink-0 text-[#48433e] max-lg:hidden">사이즈</span>
        <div role="group" aria-label="사이즈" className="closet-tape flex h-13 w-full gap-1 rounded-[14px] px-1 pb-1 pt-[11px] lg:-mr-5 lg:h-14.5 lg:w-auto lg:flex-1 lg:gap-[5px] lg:rounded-r-none lg:pb-1.5 lg:pl-2.5 lg:pr-1.5 lg:pt-4">
          {closetSizes.map((name) => <button key={name} type="button" aria-pressed={name === size} onClick={() => onSize(name)} className={`flex items-center justify-center gap-1 whitespace-nowrap rounded-full bg-[#fffbe9] text-[17px] font-semibold leading-none shadow-[0_1px_4px_#0000002e] aria-pressed:bg-ink aria-pressed:text-sun lg:text-[19px] ${name === best ? "flex-[1.8]" : "flex-1"}`}>{name}{name === best && <small className="text-[15px]">추천</small>}</button>)}
        </div>
      </div>
      <button type="button" onClick={onBag} className={`closet-buy absolute bottom-[calc(9px+env(safe-area-inset-bottom))] right-5 h-12.5 w-33 rounded-full font-bold lg:static lg:mt-3.5 lg:h-14 lg:w-full lg:text-[19px] ${long}`}>{isInBag ? "담았어요" : "장바구니 담기"}</button>
    </section>
  );
}
