"use client";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import Link from "next/link";
import { Fragment, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useProductList } from "@/api/queries";
import { SERVER } from "@/api/server";
import type { Product } from "@/features/catalog/catalog-types";
import { ProductPicture } from "@/features/catalog/product-card";
import { isForSex } from "@/features/catalog/products";
import { won } from "@/features/catalog/sample-products";
import { ClerkHello } from "@/features/clerk/clerk-face";
import { callClerk } from "@/features/clerk/clerk-store";
import { bestFit, fitLabel, type SizeFit } from "@/features/fit/fit-rules";
import { GuessMark } from "@/features/fit/guess-mark";
import { useKept } from "@/features/shell/place";
import { type Member, useMyName } from "@/features/shell/shop-store";
import { shows } from "@/features/shell/unready";
import { useAutoNext } from "./auto-next";
import { useCutOut } from "./cutout";
import { useNewShop } from "./new-shop";
// 사진은 모두 Pexels에서 받았다(Pexels 라이선스). 뒤의 번호를 https://www.pexels.com/photo/번호/ 에 넣으면 원본이 나온다.
// 우리가 파는 옷이 아니므로 사진 위에 상품 이름, 값, 할인율을 적지 않는다.
import beigeCoats from "./scenes/beige-coats.webp"; // 7671163
import fittingRoom from "./scenes/fitting-room.webp"; // 7679863
import fittingRoomPhone from "./scenes/fitting-room-phone.webp";
import fullRack from "./scenes/full-rack.webp"; // 7679444
import hungShirt from "./scenes/hung-shirt.webp"; // 7671168
import jacketRow from "./scenes/jacket-row.webp"; // 7679725
import jeansRow from "./scenes/jeans-row.webp"; // 16390580
import knitStack from "./scenes/knit-stack.webp"; // 5603269, 좌우를 뒤집음
import lightRack from "./scenes/light-rack.webp"; // 5706273
import openCloset from "./scenes/open-closet.webp"; // 5864264
import phonePhoto from "./scenes/phone-photo.webp"; // 9788971
import sewingTools from "./scenes/sewing-tools.webp"; // 15049214
import shirtRack from "./scenes/shirt-rack.webp"; // 6347888
import snowField from "./scenes/snow-field.webp"; // 10590277, 좌우를 뒤집음
import snowNight from "./scenes/snow-night.webp"; // 30577910
import snowyCrossing from "./scenes/snowy-crossing.webp"; // 11081157

type Scene = {
  key: string;
  color: string;
  label: string;
  title: ReactNode;
  note: string;
  /** 누르면 가는 주소. 함수면 그 일을 한다. */
  go: string | (() => void);
  backdrop?: ReactNode;
  children?: ReactNode;
};

/** 배경이 화면 끝까지 차는 배너 한 장. 글자와 옷이 없는 자리를 눌러도 제목과 같은 곳으로 간다. */
function Slide({ scene, isCurrent, isNear }: { scene: Scene; isCurrent: boolean; isNear: boolean }) {
  const { color, label, title, note, go, backdrop, children } = scene;
  const goes = (props: { className: string; tabIndex?: number; "aria-hidden"?: boolean }, text?: ReactNode) => (typeof go === "string" ? <Link href={go} {...props}>{text}</Link> : <button type="button" onClick={go} {...props}>{text}</button>);
  return (
    <li inert={!isCurrent} className={`relative h-full w-full shrink-0 snap-start overflow-hidden ${color}`}>
      {isNear && backdrop}
      {goes({ className: "absolute inset-0 size-full scale-none! filter-none!", tabIndex: -1, "aria-hidden": true })}
      <div className="wrap pointer-events-none h-full [&_a]:pointer-events-auto [&_button]:pointer-events-auto px-5! lg:px-7!">
        <div className="relative h-full lg:ml-52">
          <div className="absolute left-0 top-7 sm:top-1/2 sm:w-[46%] sm:-translate-y-[56%] lg:left-10 lg:w-[42%]">
            <p className="font-bold after:mt-2.5 after:block after:h-0.5 after:w-4.5 after:bg-current sm:text-lg">{label}</p>
            <h2 className="mt-3 text-[clamp(30px,3.3vw,46px)] font-black leading-[1.22] tracking-tight sm:mt-4">
              {goes({ className: "text-left" }, title)}
            </h2>
            <p className="mt-2.5 font-medium sm:mt-4 sm:text-lg">{note}</p>
          </div>
          {isNear && children}
        </div>
      </div>
    </li>
  );
}

