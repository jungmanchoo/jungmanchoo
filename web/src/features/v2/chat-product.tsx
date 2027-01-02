"use client";
import { ArrowLeft, X } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useEffect, useState } from "react";
import { useMyName } from "@/features/shell/shop-store";
import { won } from "@/features/catalog/sample-products";
import { AskBox } from "./ask-box";
import { pressSampleWish, useSampleWishes } from "./chat-store";
import { tellUnready } from "./notice";
import { HeartButton, heartAt, Words } from "./product-card";
import { backdrops, type ChatProduct, colorsOf, fitNotes, goesWith, materialOf, needsBody, type Pick, productOf, productQuestions, reviewsOf, samplePage, similarTo, sizesOf, sizeTableOf } from "./sample-chat";
import { photo } from "./sample-home";

export function SampleHeart({ product: { id, name }, className = heartAt.normal }: { product: ChatProduct; className?: string }) {
  return <HeartButton name={name} wished={useSampleWishes().includes(id)} onPress={() => pressSampleWish(id)} className={className} />;
}

export const chipStyle = "flex min-h-[46px] items-center rounded-full bg-[#f2f2f2] px-4 text-[15px] font-medium hover:bg-[#e6e6e6] lg:text-base";

/** 옆으로만 미는 옷 줄. 위아래로 밀면 대화가 움직인다. 누르면 상품 상세 창이 열린다. */
export const PickRow = ({ picks, openId, onOpen, className = "w-[150px]", hasReason = true }: { picks: Pick[]; openId?: string; onOpen: (id: string) => void; className?: string; hasReason?: boolean }) => (
  <ul className="no-bar -mx-4 flex snap-x scroll-px-4 gap-2.5 overflow-x-auto overflow-y-hidden px-4 lg:-mx-6 lg:scroll-px-6 lg:gap-4 lg:px-6">
    {picks.map(({ id, reason }) => {
      const product = productOf(id);
      return (
        <li key={id} className={`relative shrink-0 snap-start ${className}`}>
          <button type="button" data-pick={id} aria-haspopup="dialog" onClick={() => onOpen(id)} className="press-card block w-full text-left">
            <img src={product.photo} alt="" className={`mb-3 aspect-[5/6] w-full bg-[#f2f2f2] object-cover ${openId === id ? "border-[3px] border-ink p-0.5" : ""}`} />
            {hasReason ? <><Words product={{ ...product, salePercent: 0 }} /><span className="mt-0.5 block text-[15px] leading-[1.35] text-[#5c5650]">{reason}</span></>
              : <><span className="block font-medium leading-[1.4]">{product.name}</span><b className="block">{won(product.salePrice)}</b></>}
          </button>
          <SampleHeart product={product} />
        </li>
      );
    })}
  </ul>
);

const viewNames = ["3D 아바타", "모델 착용", "상품만"];

export function Picture({ product, className = "h-[300px] lg:h-[400px]" }: { product: ChatProduct; className?: string }) {
  const isMember = useMyName() !== null;
  const [chosen, setChosen] = useState<number>();
  // 몸을 모르는 손님에게는 모델이 입은 모습부터 보여 준다.
  const view = chosen ?? (isMember ? 0 : 1);
  const { views } = product;
  const cutout = view === 0 ? views?.avatar : view === 2 ? views?.only : undefined;
  return (
    <div className={`relative overflow-hidden ${className}`} style={{ background: backdrops[product.backdrop ?? "camel"] }}>
      {cutout
        ? <img key={view} src={photo(cutout)} alt={`${product.name} ${viewNames[view]}`} className={`enter absolute left-1/2 max-w-none -translate-x-1/2 drop-shadow-[12px_8px_12px_#00000038] ${view === 0 ? "top-[7%] h-[112%]" : "top-[9%] h-[66%]"}`} />
        : <img key={view} src={view === 1 && views?.model ? photo(views.model) : product.photo} alt={`${product.name} ${viewNames[view]}`} className="enter absolute inset-0 size-full object-cover object-[50%_30%]" />}
      <SampleHeart product={product} className="right-3 top-3 size-[38px] shadow-[0_2px_8px_#0000001a] lg:right-4 lg:top-4 lg:size-[42px]" />
      <div role="group" aria-label="사진 고르기" className="absolute inset-x-2.5 bottom-2.5 flex gap-1 rounded-[14px] bg-white/90 p-[5px] shadow-[0_10px_28px_#00000033] backdrop-blur-xl lg:inset-x-4.5 lg:bottom-4.5">
        {viewNames.map((name, index) => <button key={name} type="button" aria-pressed={view === index} onClick={() => setChosen(index)} className="h-11 flex-1 whitespace-nowrap rounded-[10px] text-[15px] font-bold hover:bg-ink/6 aria-pressed:bg-ink aria-pressed:text-white lg:text-base">{name}</button>)}
      </div>
    </div>
  );
}

