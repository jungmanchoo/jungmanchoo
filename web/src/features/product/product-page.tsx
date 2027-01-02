"use client";
import { Check, ChevronRight, Rotate3d, Star } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState, ViewTransition } from "react";
import type { Garment, Product, ProductColor, Size } from "@/features/catalog/catalog-types";
import { findProduct } from "@/features/catalog/products";
import { kindNames } from "@/features/catalog/listing";
import { photoName, PriceLine, ProductRow, WishButton } from "@/features/catalog/product-card";
import { ApiError, api } from "@/api/client";
import type { ProductDetail as Detail } from "@/api/contract";
import { useAddToCart, useCart, useProduct, useProductList, useProductModels, useReviews } from "@/api/queries";
import { forgetOpenedView, openedProduct, type ProductView } from "@/features/catalog/products";
import { sampleProducts } from "@/features/catalog/sample-products";
import { useClerk } from "@/features/clerk/clerk-store";
import { AnsweredQuestions, AskClerk } from "@/features/clerk/product-clerk";
import { BrandBadges } from "@/features/find/brand-badges";
import { bestFit, isShorts, measureFit, type SizeFit, UNKNOWN_FIT } from "@/features/fit/fit-rules";
import { fitReason, problemOf, sizeSubject, sizeVerdict, subject } from "@/features/fit/fit-words";
import { sitAdvice } from "@/features/fit/sit-fit";
import { type AvatarGroup, AvatarView } from "@/features/fit/avatar-view";
import { FittingLink } from "@/features/fit/fitting-link";
import { pairWith } from "@/features/fit/dress-up";
import { type Fitting, isSimilar, useFitting, useLists, waitFor3d } from "@/features/fit/fitting-list";
import { pickScene, rooms } from "@/features/fit/scene";
import { GuessMark } from "@/features/fit/guess-mark";
import { Magnifier } from "@/features/fit/magnifier";
import { Mannequin } from "@/features/fit/mannequin";
import { WornView } from "@/features/fit/worn-view";
import { BoxLoading, LoadFailed, ProductsLoading } from "@/features/shell/loading";
import { useKept, usePlace } from "@/features/shell/place";
import { useMark } from "@/features/shell/life-store";
import { BottomBar } from "@/features/shell/bottom-bar";
import { exampleGuest, type Member, slotOf, useMyName, useShop } from "@/features/shell/shop-store";
import { Button, ButtonLink, Choices, Empty } from "@/features/shell/ui";
import { shows } from "@/features/shell/unready";
import { AgeRow, LiveCount, MoreActions, ReviewList, useReserveDate } from "./extras";
import { ProductPhotos } from "./product-photos";

const columns: Record<Garment["kind"], [string, string][]> = {
  pants: [["waistFlatCm", "허리단면"], ["hipFlatCm", "엉덩이단면"], ["hemFlatCm", "밑단단면"], ["inseamCm", "안쪽 기장"], ["lengthCm", "총장"]],
  skirt: [["waistFlatCm", "허리단면"], ["hipFlatCm", "엉덩이단면"], ["lengthCm", "총장"]],
  top: [["shoulderCm", "어깨너비"], ["chestFlatCm", "가슴단면"], ["sleeveCm", "소매길이"], ["lengthCm", "총장"]],
  outer: [["shoulderCm", "어깨너비"], ["chestFlatCm", "가슴단면"], ["sleeveCm", "소매길이"], ["lengthCm", "총장"]],
  dress: [["shoulderCm", "어깨너비"], ["chestFlatCm", "가슴단면"], ["sleeveCm", "소매길이"], ["lengthCm", "총장"]],
};

export const cmOf = (garment: Garment, key: string) => (garment as unknown as Record<string, number | null>)[key] ?? null;
/** 사이즈표에 보여 줄 칸. 어느 사이즈에도 값이 없는 칸은 뺀다. */
export const knownColumns = ({ kind, sizes }: Product) => columns[kind].filter(([key]) => sizes.some((garment) => cmOf(garment, key) !== null));

function FitLines({ fit }: { fit: SizeFit }) {
  return (
    <dl className="mt-1">
      {fit.lines.map((line) => (
        <div key={line.label} className="flex justify-between gap-2 border-t border-black/10 py-1.5 text-[15px] sm:text-base">
          <dt>{line.label}</dt>
          <dd className={`font-bold ${line.warn ? "text-alert" : ""}`}>{line.text}{line.guessed && <GuessMark />}</dd>
        </div>
      ))}
    </dl>
  );
}

