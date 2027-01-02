"use client";
import { ArrowLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { ApiError, api } from "@/api/client";
import type { ProductDetail } from "@/api/contract";
import { useAddToCart, useProduct, useProductList, useReviews } from "@/api/queries";
import type { Product } from "@/features/catalog/catalog-types";
import { ProductPicture, useWishPress } from "@/features/catalog/product-card";
import { bestFit, measureFit, type SizeFit, UNKNOWN_FIT, UNKNOWN_PART } from "@/features/fit/fit-rules";
import { fitReason, problemOf } from "@/features/fit/fit-words";
import { GuessMark } from "@/features/fit/guess-mark";
import { useReserveDate } from "@/features/product/extras";
import { cmOf, knownColumns } from "@/features/product/product-page";
import { BoxLoading, LoadFailed } from "@/features/shell/loading";
import { usePlace } from "@/features/shell/place";
import { useShop } from "@/features/shell/shop-store";
import { Sheet } from "@/features/shell/ui";
import { chipStyle, ColorDots, headStyle, rowStyle, SizeButtons } from "./chat-product";
import { useBuyNow } from "./buy-now";
import { openChat } from "./chat-store";
import { tellUnready } from "./notice";
import { HeartButton, lastListHref, Photo, Price, ProductLink } from "./product-card";
import { backdrops, needsBody } from "./sample-chat";
import { photo } from "./sample-home";
import { backIfLast, TopBar } from "./shell";

export const pageStyle = "px-4 pb-45 pt-4 lg:px-10 lg:pb-30 lg:pt-6.5";
export const columnsStyle = "lg:grid lg:grid-cols-2 lg:gap-x-11";
export const titleStyle = "text-[21px] font-bold leading-[1.38] tracking-[-0.03em] lg:text-[26px]";
export const smallTitle = "mb-2 font-bold lg:text-[17px]";
export const sectionStyle = "scroll-mt-32 pt-8.5 lg:scroll-mt-18 lg:pt-11";

/** 새 디자인의 상품 상세. 명세는 docs/specs/web-v2.md의 "상품 상세" */
export function ProductPage({ id }: { id: string }) {
  const { data, error, isPending, refetch } = useProduct(id);
  return (
    <>
      <TopBar title="상품 상세" backTo="/v2" toLast />
      {data ? <Detail key={id} {...data} /> : (
        <div className={pageStyle}>
          {isPending ? <div className={columnsStyle}><BoxLoading className="h-[340px] lg:h-[660px]" /><BoxLoading className="h-64 max-lg:mt-5" /></div>
            : error instanceof ApiError && error.status === 404 ? <div className="py-20 text-center"><p className="text-xl font-bold">없는 상품이에요</p><Link href="/v2" className="press mt-5 inline-flex h-14 items-center rounded-[10px] bg-ink px-6.5 font-bold text-white">홈으로 가기</Link></div>
            : <LoadFailed what="상품을" error={error} onRetry={() => void refetch()} />}
        </div>
      )}
    </>
  );
}

function Picture({ product }: { product: Product }) {
  const { wornUrl, imageUrls } = product;
  const others = imageUrls.filter((url) => url !== wornUrl);
  const views = [
    ...(wornUrl ? [{ name: "모델 착용", urls: [wornUrl] }] : []),
    ...(others.length > 0 || !wornUrl ? [{ name: "상품만", urls: others }] : []),
  ];
  const [shown, setShown] = useState(0);
  const { wished, press } = useWishPress(product);
  const button = "h-11 flex-1 whitespace-nowrap rounded-[10px] text-[15px] font-bold hover:bg-ink/6 aria-pressed:bg-ink aria-pressed:text-white lg:text-base";
  return (
    <div className="relative h-[340px] overflow-hidden bg-[#f2f2f2] lg:h-[660px]">
      <ProductPicture key={shown} product={{ ...product, imageUrls: views[shown].urls }} className="enter size-full object-cover!" />
      <HeartButton name={product.name} wished={wished} onPress={press} className="right-3 top-3 size-[38px] shadow-[0_2px_8px_#0000001a] lg:right-4 lg:top-4 lg:size-[42px]" />
      <div role="group" aria-label="사진 고르기" className="absolute inset-x-2.5 bottom-2.5 flex gap-1 rounded-[14px] bg-white/90 p-[5px] shadow-[0_10px_28px_#00000033] backdrop-blur-xl lg:inset-x-4.5 lg:bottom-4.5">
        {/* 임시: 지금 상품 화면의 3D를 옮기면 바꾼다. */}
        <button type="button" onClick={() => tellUnready("3D 아바타는")} className={button}>3D 아바타</button>
        {views.map(({ name }, index) => <button key={name} type="button" aria-pressed={shown === index} onClick={() => setShown(index)} className={button}>{name}</button>)}
      </div>
    </div>
  );
}

/** 사이즈 단추 아래의 한 줄. best가 없으면 추천하지 않는 손님이다. */
function FitNote({ best, picked, hasBody }: { best: SizeFit | null; picked: SizeFit | null; hasBody: boolean }) {
  const setShop = useShop((state) => state.set);
  if (!hasBody) return <Link href="/join" onClick={() => setShop({ returnTo: window.location.pathname })} className="underline-offset-4 hover:underline">{needsBody}</Link>;
  if (!best) return "맞춤 추천을 꺼 두어서 사이즈를 추천하지 않아요";
  const fit = picked ?? best;
  if (!fit.known) return `${UNKNOWN_FIT}. 사이즈표를 보고 골라주세요`;
  if (!fit.wearable) return best.wearable ? `${fit.garment.size} 사이즈는 ${problemOf(fit)}` : `맞는 사이즈가 없어요. ${fit.garment.size} 사이즈는 ${problemOf(fit)}`;
  const line = fit.lines.find(({ text }) => text !== UNKNOWN_PART);
  return <>{fit.garment.size}{fit.garment.size === best.garment.size && " 추천"}{line && <>, {line.label} {line.text}{line.guessed && <GuessMark />}</>}</>;
}

const Row = ({ name, children }: { name: string; children: ReactNode }) => <tr className={`${rowStyle} lg:h-14`}><th scope="row" className={`w-[26%] py-3 align-top lg:py-4 ${headStyle}`}>{name}</th><td className="py-3 align-top wrap-anywhere lg:py-4">{children}</td></tr>;

function SizeTable({ product, marked }: { product: Product; marked?: string }) {
  const mark = (size: string) => (size === marked ? "bg-[#f2f2f2] font-bold" : "");
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-center tabular-nums">
        <thead><tr className={`${rowStyle} lg:h-14`}><th scope="col" className={headStyle}>cm</th>{product.sizes.map(({ size }) => <th key={size} scope="col" className={`min-w-13 px-1 lg:w-[16%] ${mark(size)}`}>{size}</th>)}</tr></thead>
        <tbody>{knownColumns(product).map(([key, label]) => (
          <tr key={key} className={`${rowStyle} lg:h-14`}><th scope="row" className={`whitespace-nowrap pr-2 ${headStyle}`}>{label}</th>
            {product.sizes.map((garment) => <td key={garment.size} className={`px-1 ${mark(garment.size)}`}>{cmOf(garment, key) === null ? "모름" : `${garment.estimated.includes(key) ? "약 " : ""}${cmOf(garment, key)}`}</td>)}</tr>
        ))}</tbody>
      </table>
    </div>
  );
}