/** 글자가 놓이는 쪽을 어둡게 한 사진 배경. phoneSrc는 가장 먼저 보이는 장에서 휴대폰이 받을 작은 사진이다. */
const Photo = ({ src, className, phoneSrc }: { src: string; className: string; phoneSrc?: string }) => (
  <><picture>{phoneSrc && <source media="(max-width: 639px)" srcSet={phoneSrc} />}<img src={src} alt="" className={`absolute inset-0 size-full object-cover ${className}`} /></picture><div className="absolute inset-0 bg-linear-to-b from-black/70 via-black/35 via-45% to-transparent to-70% sm:bg-linear-to-r sm:via-black/45 sm:to-75%" /></>
);

// 눈송이의 자리(%)와 크기. 글자를 가리지 않게 옷과 껄룩이 쪽에만 둔다.
const flakes = Array.from({ length: 44 }, (_, index) => ({ x: (index * 61.8) % 100, y: (index * 37.3) % 50, r: 1.2 + (index % 5) * 0.6 }));
const Snow = () => (
  <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 top-[38%] overflow-hidden sm:left-1/2 sm:top-0">
    <svg className="snow h-[200%] w-full" fill="#fff">{flakes.flatMap(({ x, y, r }) => [y, y + 50].map((top) => <circle key={`${x} ${top}`} cx={`${x}%`} cy={`${top}%`} r={r} opacity={0.5 + r / 8} />))}</svg>
  </div>
);

/** 단색 바탕에 우리 옷을 놓는 장에서, 옷 사진이 없을 때 대신 쓰는 사진 장면. 배너에는 옷 그림을 보여 주지 않는다. */
const onPhoto = (src: string, className: string) => ({ color: "bg-stone-800 text-white", backdrop: <Photo src={src} className={className} /> });
const hasPhoto = ({ imageUrls }: Product) => imageUrls.length > 0;

/** 배너에 적을 브랜드 이름. 연습 서버의 이름은 지어낸 것이라 적지 않는다. */
const shownBrand = ({ brand }: Product) => (SERVER ? brand : null);

/** 바탕을 지운 우리 옷. 바탕을 지우지 못한 사진은 네모난 가장자리를 흐려서 그대로 보여 준다. */
function Garment({ product, className }: { product: Product; className: string }) {
  const url = useCutOut(product);
  if (url === undefined) return null;
  if (url === null) return <span className={`flex justify-center ${className}`}><ProductPicture product={product} drawing={null} className="max-h-full max-w-full mix-blend-normal! mask-x-from-90% mask-x-to-100% mask-y-from-90% mask-y-to-100%" /></span>;
  return <img src={url} alt={product.name} className={`object-contain drop-shadow-[0_8px_10px_#0004] ${className}`} />;
}

/** 배경 위에 크게 놓는 우리 옷 */
function Garments({ products, isRanked }: { products: Product[]; isRanked?: boolean }) {
  // 사진이 없는 옷을 빼기 전에 번호를 매겨야 랭킹 목록의 순위와 같다. 순위를 매길 때는 1위를 가운데에 둔다.
  const row = products.map((product, index) => ({ product, rank: index + 1 })).filter(({ product }) => hasPhoto(product)).slice(0, 3);
  const shown = isRanked && row.length === 3 ? [row[1], row[0], row[2]] : row;
  return (
    <div className="absolute inset-x-0 bottom-14 flex h-[270px] items-end justify-center sm:bottom-[5%] sm:left-[39%] sm:h-[90%]">
      {shown.map(({ product, rank }, index) => (
        <Link key={product.id} href={`/products/${product.id}`} className={`relative -mx-[4%] flex h-full w-[41%] flex-col items-center only:w-3/4 ${index === 1 ? "-top-3 z-1" : ""}`}>
          <span className="relative min-h-0 w-full flex-1"><Garment product={product} className="absolute inset-0 size-full items-end object-bottom" /></span>
          <span className="relative mt-2 max-w-[78%] rounded-lg bg-white px-2 py-1 text-center text-[13px] leading-tight text-ink sm:px-3 sm:text-[15px]">
            {isRanked && <b className="absolute -left-6 -top-6 grid size-8 place-items-center rounded-full bg-ink text-base font-black tabular-nums text-white sm:-left-8 sm:-top-8 sm:size-11 sm:text-lg">{rank}</b>}
            {shownBrand(product) && <span className="block truncate">{shownBrand(product)}</span>}<b className="whitespace-nowrap font-black tabular-nums">{product.salePercent > 0 && <span className="text-alert">{product.salePercent}% </span>}<span className="max-sm:block">{won(product.salePrice)}</span></b>
          </span>
        </Link>
      ))}
    </div>
  );
}