/** 치수를 모르는 사이즈는 입은 모습을 그리지 않는다. 짐작한 그림이 내 몸에 맞춘 것처럼 보이기 때문이다. */
const NoFit = () => <p className="grid h-[clamp(270px,38vw,500px)] place-items-center px-2 text-center text-lg">이 사이즈는 치수를 다 알지 못해서 {UNKNOWN_FIT}.</p>;

const wornHeight = "h-[clamp(270px,38vw,500px)] w-full";

const SizeName = ({ name, picked }: { name: Size; picked: boolean }) => <p className="text-center"><b className={`inline-block rounded-full px-4 text-lg ${picked ? "bg-ink text-white" : "text-stone-600"}`}>{name}</b></p>;

function Compare({ product, wearer, color, pair, size }: { product: Product; wearer: Member; color: ProductColor; pair: Size[]; size: Size | null }) {
  const models = useProductModels(product.id, pair, color.name);
  const [angle, setAngle] = useState(0);
  const partnerId = slotOf(product.kind) === "bottom" ? "knit" : "slacks";
  // 마네킹이 늘 받쳐 입는 기본 옷
  const partner = sampleProducts.find((item) => item.id === partnerId)!;
  const partnerFit = bestFit(wearer.body, partner, wearer.preference);
  const shown = (
    <div data-clerk-avoid className="rounded-2xl bg-[#f1efec] px-4 pb-4 pt-18 sm:px-6">
      <div className="grid grid-cols-2 divide-x-2 divide-dashed divide-stone-400">
        {pair.map((shownSize, index) => {
          const garment = product.sizes.find((item) => item.size === shownSize)!;
          const fit = measureFit(wearer.body, garment, wearer.preference);
          const label = `${product.name} ${shownSize} 사이즈를 입은 모습`;
          return (
            <div key={shownSize} className={`enter ${index ? "pl-4 sm:pl-6" : pair.length > 1 ? "pr-4 sm:pr-6" : ""}`}>
              <SizeName name={shownSize} picked={shownSize === size} />
              <WornView model={models[index]} label={label} className={wornHeight} angle={angle} onTurn={(by) => setAngle((now) => now + by)}
                instead={!fit.known ? <NoFit /> : <Mannequin body={wearer.body} label={label} className={wornHeight}
                  items={[
                    { garment: partnerFit.garment, colorHex: partnerId === "knit" ? "#f4f3f0" : "#8b8d92", detail: partner.detail, hemCutCm: partnerFit.hemCutCm },
                    { garment, colorHex: color.hex, detail: product.detail },
                  ]} />} />
              <FitLines fit={fit} />
            </div>
          );
        })}
      </div>
    </div>
  );
  // 돋보기는 그림을 한 벌 더 그려서 키우므로 3D에는 쓰지 않는다. 끌어서 돌리는 손짓과도 겹친다.
  return models.some((model) => model?.files) ? shown : <Magnifier>{shown}</Magnifier>;
}