const FIRST_REVIEWS = 6;

function Reviews({ productId, heightCm }: { productId: string; /** 추천을 받는 손님의 키 */ heightCm?: number }) {
  const { data, error, refetch } = useReviews(productId);
  const [showsAll, setShowsAll] = useState(false);
  if (!data) return error ? <LoadFailed what="리뷰를" error={error} onRetry={() => void refetch()} /> : <BoxLoading className="h-28" />;
  if (data.length === 0) return <p className="text-[#5c5650]">아직 리뷰가 없어요</p>;
  const gap = (height: number | null) => (height === null ? Infinity : Math.abs(height - heightCm!));
  const sorted = heightCm === undefined ? data : data.toSorted((a, b) => (gap(a.heightCm) === gap(b.heightCm) ? 0 : gap(a.heightCm) - gap(b.heightCm)));
  return (
    <>
      <p className="mb-4 text-[15px] text-[#5c5650] lg:text-base">{heightCm === undefined ? "최근 리뷰부터 보여드려요" : "나와 키가 비슷한 사람의 리뷰를 먼저 보여드려요"}</p>
      <ul className="grid gap-3 lg:grid-cols-3">
        {/* 연습 서버는 이름이 같은 두 사람의 후기에 같은 번호를 준다. */}
        {sorted.slice(0, showsAll ? undefined : FIRST_REVIEWS).map((review) => (
          <li key={review.id + review.text} className="rounded-[10px] border border-ink/20 px-4.5 pb-5 pt-4.5"><p className="mb-1.5 text-[15px] text-[#5c5650]">{review.heightCm !== null && `${review.heightCm}cm · `}{review.size}</p><p className="whitespace-pre-line wrap-anywhere">{review.text}</p></li>
        ))}
      </ul>
      {!showsAll && data.length > FIRST_REVIEWS && <button type="button" onClick={() => setShowsAll(true)} className="mt-3 h-14 w-full rounded-[10px] border border-ink font-bold hover:bg-ink/6">리뷰 {data.length}개 모두 보기</button>}
    </>
  );
}