/** 이 장이 가까워졌을 때 옷을 받아 온다. */
function PopularGarments({ kind }: { kind?: "pants" }) {
  const { data } = useProductList({ kind, sort: "popular", limit: 3 });
  return <Garments products={data?.items ?? []} isRanked={!kind} />;
}

/** 옷이 비친 전신 거울. 점선은 핏을 잴 때 보는 자리다. 우리 옷 사진이 없으면 다른 옷 사진을 비춘다. */
const ArchMirror = ({ product }: { product?: Product }) => (
  <div className="absolute bottom-12 left-1/2 aspect-[4/5] h-[262px] -translate-x-1/2 overflow-hidden rounded-t-full border-8 border-[#6b4320] bg-[linear-gradient(115deg,#fff_30%,#eef1f2_30%_44%,#fff_44%)] shadow-2xl sm:bottom-4 sm:left-auto sm:right-[8%] sm:h-[90%] sm:translate-x-0">
    {!product ? <img src={hungShirt.src} alt="" className="absolute inset-0 size-full object-cover object-top" /> : <><Garment product={product} className="absolute inset-x-[8%] top-[22%] h-[70%] w-[84%] items-start object-top" />
      {[["어깨", "top-[38%]"], ["가슴", "top-[54%]"]].map(([name, top]) => <span key={name} className={`absolute inset-x-[10%] flex items-center justify-center before:absolute before:inset-x-0 before:border-t-3 before:border-dashed before:border-sun ${top}`}><b className="relative rounded-full bg-sun px-3 py-0.5 text-[15px]">{name}</b></span>)}</>}
  </div>
);

const Clerk = ({ says }: { says: string }) => (
  <><Snow />
    <div className="pointer-events-none absolute bottom-6 right-8 w-[200px] sm:right-0 sm:w-[clamp(250px,29vw,390px)]">
      <p className="absolute -top-14 right-[30%] whitespace-nowrap rounded-2xl rounded-br-sm bg-white px-4 py-2.5 font-bold text-ink shadow-lg sm:right-[74%] sm:top-4 sm:text-lg">{says}</p>
      <ClerkHello className="w-full drop-shadow-[0_0_2px_#fff]" />
    </div></>
);

/** 옷 뒤의 둥근 빛. 가장자리가 보이지 않게 번진다. */
const Glow = () => <div className="absolute inset-0 bg-[radial-gradient(circle_at_70%_45%,#fffa,transparent_42%)] max-sm:bg-[radial-gradient(circle_at_50%_66%,#fffa,transparent_52%)]" />;

const Ground = ({ path, color }: { path: string; color: string }) => <svg aria-hidden viewBox="0 0 1440 480" preserveAspectRatio="none" className="absolute inset-0 size-full"><path d={path} fill={color} /></svg>;

/** 손님에게 맞는 옷의 사진과 부위별 핏 */
const FitCard = ({ product, fit }: { product: Product; fit: SizeFit }) => (
  <div className="absolute inset-x-0 bottom-17 flex h-[250px] items-center justify-center sm:bottom-0 sm:left-[46%] sm:h-full">
    {hasPhoto(product) && <Link href={`/products/${product.id}`} className="block aspect-[3/4] h-full overflow-hidden rounded-xl bg-[#f1efec] shadow-xl sm:h-[78%]"><ProductPicture product={product} drawing={null} className="size-full object-cover!" /></Link>}
    <dl className="relative grid not-first:-ml-10 w-44 shrink-0 grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 rounded-xl bg-white p-4 text-ink shadow-lg">
      <dt className="col-span-2 mb-1 border-b border-stone-200 pb-2 font-black">사이즈 {fit.garment.size}</dt>
      {fit.lines.map(({ label, text, guessed }) => <Fragment key={label}><dt className="text-stone-600">{label}</dt><dd className="text-right font-bold">{text}{guessed && <GuessMark />}</dd></Fragment>)}
    </dl>
  </div>
);