/** 준비해 둔 3D 체형이 이 옷을 입은 모습. 3D로 만든 옷이 없으면 몸만 보여 주고, 그렇다고 적는다. */
function AvatarCompare({ product, member, wearer, fitting, pair, size, onPicture }: { product: Product; member: Member | null; wearer: Member; fitting: Fitting; pair: Size[]; size: Size | null; onPicture: () => void }) {
  const group = useRef<AvatarGroup>({ frames: new Set(), turned: null });
  const { body, garment, knownParts } = fitting;
  // 옷장에서 입어 둔 상의나 하의와 함께, 이 손님과 옷에 어울리는 장소에 세운다.
  const lists = useLists().data;
  const { recent, owned, wearing } = useShop();
  const { room } = pickScene([product], [...recent, ...owned.map(({ productId }) => productId)].map((id) => findProduct(id)));
  // 함께 입힌 옷의 3D 파일을 못 불러오면 그 옷 없이 이 상품만 입힌다
  const [isAlone, setIsAlone] = useState(false);
  const pairOf = !isAlone && lists && garment && pairWith(lists, body.id, garment.id, wearing);
  const wearingOf = (size: string) => (!pairOf ? { garment: garment!.id, size } : product.kind === "pants" || product.kind === "skirt" ? { garment: pairOf.garment, size: pairOf.size, lower: { garment: garment!.id, size } } : { garment: garment!.id, size, lower: pairOf });
  // 손님의 몸이 아니라 준비해 둔 몸이므로 누구인지 적는다.
  const who = <p className="mt-1 text-center text-sm text-stone-600"><Rotate3d aria-hidden size={16} className="mr-1 inline align-[-3px]" />{isSimilar(fitting, member) ? `나와 비슷한 체형(키 ${body.heightCm}cm)` : `키 ${body.heightCm}cm 아바타`}</p>;
  const lines = (shownSize: Size) => {
    const fit = measureFit(wearer.body, product.sizes.find((item) => item.size === shownSize)!, wearer.preference);
    if (!fit.known) return <p className="mt-2 text-center">{UNKNOWN_FIT}</p>;
    // 체형을 넣지 않은 손님에게는 아바타의 핏을 보여 준다. 그 몸에 적혀 있지 않은 부위(어깨, 바지 길이, 비어 있는 둘레)는 말하지 않는다.
    return <FitLines fit={member ? fit : { ...fit, lines: fit.lines.filter(({ label }) => knownParts.includes(label) || (label === "길이" && product.kind !== "pants")) }} />;
  };
  return (
    <div data-clerk-avoid className="rounded-2xl bg-[#f1efec] px-4 pb-4 pt-18 sm:px-6">
      {!garment && <>
        <AvatarView bodyId={body.id} wearing={null} label="3D 아바타" group={group} className={wornHeight} />
        {who}
        <div className="my-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl bg-white px-4 py-3"><p className="font-bold">이 옷은 아직 3D로 입혀 볼 수 없어요</p><Button tone="line" onClick={onPicture}>상품 사진 보기</Button></div>
      </>}
      <div className={pair.length > 1 ? "grid grid-cols-2 divide-x-2 divide-dashed divide-stone-400" : ""}>
        {pair.map((shownSize, index) => {
          const file = garment?.sizes.get(shownSize), small = garment?.tooSmall.get(shownSize);
          return (
            <div key={shownSize} className={`enter ${index ? "pl-4 sm:pl-6" : pair.length > 1 ? "pr-4 sm:pr-6" : ""}`}>
              <SizeName name={shownSize} picked={shownSize === size} />
              {garment && (file
                ? <><AvatarView bodyId={body.id} wearing={wearingOf(file)} room={room} onPairFail={pairOf ? () => setIsAlone(true) : undefined} label={`${product.name} ${shownSize} 사이즈를 입은 3D 아바타`} group={group} className={wornHeight} />{who}</>
                : <p className="grid h-[clamp(270px,38vw,500px)] place-items-center px-2 text-center text-lg">{small ? `키 ${body.heightCm}cm 아바타보다 ${subject(small.label)} ${small.cm}cm 작아서 입혀 볼 수 없어요.` : "이 사이즈는 아직 3D로 입혀 볼 수 없어요."}</p>)}
              {lines(shownSize)}
            </div>
          );
        })}
      </div>
      {/* 3D 목록에는 어느 색으로 만들었는지 적혀 있지 않다. 고를 색이 하나뿐이면 헷갈릴 일이 없어서 적지 않는다. */}
      {garment && product.colors.length > 1 && <p className="mt-2 text-center text-sm text-stone-600">아바타의 옷 색은 고른 색과 다를 수 있어요.</p>}
      {pairOf && <p className="mt-2 text-center text-sm text-stone-600">{pairOf.mine ? "옷장에서 입어 둔 옷과 함께 입혔어요." : "어울려 보이게 다른 옷과 함께 입혔어요."} 배경은 이 옷과 최근 본 옷에 맞춰 골랐어요({rooms[room]}).</p>}
      {member && <p className="mt-2 text-center text-sm text-stone-600">핏은 아바타가 아니라 내 치수로 계산했어요.</p>}
    </div>
  );
}