/** 임시: 코디는 피그마의 예시다. 룩로그를 서버에 이으면 이 옷이 들어간 룩으로 바꾼다. 룩로그의 룩도 예시라서, 예시 옷(sampleId)일 때만 그 옷을 입은 룩으로 좁힌다. */
export function Lookbook({ sampleId }: { sampleId?: string }) {
  const href = sampleId ? `/v2/looklog?item=${sampleId}` : "/v2/looklog";
  return (
    <section id="lookbook" className={sectionStyle}>
      <div className="mb-1 flex items-center justify-between gap-3">
        <h2 className={titleStyle}>룩북</h2>
        <Link href={href} className="press -my-2 flex min-h-11 shrink-0 items-center gap-1 text-[15px] font-bold lg:text-base">룩 더 보기<ChevronRight size={18} strokeWidth={2.2} /></Link>
      </div>
      <p className="mb-4 text-[15px] text-[#5c5650] lg:text-base">예시예요. 이 옷이 들어간 코디를 보여드릴 자리예요</p>
      <Link href={href} className="press-card relative block w-60 bg-[#bfe2f7] text-left lg:w-[268px]">
        <span className="block h-[230px] overflow-hidden lg:h-[302px]" style={{ background: backdrops.sky }}><img src={photo("hero-right")} alt="" className="mx-auto mt-[8%] h-[112%] max-w-none" /></span>
        <span className="absolute left-3.5 top-3.5 rounded-md bg-white px-3 py-1.5 text-[15px] font-bold">룩로그</span>
        <span className="block px-6 pb-5.5 pt-4.5"><b className="block text-lg leading-snug tracking-[-0.03em] lg:text-xl">포근한 니트 데일리룩</b>손님의 코디</span>
      </Link>
    </section>
  );
}

/** 임시: 지금 답할 수 있는 질문만 둔다. 껄룩이 서버를 이으면 피그마의 나머지(도착, 교환, 재입고, 세탁)를 더한다. */
const questions = ["내 체형에 잘 맞을까?"];

function Others({ title, products }: { title: string; products: Product[] }) {
  if (products.length === 0) return null;
  return (
    <section className="mt-8.5">
      <h2 className="mb-4 text-lg font-bold tracking-[-0.03em] lg:text-xl">{title}</h2>
      <ul className="grid grid-cols-3 gap-[9px] lg:gap-3">{products.map((product) => <li key={product.id} className="min-w-0"><ProductLink product={product} className="block text-[15px] lg:text-base"><Photo product={product} className="mb-2 aspect-[5/6]" /><span className="block truncate font-medium">{product.name}</span><b className="block"><Price product={product} /></b></ProductLink></li>)}</ul>
    </section>
  );
}