/** 한 가게의 옷만 나오지 않게, 가게마다 한 벌씩 먼저 고른다. */
function mixBrands(products: Product[]) {
  const first = products.filter((product, index) => products.findIndex(({ brand }) => brand === product.brand) === index);
  return [...first, ...products.filter((product) => !first.includes(product))];
}

/** 옆으로 넘기는 배너. 손님이 만지지 않으면 몇 초마다 다음으로 넘어간다. 옷을 받기 전이거나 받지 못해도 첫 장과 껄룩이 장은 보인다. */
export function Banner({ products, member, personalized, place }: { products: Product[]; member: Member | null; personalized: boolean; place: Record<string, unknown> }) {
  const box = useRef<HTMLElement>(null);
  const track = useRef<HTMLUListElement>(null);
  const [index, setIndex] = useKept(place, "banner", 0);
  // 뒤로 왔을 때 보던 배너를 그대로 보여 준다.
  useLayoutEffect(() => { if (track.current && index > 0) track.current.scrollLeft = track.current.clientWidth * index; }, []);
  const name = useMyName();
  const onSale = useProductList({ kind: "outer", onSale: true, sort: "sale", limit: 3 }).data?.items ?? [];
  // 연습 서버처럼 옷 사진이 없는 곳에서는 우리 옷 대신 사진 장면을 보여 준다.
  const isReal = products.some(hasPhoto);
  const sale = isReal ? onSale.filter(hasPhoto) : onSale;
  const wearer = personalized ? member : null;
  const fitOf = (product: Product) => (wearer ? bestFit(wearer.body, product, wearer.preference) : null);
  const pick = products.find((product) => isForSex(product, wearer?.info.sex) && fitOf(product)?.wearable) ?? products.at(0);
  const pickFit = pick && fitOf(pick);
  const newest = mixBrands(products.filter((product) => product !== pick && hasPhoto(product))).slice(0, 3);
  const showsNewShop = useNewShop()?.place === "홈 맨 위 배너";

  const upper = newest.find(({ kind }) => kind === "top" || kind === "outer");
  const ofWearer = wearer && pick && isForSex(pick, wearer.info.sex) && pickFit?.wearable ? { name: wearer.name, pick, fit: pickFit } : null;

  const scenes: Scene[] = [
    { key: "fit", color: "bg-stone-800 text-white", label: "핏 확인", go: name && !member ? "/join" : pick ? `/products/${pick.id}` : "/list/all",
      title: ofWearer ? <>{ofWearer.name} 님께 맞는<br /><span className="line-clamp-1 sm:line-clamp-2">{ofWearer.pick.name}</span></> : <>사기 전에<br />내 몸에 입혀 보세요</>, note: ofWearer ? [shownBrand(ofWearer.pick), fitLabel(ofWearer.fit)].filter(Boolean).join(", ") : "체형을 넣으면 옷마다 맞는지 알려 줘요",
      backdrop: <Photo src={fittingRoom.src} phoneSrc={fittingRoomPhone.src} className="object-center" />, children: ofWearer && <FitCard product={ofWearer.pick} fit={ofWearer.fit} /> },
    ...(sale.length > 0 ? [{ key: "sale", label: "겨울 아우터 세일", go: "/list/sale?kind=outer", title: <>눈 오는 날<br />꺼내 입는 아우터</>, note: isReal ? `아우터 최대 ${sale[0].salePercent}% 할인` : "세일하는 아우터만 모아 보기",
      ...(isReal ? { color: "bg-linear-to-b from-[#8fc3e8] to-[#d9edf8] to-75% text-[#12324a]", backdrop: <Ground path="M0 385C300 325 620 405 900 365S1300 330 1440 370V480H0Z" color="#fff" />, children: <><Snow /><Garments products={sale} /></> } : onPhoto(jacketRow.src, "object-[50%_45%]")) }] : []),
    { key: "clerk", color: "bg-[#0b1028] text-white", label: "AI 점원 껄룩이", go: () => callClerk(), title: <>어떤 옷을 찾는지<br />껄룩이에게 말해요</>, note: "말로 부탁하면 옷을 찾아 와요",
      backdrop: <Photo src={snowNight.src} className="object-[60%_50%] sm:object-[50%_78%]" />, children: <Clerk says="세일하는 아우터 찾아 줘" /> },
    ...(newest.length > 0 || !isReal ? [{ key: "new", label: "신상품", go: "/list/new", title: <>옷장에 새로<br />걸어 둘 옷</>, note: "새로 들어온 옷을 먼저 만나 보세요",
      ...(isReal ? { color: "bg-linear-to-b from-[#f5d3ba] from-82% to-[#dba985] to-82% text-[#4a2413]", backdrop: <Glow />, children: <Garments products={newest} /> } : onPhoto(lightRack.src, "object-[82%_50%] sm:object-[50%_72%]")) }] : []),
    { key: "outer", color: "bg-[#2b6470] text-white", label: "아우터", go: "/list/outer", title: <>바람 부는 날엔<br />단단히 여며 입어요</>, note: "아우터만 모아 보기", backdrop: <Photo src={snowField.src} className="object-[68%_50%] sm:object-[50%_62%]" />, children: <Snow /> },
    ...(shows.today ? [{ key: "today", color: "bg-[#2f4a5a] text-white", label: "오늘 뭐 입지", go: "/today", title: <>나가기 전에<br />옷부터 골라 드려요</>, note: "날씨와 가는 곳만 고르세요", backdrop: <Photo src={snowyCrossing.src} className="object-[84%_50%] sm:object-[50%_52%]" /> }] : []),
    { key: "ranking", label: "랭킹", go: "/list/ranking", title: <>지금 많이<br />찾는 옷이에요</>, note: "인기 순서대로 모았어요",
      ...(isReal ? { color: "bg-linear-to-b from-[#bfe3cb] from-82% to-[#8fc4a2] to-82% text-[#173d27]", backdrop: <div className="absolute inset-0 bg-[radial-gradient(circle_at_72%_45%,#fffc_0_16%,#fff6_16%_27%,transparent_27%)] max-sm:bg-[radial-gradient(circle_at_50%_66%,#fffc_0_22%,#fff6_22%_36%,transparent_36%)]" />, children: <PopularGarments /> } : onPhoto(fullRack.src, "object-[50%_40%]")) },
    ...(shows.photoSearch ? [{ key: "photo", color: "bg-[#5c6b4c] text-white", label: "사진으로 찾기", go: "/photo", title: <>마음에 든 옷차림<br />사진으로 찾아요</>, note: "찍어 둔 사진을 넣어 보세요", backdrop: <Photo src={phonePhoto.src} className="object-[54%_50%] sm:origin-left sm:scale-125 sm:object-[50%_40%]" /> }] : []),
    { key: "top", color: "bg-[#5a3a2c] text-white", label: "상의", go: "/list/top", title: <>포근하게<br />겹쳐 입는 계절</>, note: "상의만 모아 보기", backdrop: <Photo src={knitStack.src} className="object-[82%_50%] sm:object-[50%_40%]" /> },
    { key: "mirror", color: "bg-linear-to-b from-sun from-78% to-[#e9b52a] to-78%", label: "3D 피팅룸", go: "/mirror", title: <>거울 앞에 선 것처럼<br />입어 보세요</>, note: "옷을 바꿔 가며 볼 수 있어요", children: <ArchMirror product={upper} /> },
    { key: "beige", color: "bg-[#6f6c67] text-white", label: "색으로 고르기", go: "/list/all?color=beige", title: <>톤을 맞춰 입는<br />베이지</>, note: "베이지색 옷만 모아 보기", backdrop: <Photo src={beigeCoats.src} className="object-[88%_50%] sm:object-[50%_60%]" /> },
    { key: "pants", label: "바지", go: "/list/pants", title: <>바지는<br />길이부터 봐요</>, note: "인기 바지부터 모아 보기",
      ...(isReal ? { color: "bg-linear-to-b from-[#d6ccf2] from-82% to-[#a897d6] to-82% text-[#2c1f57]", backdrop: <Glow />, children: <PopularGarments kind="pants" /> } : onPhoto(jeansRow.src, "object-[70%_50%] sm:object-[50%_60%]")) },
    { key: "closet", color: "bg-[#4a4038] text-white", label: "내 옷장", go: "/closet", title: <>가진 옷과 새 옷을<br />같이 입어 보세요</>, note: "가진 옷도 옷장에 넣을 수 있어요", backdrop: <Photo src={openCloset.src} className="object-[75%_50%] sm:object-[50%_60%]" /> },
    { key: "care", color: "bg-[#0b6fa8] text-white", label: "수선", go: "/care", title: <>길면 줄이고<br />크면 고쳐 입어요</>, note: "밑단, 허리, 소매를 맡길 수 있어요", backdrop: <Photo src={sewingTools.src} className="object-[78%_50%] sm:object-[50%_40%]" /> },
    { key: "night", color: "bg-linear-to-b from-[#3b2a6b] via-[#b45c93] via-62% to-[#ffb59a] text-white", label: "껄룩이에게 묻기", go: () => callClerk(), title: <>늦은 밤에도<br />껄룩이는 깨어 있어요</>, note: "옷을 보다가 궁금하면 불러 주세요",
      backdrop: <><div className="absolute right-6 top-50 size-24 rounded-full bg-[#ffe9a8] shadow-[0_0_70px_#ffe9a8aa] sm:right-[26%] sm:top-9 sm:size-36" /><Ground path="M0 420C360 350 700 440 1000 380S1330 370 1440 400V480H0Z" color="#fff4ee" /></>, children: <Clerk says="이 바지 나한테 맞을까?" /> },
    ...(showsNewShop ? [{ key: "shop", label: "신규 입점", go: "/list/new", title: <>새 가게가<br />들어왔어요</>, note: "새 가게의 옷을 만나 보세요", ...onPhoto(shirtRack.src, "object-[20%_50%] sm:object-[50%_60%]") }] : []),
  ];
  const count = scenes.length;
  // 끝에서 처음으로 돌아갈 때는 사이의 장을 훑고 지나가지 않게 바로 옮긴다.
  const go = (next: number) => track.current?.scrollTo({ left: track.current.clientWidth * ((next + count) % count), behavior: next < 0 || next >= count ? "instant" : "smooth" });
  // 첫 장의 사진이 먼저 나오게, 앞뒤 장은 화면을 다 받은 뒤에 받기 시작한다.
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (document.readyState === "complete") { setLoaded(true); return; }
    const done = () => setLoaded(true);
    window.addEventListener("load", done, { once: true });
    return () => window.removeEventListener("load", done);
  }, []);
  const [stopped, setStopped] = useState(false);
  const isAuto = useAutoNext(box, index, () => { if (!stopped) go(index + 1); }) && !stopped;

  const control = "grid size-11 place-items-center rounded-full bg-black/50 hover:bg-black/70";

  return (
    <section ref={box} aria-label="추천 소식" className="relative h-[520px] sm:h-[360px] lg:h-[480px]">
      <ul ref={track} onScroll={(event) => setIndex(Math.round(event.currentTarget.scrollLeft / event.currentTarget.clientWidth))} className="no-bar flex h-full snap-x snap-mandatory overflow-x-auto">
        {/* 사진과 옷은 보이는 장과 그 앞뒤 장에서만 받는다. 장이 늘어도 첫 화면이 느려지지 않는다. */}
        {scenes.map((scene, at) => <Slide key={scene.key} scene={scene} isCurrent={at === index} isNear={at === index || (loaded && [1, count - 1].includes((at - index + count) % count))} />)}
      </ul>
      {/* 휴대폰에서는 아래를 돌아다니는 껄룩이가 가리지 않게 위에 놓고, 밀어서 넘기므로 앞뒤 단추는 화면 읽기 프로그램에만 남긴다. */}
      <div className="wrap pointer-events-none absolute inset-x-0 top-4 sm:bottom-3 sm:top-auto lg:bottom-5">
        <div className="pointer-events-auto ml-auto flex w-fit items-center gap-2 text-white sm:ml-0 lg:ml-62">
          <button type="button" aria-label="이전 소식" onClick={() => go(index - 1)} className={`${control} max-sm:sr-only`}><ChevronLeft size={21} /></button>
          {/* 저절로 넘어갈 때마다 화면 읽기 프로그램이 읽지는 않게 한다. */}
          <span aria-live={isAuto ? "off" : "polite"} className="rounded-full bg-black/50 px-3 py-1 text-[15px] tabular-nums">{index + 1} / {count}</span>
          <button type="button" aria-label="다음 소식" onClick={() => go(index + 1)} className={`${control} max-sm:sr-only`}><ChevronRight size={21} /></button>
          <button type="button" aria-label={stopped ? "저절로 넘기기" : "저절로 넘기지 않기"} onClick={() => setStopped(!stopped)} className={control}>{stopped ? <Play size={17} /> : <Pause size={17} />}</button>
        </div>
      </div>
    </section>
  );
}