/** 로그인하지 않은 손님에게는 다른 사람의 몸에 입힌 모습과 핏을 보여 주지 않고 로그인을 안내한다. */
function LoginToWear({ onLeave }: { onLeave: () => void }) {
  return (
    <div className="enter grid h-[clamp(420px,56vw,720px)] place-content-center rounded-2xl bg-[#f1efec] px-6 text-center">
      <p className="text-xl font-black">로그인하면 나와 비슷한 체형이 입은 모습을 볼 수 있어요</p>
      <div className="mt-5 flex justify-center gap-2"><ButtonLink href="/join" tone="line" onClick={onLeave}>회원가입</ButtonLink><ButtonLink href="/login" onClick={onLeave}>로그인</ButtonLink></div>
    </div>
  );
}

export function ProductPage({ id }: { id: string }) {
  const { data, error, isPending, refetch } = useProduct(id);
  if (isPending) return <div className="wrap grid gap-12 pt-16 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]"><BoxLoading className="h-[clamp(420px,56vw,720px)]" /><div className="grid content-start gap-4"><BoxLoading className="h-10 w-2/3" /><BoxLoading className="h-10 w-1/3" /><BoxLoading className="h-28" /><BoxLoading className="h-16" /></div></div>;
  if (!data) return <div className="wrap pt-10">{error instanceof ApiError && error.status === 404 ? <Empty title="없는 상품이에요"><ButtonLink href="/">홈으로 가기</ButtonLink></Empty> : <LoadFailed what="상품을" error={error} onRetry={() => void refetch()} />}</div>;
  return <ProductDetail key={id} {...data} />;
}

function Answer({ member, best, product, hasFitting, shown, fitting }: { fitting: Fitting | null | undefined; shown: ProductView; member: Member | null; best: SizeFit; product: Product; /** 비슷한 옷 가운데 이 손님에게 맞는 옷이 있는지 */ hasFitting: boolean }) {
  const setShop = useShop((state) => state.set);
  if (!member) {
    const { heightCm, weightKg } = exampleGuest.info;
    return (
      <div className="rounded-xl bg-sunlight px-5 py-4">
        {shown === "fit" && fitting ? <>
          <p className="text-xl font-black">키 {fitting.body.heightCm}cm 아바타예요</p>
          <p className="mt-1">내 키와 몸무게를 적으면 나와 비슷한 체형으로 바뀌고, 맞는 사이즈를 알려 드려요.</p>
        </> : shown === "fit" && fitting === null ? <>
          <p className="text-xl font-black">마네킹이 입은 모습이에요</p>
          <p className="mt-1">키 {heightCm}cm, 몸무게 {weightKg}kg이에요. 내 키와 몸무게를 적으면 내 몸으로 바뀌어요.</p>
        </> : <p className="text-xl font-black">내 키와 몸무게를 적으면 맞는 사이즈를 알려 드려요</p>}
        <Link href="/join" onClick={() => setShop({ returnTo: `/products/${product.id}` })} className="press mt-1 inline-flex min-h-11 items-center font-bold underline underline-offset-4">{shown === "fit" ? fitting ? "내 체형으로 바꿔 보기" : "내 몸으로 바꿔 보기" : "내 몸에 입혀 보기"}</Link>
      </div>
    );
  }
  const { size } = best.garment;
  const sit = sitAdvice(member.body, product, best.garment, member.preference);
  if (!best.known) return <div className="rounded-xl bg-sunlight px-5 py-4"><p className="text-2xl font-black leading-tight">{UNKNOWN_FIT}</p><p className="mt-1.5">이 옷은 치수를 다 알지 못해요. 사이즈표를 보고 골라 주세요.</p></div>;
  return (
    <div className="rounded-xl bg-sunlight px-5 py-4">
      <p className="text-2xl font-black leading-tight">{best.wearable ? `${member.name} 님은 ${sizeSubject(size)} 맞아요` : `${member.name} 님께 맞는 사이즈가 없어요`}</p>
      <p className="mt-1.5">{best.wearable ? fitReason(best) : `가장 가까운 ${size}도 ${problemOf(best)}.${hasFitting ? " 맞는 비슷한 옷을 아래에 모았어요." : ""}`}</p>
      {sit && <p className="mt-1">{sit}</p>}
    </div>
  );
}

const parts = [["sizes", "사이즈표"], ["reviews", "후기"], ["questions", "질문"]] as const;
type Part = (typeof parts)[number][0];

const showPart = (id: Part) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });

/** 화면 위에 붙어 있다가, 지금 읽는 부분을 진하게 보여 주는 탭 */
function PartTabs({ reviewCount }: { reviewCount: number }) {
  const [now, setNow] = useState<Part>("sizes");
  useEffect(() => {
    const update = () => setNow(parts.findLast(([id]) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) < 140)?.[0] ?? "sizes");
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);
  return (
    <nav aria-label="상품 설명" className="sticky top-0 z-10 grid grid-cols-3 border-b border-stone-300 bg-white">
      {parts.map(([id, label]) => <button key={id} type="button" aria-current={now === id || undefined} onClick={() => showPart(id)} className="min-h-14 border-b-3 border-transparent text-lg text-stone-600 aria-[current]:border-ink aria-[current]:font-bold aria-[current]:text-ink">{label}{id === "reviews" && ` ${reviewCount}`}</button>)}
    </nav>
  );
}

const Fact = ({ label, children }: { label: string; children: ReactNode }) => <div className="flex gap-5 py-2.5"><dt className="w-14 shrink-0 text-stone-600">{label}</dt><dd>{children}</dd></div>;

function ProductDetail({ product, stock, viewerCount, similarBodies }: Detail) {
  const place = usePlace();
  const router = useRouter();
  const { member, personalized, wear, set } = useShop();
  const cart = useCart().data;
  const add = useAddToCart();
  const leftOf = (of: Size | null) => stock.find((item) => item.size === of && item.colorName === colorName)?.left ?? null;
  const myName = useMyName();
  const fitted = useFitting(product, member);
  const avatar = myName ? fitted : null;
  const wearer = member ?? avatar?.guest ?? exampleGuest;
  const best = bestFit(wearer.body, product, wearer.preference);
  const sizes = product.sizes.map((item) => item.size);
  // 맞는다고 확인한 사이즈만 미리 골라 둔다. 체형을 모르거나 맞는 사이즈가 없으면 손님이 직접 고른다.
  const [pickedSize, setPickedSize] = useState<Size | null>(null);
  const size = pickedSize ?? (sizes.length === 1 ? sizes[0] : member && best.wearable ? best.garment.size : null);
  const [askedSize, setAskedSize] = useState(false);
  const sizeBox = useRef<HTMLFieldSetElement>(null);
  // 고르기 전에는 가장 가까운 사이즈를 입은 모습을 보여 준다.
  // 비회원에게는 3D로 만들어 둔 사이즈 가운데 화면의 아바타에게 가장 가까운 것을 보여 준다.
  const isMade = (of: Size) => !avatar?.garment || avatar.garment.sizes.has(of);
  // 회원에게 맞는 사이즈가 없고 가장 가까운 사이즈의 3D도 없으면, 빈칸 대신 3D가 있는 사이즈를 보여 준다.
  const shownSize = size ?? (member && isMade(best.garment.size) ? best : bestFit(wearer.body, { ...product, sizes: product.sizes.filter((item) => isMade(item.size)) }, wearer.preference)).garment.size;
  // 새로 고른 사이즈와 바로 전에 고른 사이즈를 나란히 둔다. 그래서 고르는 단추가 한 줄이어도 아무 두 사이즈나 견줄 수 있다.
  const [lastSize, setLastSize] = useState<Size | null>(null);
  const shownAt = sizes.indexOf(shownSize);
  // 옆에는 3D로 볼 수 있는 사이즈만 둔다.
  const other = [lastSize, sizes[shownAt + 1], sizes[shownAt - 1], ...sizes].find((item) => item && item !== shownSize && isMade(item));
  const pair = sizes.filter((item) => item === shownSize || item === other);
  const [colorName, setColorName] = useState(product.colors[0].name);
  // 카드를 눌러 왔으면 카드에 보이던 그림을 그대로 보여 주고, 다른 길로 왔으면 입은 모습을 먼저 보여 준다.
  // 로그인하지 않았으면 입혀 볼 몸이 없으므로 늘 상품 사진을 먼저 보여 준다.
  const [openedView] = useState<ProductView>(() => openedProduct(product.id)?.view ?? "fit");
  const [pickedView, setShown] = useKept<ProductView | null>(place, "shown", null);
  const shown = pickedView ?? (myName ? openedView : "picture");
  // 뒤로 왔을 때도 같은 그림이 보이게 처음 고른 그림을 적어 둔다.
  useEffect(() => { place.shown ??= shown; forgetOpenedView(); }, []);
  const reviews = useReviews(product.id).data;
  // 후기를 받기 전에는 상품에 적힌 수를 보여 준다.
  const reviewCount = reviews?.length ?? product.reviewCount;
  const reserve = useReserveDate(product);
  const [waiting, markWaiting] = useMark(`restock:${product.id}:${size}:${colorName}`);
  const setWaiting = (value: string) => {
    // 알림은 로그인해야 볼 수 있어서 로그인부터 한다.
    if (!myName) { set({ returnTo: `/products/${product.id}` }); router.push("/login"); return; }
    markWaiting(value);
  };
  useEffect(() => { void api.viewProduct(product.id).catch(() => {}); }, [product.id]);

  const color = product.colors.find((item) => item.name === colorName)!;
  const kind = product.kind;
  const similar = useProductList({ similarTo: product.id, limit: 4, fit: member && personalized ? "first" : undefined });
  const alike = similar.data?.items ?? [];
  const fitting = member && personalized ? alike.filter((item) => bestFit(member.body, item, member.preference).wearable) : [];
  // 이 옷이 안 맞으면 비슷한 옷은 맞는 것만 보여 준다.
  const onlyFitting = !!member && !best.wearable && fitting.length > 0;
  const picked = member && product.sizes.find((item) => item.size === size);
  const pickedFit = picked ? measureFit(member.body, picked, member.preference) : null;
  const misfit = pickedFit?.known && !pickedFit.wearable ? pickedFit : null;
  const stars = reviews?.length ? reviews.reduce((sum, review) => sum + review.stars, 0) / reviews.length : product.starAverage;
  const left = leftOf(size);
  const inCart = add.isSuccess && cart?.some((line) => line.product.id === product.id);
  const isSoldOut = left === 0;

  /** 고른 사이즈와 색을 서버에 알린다. 피팅 서버가 이것을 보고 손님의 몸에 그 옷부터 입힌다. 알리지 못해도 고르는 일은 그대로 된다. */
  const askFitting = (size: Size, colorName: string) => { if (member) { waitFor3d(); void api.tryProduct({ productId: product.id, size, colorName, hemCutCm: 0 }).catch(() => {}); } };
  const pickSize = (next: Size) => {
    useClerk.getState().pickSize(product.id, next);
    askFitting(next, colorName);
    if (next === size) return;
    if (next !== shownSize) setLastSize(shownSize);
    setPickedSize(next);
    setAskedSize(false);
    add.reset();
  };
  const chosen = { productId: product.id, size: shownSize, colorName, hemCutCm: 0 };
  const putInCart = () => {
    if (!size) { setAskedSize(true); sizeBox.current?.scrollIntoView({ behavior: "smooth", block: "center" }); return; }
    add.mutate(chosen, { onSuccess: () => navigator.vibrate?.(10) });
  };
  // 상의를 고르면 겉옷을 벗겨야 고른 옷이 보인다.
  const tryOn = () => { askFitting(shownSize, colorName); const slot = slotOf(kind); wear(slot, chosen); if (slot === "top") wear("outer", null); router.push("/closet"); };
  const startJoin = () => { set({ returnTo: `/products/${product.id}` }); router.push("/join"); };

  // 살 수 있고 몸에 맞으면 담기를 진하게 보여 준다. 입어 보기는 늘 파란색이다.
  const canBuy = !isSoldOut && !misfit;
  // 넓은 화면에서는 오른쪽 칸에, 휴대폰에서는 화면 아래에 같은 단추를 둔다.
  const actions = (
    <>
      {inCart
        ? <ButtonLink href="/cart" tone="yellow" className="pop flex-1 whitespace-nowrap !px-3">장바구니 보기</ButtonLink>
        : isSoldOut && !shows.alerts ? <Button disabled className="flex-1 whitespace-nowrap !px-3">품절</Button>
        : isSoldOut ? <Button tone="yellow" aria-pressed={!!waiting} onClick={() => setWaiting(waiting ? "" : "yes")} className="flex-1 whitespace-nowrap !px-3">{waiting ? <><Check size={20} />알림 신청 완료</> : "재입고 알림 신청"}</Button>
        : <Button tone={canBuy ? "dark" : "line"} disabled={add.isPending} onClick={putInCart} className="flex-1 whitespace-nowrap !px-3">{misfit ? "그래도 담기" : reserve ? "예약해서 담기" : "장바구니에 담기"}</Button>}
      {member
        ? <Button tone="wear" onClick={tryOn} className="flex-1 !px-3 leading-tight"><span className="whitespace-nowrap">가상 피팅룸 가기</span></Button>
        : <Button tone="wear" onClick={startJoin} className="flex-1 whitespace-nowrap !px-3">내 몸에 입혀 보기</Button>}
    </>
  );

  return (
    <div className="wrap pt-3 lg:pt-5">
      <nav aria-label="지금 위치" className="mb-2 flex items-center gap-1 text-[15px] text-stone-600">
        <Link href="/" className="inline-flex min-h-11 items-center hover:underline">홈</Link><ChevronRight size={15} />
        <Link href={`/list/${kind}`} className="inline-flex min-h-11 items-center hover:underline">{kindNames[kind]}</Link><ChevronRight size={15} className="lg:hidden" /><span className="truncate lg:hidden">{product.brand} {product.name}</span>
      </nav>
      <div className="grid items-start gap-x-12 gap-y-7 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr]">
        <ViewTransition name={shown === "fit" ? `detail-${photoName(product.id)}` : undefined} share="product-photo" default="none">
          <div className="relative min-w-0">
            <div className="absolute inset-x-4 top-4 z-1 flex justify-center">
              <Choices hideLegend legend="보기" value={shown} onChange={setShown} options={[{ value: "fit", label: "입은 모습" }, { value: "picture", label: "상품 사진" }]} />
            </div>
            {shown === "picture"
              ? <ProductPhotos product={product} color={color} onWear={() => setShown("fit")} />
              : !myName ? <LoginToWear onLeave={() => set({ returnTo: `/products/${product.id}` })} />
              : avatar === undefined ? <BoxLoading className="h-[clamp(420px,56vw,720px)]" />
              : avatar ? <AvatarCompare product={product} member={member} wearer={wearer} fitting={avatar} size={size} pair={pair} onPicture={() => setShown("picture")} />
              : <Compare product={product} wearer={wearer} color={color} size={size} pair={pair} />}
          </div>
        </ViewTransition>

        {/* 휴대폰에서는 사이즈를 바꾸며 입은 모습을 볼 수 있게 사이즈 단추를 그림 바로 아래로 올린다. */}
        <div className="flex min-w-0 flex-col lg:sticky lg:top-5 lg:col-start-2 lg:row-span-2 lg:row-start-1">
          <div className="flex items-center justify-between gap-3"><Link href={`/brand/${encodeURIComponent(product.brand)}`} className="press inline-flex min-h-11 items-center gap-0.5 text-lg text-stone-600">{product.brand}<ChevronRight size={17} /></Link><WishButton product={product} className="-mr-2" /></div>
          <div className="mb-2"><BrandBadges brand={product.brand} /></div>
          <h1 className="text-[28px] font-black leading-tight tracking-tight">{product.name}</h1>
          <div className="mt-1 flex flex-wrap items-center justify-between gap-x-4">
            <PriceLine product={product} big />
            <button type="button" onClick={() => showPart("reviews")} className="inline-flex min-h-11 items-center gap-1.5 rounded-lg underline-offset-4 hover:underline">
              {reviewCount > 0 ? <><Star size={18} className="fill-sun" /> {stars !== null && <b>{stars.toFixed(1)}</b>} 후기 {reviewCount}개</> : "아직 후기가 없어요"}
            </button>
          </div>
          <LiveCount key={String(viewerCount === null)} product={product} viewerCount={viewerCount} left={left} size={shownSize} />
          <div className="mt-4"><Answer member={member} best={best} product={product} hasFitting={onlyFitting} shown={myName ? shown : "picture"} fitting={avatar} /></div>
          {avatar && <FittingLink product={product} size={shownSize} colorName={colorName} fitting={avatar} />}
          <fieldset ref={sizeBox} className="max-lg:order-first max-lg:mb-5 lg:mt-5">
            <legend className="mb-2 font-bold">사이즈</legend>
            <div className="grid gap-1.5 sm:gap-2" style={{ gridTemplateColumns: `repeat(${Math.min(5, sizes.length)}, minmax(0, 1fr))` }}>
              {product.sizes.map((garment) => {
                // 체형을 모르면 마네킹에게 맞는 사이즈를 손님에게 맞는 것처럼 적지 않는다.
                const note = leftOf(garment.size) === 0 ? "품절" : member && sizeVerdict(measureFit(member.body, garment, member.preference), best);
                return (
                  <button key={garment.size} type="button" data-clerk={`size:${garment.size}`} aria-pressed={size === garment.size} onClick={() => pickSize(garment.size)}
                    className="min-h-16 rounded-xl border-2 border-stone-300 px-1 py-1.5 leading-tight hover:border-ink aria-pressed:border-ink aria-pressed:bg-ink aria-pressed:text-white">
                    <b className="block text-lg">{garment.size}</b>{note && <span className="text-[15px]">{note}</span>}
                  </button>
                );
              })}
            </div>
            {askedSize && <p role="alert" className="mt-2 font-bold text-alert">사이즈를 골라 주세요.</p>}
            {misfit && <p role="status" className="mt-2 font-bold text-alert">{size} 사이즈는 {problemOf(misfit)}.{best.wearable && <button type="button" onClick={() => pickSize(best.garment.size)} className="ml-2 min-h-11 text-ink underline underline-offset-4">{best.garment.size} 고르기</button>}</p>}
          </fieldset>
          <div className="mt-5" data-clerk={`color:${colorName}`}><Choices legend="색" value={colorName} onChange={(value) => { setColorName(value); if (size) askFitting(size, value); add.reset(); }} options={product.colors.map(({ name }) => ({ value: name, label: name }))} /></div>
          {add.error && <p role="alert" className="mt-4 rounded-xl border-2 border-alert px-4 py-3 font-bold">담지 못했어요. {add.error.message}</p>}
          <div className="mt-6 flex gap-2 max-lg:hidden">{actions}</div>
          <MoreActions product={product} />
          <dl className="mt-4 border-t border-stone-300 pt-2">
            {product.note && <Fact label="설명">{product.note}</Fact>}
            {product.fabric && <Fact label="소재">{product.fabric}</Fact>}
            {kind === "pants" && !product.sizes.some(isShorts) && <Fact label="밑단">옷장에서 입어 보며 6cm까지 줄일 수 있어요.</Fact>}
          </dl>
        </div>

        <div className="min-w-0">
          <PartTabs reviewCount={reviewCount} />
          <section id="sizes" className="scroll-mt-16 pt-8">
            <h2 className="text-2xl font-black">사이즈표 <span className="text-base font-medium text-stone-600">단위 cm{product.sizes.some(({ estimated }) => knownColumns(product).some(([key]) => estimated.includes(key))) && ", '약'은 추정한 치수"}</span></h2>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[420px] border-collapse text-center tabular-nums">
                <thead><tr className="border-y-2 border-ink"><th scope="col" className="py-3">사이즈</th>{knownColumns(product).map(([key, label]) => <th key={key} scope="col" className="py-3">{label}</th>)}</tr></thead>
                <tbody>
                  {product.sizes.map((garment) => (
                    <tr key={garment.size} className={`border-b border-stone-200 ${garment.size === size ? "bg-sunlight font-bold" : ""}`}>
                      <th scope="row" className="py-2.5">{garment.size}</th>
                      {knownColumns(product).map(([key]) => <td key={key}>{cmOf(garment, key) === null ? "모름" : `${garment.estimated.includes(key) ? "약 " : ""}${cmOf(garment, key)}`}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
          <section id="reviews" className="scroll-mt-16 pt-14">
            <ReviewList product={product} similarBodies={similarBodies} member={member} />
          </section>
          <section id="questions" className="scroll-mt-16 pt-14">
            <h2 className="text-2xl font-black">질문</h2>
            <AskClerk kind={product.kind} />
            {shows.askSeller && <AnsweredQuestions product={product} />}
          </section>
        </div>
      </div>

      <section className="mt-16">
        <div className="mb-5 flex items-baseline justify-between gap-4"><h2 className="text-2xl font-black">{onlyFitting ? "내 몸에 맞는 비슷한 옷" : "비슷한 옷"}</h2><Link href={`/list/${kind}`} className="press inline-flex min-h-11 items-center font-bold underline underline-offset-4">{kindNames[kind]} 모두 보기</Link></div>
        {similar.isPending ? <ProductsLoading /> : <ProductRow products={onlyFitting ? fitting : alike} />}
      </section>
      <AgeRow product={product} member={member} />
      <BottomBar>{actions}</BottomBar>
    </div>
  );
}