const parts = [["info", "정보"], ["reviews", "리뷰"], ["lookbook", "룩북"], ["questions", "문의"]] as const;
type Part = (typeof parts)[number][0];

/** 위에 붙어 있다가 지금 읽는 부분을 진하게 보여 준다. */
export function PartTabs({ reviewCount }: { reviewCount: number }) {
  const [now, setNow] = useState<Part>("info");
  useEffect(() => {
    const update = () => {
      // 화면 끝까지 내리면 마지막 부분이 위까지 올라오지 못한다.
      const isEnd = window.scrollY > 0 && window.scrollY + window.innerHeight > document.documentElement.scrollHeight - 2;
      setNow(isEnd ? "questions" : parts.findLast(([id]) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) < 160)?.[0] ?? "info");
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);
  return (
    <nav aria-label="상품 설명" className="sticky top-14 z-10 -mx-4 mt-7.5 grid grid-cols-4 border-b border-ink/12 bg-white px-4 lg:top-0 lg:mx-0 lg:mt-14 lg:px-0">
      {parts.map(([id, name]) => <button key={id} type="button" aria-current={now === id || undefined} onClick={() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" })} className="h-14 text-[#5c5650] hover:text-ink aria-[current]:font-bold aria-[current]:text-ink aria-[current]:shadow-[inset_0_-4px_var(--color-ink)] lg:h-15 lg:text-[17px]">{name}{id === "reviews" && ` ${reviewCount}`}</button>)}
    </nav>
  );
}

/** 휴대폰의 사이즈 고르는 창. 열린 것을 주소에 적어, 브라우저의 뒤로 가기로 창만 닫힌다. */
function useSizeSheet() {
  const isOpen = useSearchParams().has("size");
  // 뒤로 가는 동안 닫기를 또 눌러도 상품 화면에서 나가지 않게 한다.
  const isClosing = useRef(false);
  useEffect(() => { isClosing.current = false; }, [isOpen]);
  // 보던 자리의 이름표(place.tsx)는 이어 준다. 기록을 통째로 넘기면 Next.js가 주소가 바뀐 것을 모른다.
  const placeNow = () => ({ place: window.history.state?.place });
  const address = (on: boolean) => { const url = new URL(window.location.href); if (on) url.searchParams.set("size", ""); else url.searchParams.delete("size"); return url; };
  return {
    isOpen,
    open: () => window.history.pushState({ ...placeNow(), sizeSheet: true }, "", address(true)),
    close: () => {
      if (!isOpen || isClosing.current) return;
      if (window.history.state?.sizeSheet) { isClosing.current = true; window.history.back(); }
      else window.history.replaceState(placeNow(), "", address(false));
    },
  };
}

function Detail({ product, stock }: ProductDetail) {
  usePlace();
  const { member, personalized } = useShop();
  const add = useAddToCart();
  const buy = useBuyNow();
  const reserve = useReserveDate(product);
  const reviews = useReviews(product.id).data;
  const similar = useProductList({ similarTo: product.id, limit: 3, fit: member && personalized ? "first" : undefined }).data?.items ?? [];
  const together = useProductList({ boughtWith: product.id, limit: 3 }).data?.items ?? [];
  useEffect(() => { void api.viewProduct(product.id).catch(() => {}); }, [product.id]);

  // 맞춤 추천을 끈 손님에게는 치수로 추천하지 않는다.
  const advised = personalized ? member : null;
  const best = advised && bestFit(advised.body, product, advised.preference);
  const sizes = product.sizes.map(({ size }) => size);
  const [color, setColor] = useState(product.colors[0].name);
  const [pickedSize, setPickedSize] = useState<string>();
  const size = pickedSize ?? (sizes.length === 1 ? sizes[0] : best?.wearable ? best.garment.size : undefined);
  const garment = product.sizes.find((item) => item.size === size);
  const [asksSize, setAsksSize] = useState(false);
  const sheet = useSizeSheet();

  // 재고를 모르면 품절로 보지 않는다.
  const isSoldOut = (of?: string) => stock.find((item) => item.size === of && item.colorName === color)?.left === 0;
  const notes = Object.fromEntries(sizes.map((item) => [item, isSoldOut(item) ? "품절" : best?.wearable && item === best.garment.size ? "추천" : ""]));
  const choose = (change: () => void) => { change(); add.reset(); buy.reset(); };
  /** 사이즈를 고르고 나서 할 일 */
  const [wants, setWants] = useState<"cart" | "buy">("cart");
  const go = (what: "cart" | "buy") => {
    setWants(what);
    if (!size) {
      if (window.matchMedia("(width >= 64rem)").matches) setAsksSize(true);
      else sheet.open();
      return;
    }
    const item = { productId: product.id, size, colorName: color, hemCutCm: 0 };
    if (what === "buy") buy.mutate(item);
    else add.mutate(item, { onSuccess: () => { sheet.close(); navigator.vibrate?.(10); } });
  };

  const addLabel = isSoldOut(size) ? "품절" : add.isSuccess ? "담았어요" : "장바구니 담기";
  const cannotAdd = isSoldOut(size) || add.isSuccess || add.isPending;
  const cannotBuy = isSoldOut(size) || buy.isPending;
  const failed = buy.error ? <p role="alert" className="mt-3 font-bold text-alert">주문하러 가지 못했어요. {buy.error.message}</p> : add.error && <p role="alert" className="mt-3 font-bold text-alert">담지 못했어요. {add.error.message}</p>;
  const chooser = (
    <>
      <ColorDots colors={product.colors.map(({ name, hex }) => [name, hex])} value={color} onPick={(name) => choose(() => setColor(name))} />
      <SizeButtons sizes={sizes} value={size} onPick={(next) => choose(() => { setPickedSize(next); setAsksSize(false); })} notes={notes}>
        <FitNote hasBody={!!member} best={best} picked={best && garment ? measureFit(advised!.body, garment, advised!.preference) : null} />
      </SizeButtons>
    </>
  );
  // 웹은 사이즈 아래에, 휴대폰은 화면 아래에 같은 단추를 둔다.
  const actions = (
    <>
      <button type="button" disabled={cannotAdd} onClick={() => go("cart")} className="h-13.5 flex-1 rounded-[10px] border border-ink bg-white font-bold hover:bg-[#f2f2f2] disabled:cursor-default lg:h-15 lg:text-[17px]">{addLabel}</button>
      <button type="button" disabled={cannotBuy} onClick={() => go("buy")} className="h-13.5 flex-1 rounded-[10px] bg-[#c94a18] font-bold text-white hover:bg-[#b34114] disabled:cursor-default disabled:opacity-40 lg:h-15 lg:text-[17px]">구매하기</button>
    </>
  );

  return (
    <div className={pageStyle}>
      <Link href={lastListHref()} onNavigate={backIfLast(lastListHref())} className="press -ml-1 mb-3.5 inline-flex h-11 items-center gap-2.5 font-medium max-lg:hidden"><ArrowLeft size={21} />홈으로 돌아가기</Link>
      <div className={columnsStyle}>
        <Picture product={product} />
        <div className="flex min-w-0 flex-col max-lg:mt-5.5 lg:pt-0.5">
          <p className="text-[15px] text-[#5c5650] lg:text-base">{product.brand}</p>
          <div className="lg:flex lg:items-baseline lg:justify-between lg:gap-5">
            <h1 className="text-2xl font-bold leading-[1.4] tracking-[-0.04em] wrap-anywhere lg:text-[32px]">{product.name}</h1>
            <p className="shrink-0 text-xl font-bold leading-[1.4] tracking-[-0.03em] lg:text-2xl"><Price product={product} /></p>
          </div>
          {best?.wearable && <div className="rounded-[10px] bg-[#f2f2f2] px-4.5 py-4.5 max-lg:order-last max-lg:mt-7 lg:mb-2 lg:mt-6.5 lg:px-5.5"><p className="text-[15px] text-[#5c5650]">추천 이유</p><p className="mt-1 text-lg font-bold leading-[1.35] tracking-[-0.035em] lg:text-[19px]">{fitReason(best)}</p></div>}
          <div>
            {chooser}
            <div className="max-lg:hidden">
              {asksSize && <p role="alert" className="mt-4 font-bold">사이즈를 골라주세요</p>}
              {failed}
              <div className={`flex gap-2.5 ${asksSize ? "mt-2.5" : "mt-7"}`}>{actions}</div>
            </div>
          </div>
        </div>
      </div>

      <PartTabs reviewCount={reviews?.length ?? product.reviewCount} />
      <section id="info" className={sectionStyle}>
        <h2 className={`mb-4 ${titleStyle} lg:mb-5`}>정보</h2>
        <div className={columnsStyle}>
          <div className="min-w-0"><h3 className={smallTitle}>사이즈</h3><SizeTable product={product} marked={best?.wearable ? best.garment.size : undefined} /></div>
          {(product.fabric || product.note) && <div className="min-w-0 max-lg:mt-8"><h3 className={smallTitle}>소재</h3><table className="w-full"><tbody>{product.fabric && <Row name="소재">{product.fabric}</Row>}{product.note && <Row name="설명">{product.note}</Row>}</tbody></table></div>}
        </div>
      </section>
      <section id="reviews" className={sectionStyle}><h2 className={`mb-1 ${titleStyle}`}>리뷰 {reviews?.length ?? product.reviewCount}</h2><Reviews productId={product.id} heightCm={advised?.info.heightCm} /></section>
      <Lookbook />
      <section id="questions" className={sectionStyle}>
        <h2 className={`mb-4 ${titleStyle} lg:mb-5`}>문의</h2>
        <div className={columnsStyle}>
          <div><h3 className={`${smallTitle} mb-3.5!`}>누르면 AI가 바로 답해줘요</h3><div className="flex flex-wrap gap-2">{questions.map((text) => <button key={text} type="button" onClick={() => openChat(text)} className={chipStyle}>{text}</button>)}</div></div>
          {/* 임시: 배송비와 교환, 반품의 기준을 팀이 정하면 적는다(docs/api.md의 정하지 않은 것). */}
          <div className="max-lg:mt-8"><h3 className={smallTitle}>배송 · 교환</h3><table className="w-full"><tbody><Row name="배송비">준비 중</Row>{reserve && <Row name="보내는 날">{reserve}</Row>}<Row name="교환 · 반품">준비 중</Row></tbody></table></div>
        </div>
      </section>
      {similar.length + together.length > 0 && <div className={`mt-11 border-t border-ink/12 lg:mt-14 ${columnsStyle}`}><Others title="함께 많이 산 옷" products={together} /><Others title="비슷한 옷" products={similar} /></div>}

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-ink/12 bg-white px-4 pb-[calc(11px+env(safe-area-inset-bottom))] pt-[11px] lg:hidden">
        {!sheet.isOpen && failed}
        <div className="flex gap-2">{actions}</div>
      </div>
      <Sheet title={product.name} open={sheet.isOpen} onClose={sheet.close}
        action={<button type="button" disabled={!size || (wants === "buy" ? cannotBuy : cannotAdd)} onClick={() => go(wants)} className="h-14 w-full rounded-[10px] bg-ink text-[17px] font-bold text-white disabled:cursor-default disabled:opacity-40">{wants === "buy" && !isSoldOut(size) ? "구매하기" : addLabel}</button>}>
        <p className="-mt-3"><Price product={product} /></p>
        {chooser}
        {failed}
      </Sheet>
    </div>
  );
}