export type Choice = { color: string; size?: string };
type ChooserProps = { product: ChatProduct; choice: Choice; onChoose: (choice: Choice) => void };

export const ColorDots = ({ colors, value, onPick }: { colors: [name: string, code: string][]; value: string; onPick: (name: string) => void }) => (
  <div role="group" aria-label="색상" className="mt-4.5 flex flex-wrap items-center gap-3.5 pl-[3px]">
    {colors.map(([name, code]) => <button key={name} type="button" aria-label={name} aria-pressed={value === name} onClick={() => onPick(name)} className="size-8.5 rounded-full shadow-[inset_0_0_0_1px_#17130f40] outline-offset-3 aria-pressed:outline-2 aria-pressed:outline-ink" style={{ background: code }} />)}
    <span className="ml-1 text-[#5c5650]">색상 <b className="text-ink">{value}</b></span>
  </div>
);

/** notes는 사이즈 옆에 적는 말이다. 예: 추천, 품절 */
export const SizeButtons = ({ sizes, value, onPick, notes = {}, children }: { sizes: string[]; value?: string; onPick: (size: string) => void; notes?: Record<string, string>; children: ReactNode }) => (
  <div className="mt-5">
    <p className="text-[15px] text-[#5c5650]">사이즈</p>
    <div role="group" aria-label="사이즈" className={`my-2 grid gap-[7px] lg:gap-2 ${sizes.length === 5 ? "grid-cols-5" : "grid-cols-4"}`}>
      {sizes.map((size) => <button key={size} type="button" aria-pressed={value === size} onClick={() => onPick(size)} className="h-12.5 rounded-[10px] border border-[#8b847c] font-medium leading-tight hover:border-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white lg:h-13.5 lg:text-[17px]">{size}{notes[size] && ` ${notes[size]}`}</button>)}
    </div>
    <div className="text-[#5c5650]">{children}</div>
  </div>
);

export const Colors = ({ product, choice, onChoose }: ChooserProps) => <ColorDots colors={colorsOf(product)} value={choice.color} onPick={(color) => onChoose({ ...choice, color })} />;

export function Sizes({ product: { kind }, choice, onChoose }: ChooserProps) {
  const isMember = useMyName() !== null;
  const sizes = sizesOf(kind);
  return <SizeButtons sizes={sizes} value={choice.size} onPick={(size) => onChoose({ ...choice, size })} notes={isMember && sizes[1] ? { [sizes[1]]: "추천" } : {}}>{isMember ? fitNotes[kind] : needsBody}</SizeButtons>;
}

const titleStyle = "mb-2 text-[17px] font-bold tracking-[-0.03em] lg:text-[19px]";
export const rowStyle = "h-12.5 border-b border-ink/12";
export const headStyle = "text-left font-normal text-[#5c5650]";

export function Facts({ product }: { product: ChatProduct }) {
  const isMember = useMyName() !== null;
  const sizes = sizesOf(product.kind);
  const marked = (index: number) => (isMember && index === 1 ? "bg-[#f2f2f2] font-bold" : "");
  return (
    <>
      <table className="w-full text-center tabular-nums">
        <thead><tr className={rowStyle}><th className={headStyle}>cm</th>{sizes.map((size, index) => <th key={size} className={`w-[16%] ${marked(index)}`}>{size}</th>)}</tr></thead>
        <tbody>{sizeTableOf(product.kind).map(([name, ...values]) => <tr key={name} className={rowStyle}><th className={headStyle}>{name}</th>{values.map((value, index) => <td key={sizes[index]} className={marked(index)}>{value}</td>)}</tr>)}</tbody>
      </table>
      <table className="w-full"><tbody>
        {materialOf(product).map(([name, value]) => <tr key={name} className={rowStyle}><th className={`w-[26%] ${headStyle}`}>{name}</th><td>{typeof value === "string" ? value : value.options.map((option, index) => <span key={option} className={`mr-3 lg:mr-4.5 ${index === value.at ? "bg-[linear-gradient(transparent_calc(100%-9px),var(--color-sun)_0)] font-bold" : "text-[#5c5650]"}`}>{option}</span>)}</td></tr>)}
      </tbody></table>
    </>
  );
}

export const Others = ({ title, ids, onOpen }: { title: string; ids: string[]; onOpen: (id: string) => void }) => ids.length > 0 && (
  <section>
    <h3 className={titleStyle}>{title}</h3>
    <ul className="grid grid-cols-3 gap-[9px] lg:gap-3">{ids.map(productOf).map(({ id, name, photo, salePrice }) => <li key={id}><button type="button" onClick={() => onOpen(id)} className="press-card block w-full text-left text-[15px] lg:text-base"><img src={photo} alt="" className="mb-2 aspect-[5/6] w-full object-cover" /><span className="block font-medium">{name}</span><b>{won(salePrice)}</b></button></li>)}</ul>
  </section>
);

/** 웹은 오른쪽 칸, 휴대폰은 아래에서 올라오는 창이다. */
export const PanelFrame = ({ title, onBack, onClose, children }: { title: string; onBack?: () => void; onClose?: () => void; children: ReactNode }) => (
  <>
    <span aria-hidden className="mx-auto mt-2.5 h-[5px] w-10 shrink-0 rounded-full bg-[#b9b4ae] lg:hidden" />
    <header className="flex shrink-0 items-center gap-1 border-b border-ink/12 py-1.5 pl-2 pr-2 lg:h-17 lg:pl-3 lg:pr-5">
      {onBack && <button type="button" aria-label="뒤로" onClick={onBack} className="grid size-11 place-items-center rounded-full hover:bg-ink/6"><ArrowLeft size={23} /></button>}
      <h2 className="min-w-0 flex-1 truncate px-2.5 text-[17px] font-bold lg:text-lg">{title}</h2>
      {onClose && <button type="button" aria-label="닫기" onClick={onClose} className="grid size-11 place-items-center rounded-full hover:bg-ink/6"><X size={23} /></button>}
    </header>
    {children}
  </>
);

/** 대화 속 상품 상세. 옷이 바뀌면 key로 새로 그린다. */
export function ProductPanel({ product, onBack, onOpen, onAsk }: { product: ChatProduct; onBack: () => void; onOpen: (id: string) => void; onAsk: (text: string) => void }) {
  const isMember = useMyName() !== null;
  const sizes = sizesOf(product.kind);
  const [choice, setChoice] = useState<Choice>({ color: colorsOf(product)[0][0], size: isMember ? sizes[1] ?? sizes[0] : sizes.length === 1 ? sizes[0] : undefined });
  const [needsSize, setNeedsSize] = useState(false);
  // Esc는 맨 위의 사이즈 창만 닫는다.
  useEffect(() => {
    if (!needsSize) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") { event.preventDefault(); setNeedsSize(false); } };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [needsSize]);
  const [part, setPart] = useState(0);
  const chooser = { product, choice, onChoose: setChoice };
  const addToCart = () => { if (!choice.size) { setNeedsSize(true); return; } setNeedsSize(false); tellUnready("장바구니 담기는"); };
  const reviewId = `chat-reviews-${product.id}`, factId = `chat-facts-${product.id}`;
  return (
    <PanelFrame title="상품 상세" onBack={onBack}>
      <div inert={needsSize} onScroll={(event) => { const box = event.currentTarget; setPart(box.querySelector(`#${reviewId}`)!.getBoundingClientRect().top < box.getBoundingClientRect().top + 120 ? 1 : 0); }}
        className="min-h-0 flex-1 space-y-6.5 overflow-y-auto overscroll-contain px-4 pb-7.5 pt-4 lg:px-6 lg:pt-5">
        <div>
          <Picture product={product} />
          <div className="mt-4.5 flex items-center justify-between gap-3.5">
            <div className="min-w-0"><p className="text-[15px] text-[#5c5650]">{product.brand}</p><h3 className="text-[22px] font-bold leading-[1.25] tracking-[-0.03em] lg:text-2xl">{product.name}</h3><b className="text-xl leading-[1.35] tracking-[-0.03em]">{won(product.salePrice)}</b></div>
            <button type="button" onClick={addToCart} className="press h-12 shrink-0 whitespace-nowrap rounded-[10px] bg-ink px-4 font-bold text-white lg:h-13 lg:px-5">장바구니 담기</button>
          </div>
          <Colors {...chooser} />
          <Sizes {...chooser} />
        </div>
        <div className="rounded-[10px] bg-[#f2f2f2] px-5 pb-4.5 pt-4"><p className="text-[15px] text-[#5c5650]">추천 이유</p><p className="text-lg font-bold tracking-[-0.035em] lg:text-[19px]">{product.reason}</p></div>
        <div className="sticky -top-4 z-10 -mx-4 grid grid-cols-2 border-b border-ink/12 bg-white px-4 lg:-top-5 lg:-mx-6 lg:px-6">
          {[["정보", factId], ["리뷰 24", reviewId]].map(([name, id], index) => <button key={id} type="button" aria-current={part === index ? "true" : undefined} onClick={() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" })} className="h-14 text-[#5c5650] hover:text-ink aria-[current]:font-bold aria-[current]:text-ink aria-[current]:shadow-[inset_0_-4px_var(--color-ink)] lg:h-15 lg:text-[17px]">{name}</button>)}
        </div>
        <section id={factId} className="scroll-mt-19"><h3 className={titleStyle}>정보</h3><Facts product={product} /></section>
        <section id={reviewId} className="scroll-mt-19">
          <h3 className={titleStyle}>리뷰 24</h3>
          <p className="-mt-0.5 mb-3 text-[#5c5650]">{isMember ? "나와 체형이 비슷한 사람의 후기를 먼저 보여드려요" : "최근 후기부터 보여드려요"}</p>
          <ul className="space-y-3">{reviewsOf(product.kind).map(({ who, text }) => <li key={who} className="rounded-[10px] border border-ink/20 px-4.5 pb-4.5 pt-4"><p className="mb-1 text-[15px] text-[#5c5650]">{who}</p><p>{text}</p></li>)}</ul>
        </section>
        <section className="lg:hidden"><h3 className={titleStyle}>이 옷에 대해 물어보기</h3><div className="flex flex-wrap gap-2">{productQuestions.slice(0, 3).map((text) => <button key={text} type="button" onClick={() => onAsk(text)} className={chipStyle}>{text}</button>)}</div></section>
        <hr className="border-ink/12" />
        <Others title="세트로 입기 좋은 옷" ids={goesWith(product)} onOpen={onOpen} />
        <Others title="비슷한 옷" ids={similarTo(product)} onOpen={onOpen} />
        <Link href={samplePage(product.id)} className="press flex h-14 w-full items-center justify-center rounded-[10px] border border-ink font-bold hover:bg-ink/6 lg:text-[17px]">상품 페이지에서 모두 보기</Link>
        <p className="text-[15px] text-[#5c5650]">예시 상품이에요. 가격과 치수, 추천 사이즈, 리뷰는 실제 값이 아니에요.</p>
      </div>
      <AskBox label="이 옷에 대해 물어보기" hint="이 옷에 대해 물어보세요" onAsk={onAsk} className="mx-3 mb-3 mt-2.5 h-14 shrink-0 rounded-full border border-ink lg:hidden" />
      {needsSize && <>
        <button type="button" aria-label="닫기" onClick={() => setNeedsSize(false)} className="absolute inset-0 z-10 bg-ink/55" />
        <section role="dialog" aria-label="사이즈 고르기" className="enter absolute inset-x-0 bottom-0 z-10 rounded-t-[22px] bg-white px-4 pb-5 pt-3.5 lg:px-6">
          <div className="flex items-center justify-between"><div><h3 className="text-[19px] font-bold"><span className="lg:hidden">{product.name}</span><span className="max-lg:hidden">사이즈를 골라주세요</span></h3><p className="lg:hidden">{won(product.salePrice)}</p></div><button type="button" autoFocus aria-label="닫기" onClick={() => setNeedsSize(false)} className="-mr-2.5 grid size-11 place-items-center rounded-full hover:bg-ink/6"><X size={23} /></button></div>
          <Colors {...chooser} /><Sizes {...chooser} />
          <button type="button" disabled={!choice.size} onClick={addToCart} className="press mt-4.5 h-14 w-full rounded-[10px] bg-ink text-[17px] font-bold text-white disabled:cursor-default disabled:opacity-40">장바구니 담기</button>
        </section>
      </>}
    </PanelFrame>
  );
}
