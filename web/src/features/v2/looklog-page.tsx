"use client";
import { Check, ChevronDown } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { replaceQuery } from "@/features/shell/address";
import { useLife } from "@/features/shell/life-store";
import { usePlace } from "@/features/shell/place";
import { useShop } from "@/features/shell/shop-store";
import { BackLink, LikeButton, lineButton, pageStyle, pageTitle, partTitle, quiet, SampleNote, Tags, yellowButton } from "./looklog-parts";
import { MY_ID, restoreMine, useLooklog, usePosts } from "./looklog-store";
import { hasProduct, productOf, samplePage } from "./sample-chat";
import { days, findPosts, type Post } from "./sample-looklog";
import { moodOf, outfitOf, outfitPage } from "./sample-outfits";
import { goBack, TopBar } from "./shell";

const sorts = { like: "좋아요순", new: "최신순" } as const;

/** hasCheck는 켜고 끄는 조건이라 켰을 때 체크를 붙인다. */
const Chip = ({ isOn, hasCheck = false, onPress, children }: { isOn: boolean; hasCheck?: boolean; onPress: () => void; children: ReactNode }) => (
  <button type="button" aria-pressed={isOn} onClick={onPress} className={`flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border-[1.5px] px-4 font-medium max-lg:text-base ${isOn ? "border-ink bg-sun" : "border-[#a39c94] bg-white hover:border-ink"}`}>
    {isOn && hasCheck && <Check size={18} strokeWidth={2.8} className="-ml-0.5" />}{children}
  </button>
);
const Chips = ({ label, children }: { label: string; children: ReactNode }) => <div role="group" aria-label={label} className="-mx-4 flex gap-2 overflow-x-auto px-4 py-0.5 [scrollbar-width:none] lg:mx-0 lg:flex-wrap lg:px-0">{children}</div>;

function SortMenu({ isNewFirst, onPick, className }: { isNewFirst: boolean; onPick: (isNewFirst: boolean) => void; className: string }) {
  const [isOpen, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!isOpen) return;
    const onDown = (event: PointerEvent) => { if (!box.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [isOpen]);
  const now = isNewFirst ? "new" : "like";
  const close = () => { setOpen(false); button.current?.focus(); };
  return (
    <div ref={box} className={`relative shrink-0 ${className}`} onKeyDown={(event) => { if (event.key === "Escape" && isOpen) close(); }}>
      <button ref={button} type="button" aria-expanded={isOpen} aria-label={`정렬, ${sorts[now]}`} onClick={() => setOpen(!isOpen)} className="flex h-11 items-center gap-1.5 font-medium">{sorts[now]}<ChevronDown size={17} strokeWidth={2.4} className={isOpen ? "rotate-180" : ""} /></button>
      {isOpen && <div role="group" aria-label="정렬" className="enter absolute right-0 top-12 z-10 w-40 rounded-[14px] bg-white p-1.5 shadow-[0_0_0_1px_#17130f1f,0_14px_34px_#17130f26]">
        {(["like", "new"] as const).map((sort) => <button key={sort} type="button" aria-pressed={sort === now} onClick={() => { onPick(sort === "new"); close(); }} className="flex h-11.5 w-full items-center justify-between rounded-[9px] px-3 font-medium hover:bg-[#f2f2f2] aria-pressed:bg-[#f2f2f2] aria-pressed:font-bold">{sorts[sort]}{sort === now && <Check size={18} strokeWidth={2.6} />}</button>)}
      </div>}
    </div>
  );
}

/** 이름이 길어 줄이 바뀌어도 옆 카드와 태그 높이가 맞게 줄을 함께 쓴다(subgrid). 휴대폰은 좁아서 좋아요를 이름 옆이 아니라 태그 옆에 둔다. */
const PostCard = ({ post }: { post: Post }) => (
  <article className="row-span-3 grid min-w-0 grid-cols-[minmax(0,1fr)_auto] grid-rows-subgrid gap-x-1.5 gap-y-0">
    <Link href={`/v2/looklog/${post.id}`} aria-label={`${post.who}의 룩 보기`} className="press-card group col-span-2 block overflow-hidden bg-[#f2f2f2]"><img src={post.photo} alt="" className="aspect-[300/380] w-full object-cover transition-[scale] duration-500 group-hover:scale-[1.035]" /></Link>
    <b className="col-span-2 pt-2.5 text-[17px] font-semibold tracking-[-0.03em] wrap-anywhere lg:col-span-1 lg:text-lg">{post.who}</b>
    <LikeButton post={post} className="col-start-2 row-start-3 -my-2.5 h-11 self-start lg:row-start-2 lg:-mb-2 lg:mt-0.5" />
    <div className="col-start-1 row-start-3 text-base lg:col-span-2"><Tags post={post} tags={post.tags.filter((tag) => days.some((day) => day === tag))} /></div>
  </article>
);

/** 체형이나 취향이 없는 손님에게 권하는 것. 촬영은 키와 몸무게가 있어야 해서 체형 정보부터 시작한다. */
const needs = {
  body: { title: "내 체형을 먼저 알려주세요", note: "체형을 찍으면 나와 비슷한 체형의 룩만 모아볼 수 있어요", button: "체형 촬영하기", href: "/v2/join/body?next=camera" },
  taste: { title: "내 스타일을 먼저 찾아보세요", note: "사진을 여덟 번 고르면 비슷한 스타일의 룩만 모아볼 수 있어요", button: "스타일 테스트 하기", href: "/v2/join/style" },
};

/** 방금 올리거나 지운 것을 한 번만 알린다. 화면을 나갔다 오면 사라진다. */
function News() {
  const [news, setNews] = useState(() => useLooklog.getState().news);
  useEffect(() => { useLooklog.setState({ news: null }); }, []);
  if (!news) return null;
  const action = "px-2.5 h-11 font-bold text-sun underline underline-offset-4";
  return (
    <div role="status" className="flex min-h-13.5 items-center justify-between gap-3 rounded-xl bg-ink py-1 pl-5 pr-2.5 font-medium text-white">
      <span>{news.kind === "posted" ? "룩로그에 올렸어요" : "내 룩을 지웠어요"}</span>
      {news.kind === "posted" ? <Link href={`/v2/looklog/${MY_ID}`} className={`inline-flex items-center ${action}`}>보기</Link> : <button type="button" onClick={() => { restoreMine(news.post); setNews(null); }} className={action}>되돌리기</button>}
    </div>
  );
}

/** 새 디자인의 룩로그. 고른 조건은 모두 주소에 적는다. 아직 모양만 있다(docs/specs/web-v2.md의 "룩로그"). */
export function LooklogPage() {
  usePlace();
  const params = useSearchParams();
  const hasBody = useShop((state) => state.member !== null);
  const personalized = useShop((state) => state.personalized);
  const hasTaste = useLife((state) => state.taste !== null);
  const posts = usePosts();
  const [need, setNeed] = useState<keyof typeof needs>();

  const itemId = params.get("item");
  const item = itemId !== null && hasProduct(itemId) ? productOf(itemId) : undefined;
  const outfit = item ? undefined : outfitOf(params.get("outfit") ?? "");
  const mood = outfit && moodOf(outfit);
  const origin = item ? { name: item.name, kind: "상품에서", back: "상품으로", href: samplePage(item.id) } : outfit ? { name: outfit.title, kind: "코디에서", back: "코디로", href: outfitPage(outfit.id) } : undefined;

  const onlyItem = item !== undefined && params.get("worn") !== "off";
  const onlyMyBody = hasBody && params.get("body") === "on";
  // 처음에는 비슷한 스타일부터 보여 준다. 맞춤 추천을 껐거나 상품, 코디에서 이어서 볼 때는 손님이 눌러야 좁힌다.
  const onlyMyStyle = hasTaste && (params.get("style") ?? (personalized && !origin ? "on" : "off")) === "on";
  const day = days.find((name) => name === params.get("day")) ?? (params.has("day") ? undefined : mood?.day);
  const isNewFirst = params.get("sort") === "new";
  const found = findPosts(posts, { item: onlyItem ? item.id : undefined, onlyMyBody, onlyMyStyle, day, firstStyle: mood?.style, isNewFirst });

  const change = (values: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [name, value] of Object.entries(values)) { if (value === null) next.delete(name); else next.set(name, value); }
    replaceQuery(next);
  };
  const pressMine = (what: keyof typeof needs, has: boolean, name: string, isOn: boolean) => {
    if (!has) { setNeed(need === what ? undefined : what); return; }
    change({ [name]: isOn ? "off" : "on" });
  };
  const sortMenu = (className: string) => <SortMenu isNewFirst={isNewFirst} onPick={(isNew) => change({ sort: isNew ? "new" : null })} className={className} />;

  return (
    <>
      {origin ? <TopBar title="룩로그" backTo={origin.href} toLast /> : <TopBar title="룩로그" />}
      <div className={`${pageStyle} pb-24`}>
        {origin && <BackLink href={origin.href} onNavigate={goBack}>{origin.back} 돌아가기</BackLink>}
        <div className="flex items-center justify-between gap-3 lg:gap-5">
          <div className="min-w-0 flex-1">
            <h1 className={`${pageTitle} max-lg:hidden`}>룩로그</h1>
            <p className={`lg:mt-1 ${quiet}`}>{origin ? `‘${origin.name}’ ${origin.kind} 이어서 보고 있어요` : <><span className="max-lg:hidden">다른 사람은 어떻게 입었는지 보고, 입은 옷도 바로 살펴보세요</span><span className="lg:hidden">다른 사람은 어떻게 입었는지 둘러보세요</span></>}</p>
          </div>
          <Link href="/v2/closet" className={yellowButton}>내 룩 올리기</Link>
        </div>
        <News />
        <div className="grid grid-cols-1 gap-2">
          <div className="flex items-center justify-between gap-3 max-lg:block">
            <Chips label="나에게 맞는 룩만 보기">
              {item && <Chip isOn={onlyItem} hasCheck onPress={() => change({ worn: onlyItem ? "off" : null })}>{item.name} 입은 룩</Chip>}
              <Chip isOn={onlyMyBody} hasCheck onPress={() => pressMine("body", hasBody, "body", onlyMyBody)}>나와 비슷한 체형</Chip>
              <Chip isOn={onlyMyStyle} hasCheck onPress={() => pressMine("taste", hasTaste, "style", onlyMyStyle)}>나와 비슷한 스타일</Chip>
            </Chips>
            {sortMenu("max-lg:hidden")}
          </div>
          <Chips label="입는 날">
            <Chip isOn={!day} onPress={() => change({ day: outfit ? "all" : null })}>전체</Chip>
            {days.map((name) => <Chip key={name} isOn={day === name} onPress={() => change({ day: name })}>{name}</Chip>)}
          </Chips>
        </div>
        <div className={`-mb-2 flex items-center justify-between lg:hidden ${quiet}`}><span>룩 {found.length}개</span>{sortMenu("text-ink")}</div>
        {need && (
          <div role="status" className="flex items-center justify-between gap-x-5 gap-y-3 rounded-2xl bg-[#f2f2f2] p-4.5 max-lg:flex-col max-lg:items-stretch lg:px-6 lg:py-5">
            <p><b className="block text-xl tracking-[-0.035em]">{needs[need].title}</b><span className={quiet}>{needs[need].note}</span></p>
            <Link href={needs[need].href} className={`${yellowButton} max-lg:h-12.5!`}>{needs[need].button}</Link>
          </div>
        )}
        {found.length > 0
          ? <div className="grid grid-cols-2 gap-x-2.5 gap-y-5.5 md:grid-cols-3 lg:gap-x-5 lg:gap-y-9 xl:grid-cols-4">{found.map((post) => <PostCard key={post.id} post={post} />)}</div>
          : <div className="flex min-h-[40vh] flex-col items-center justify-center gap-1.5 text-center"><h2 className={partTitle}>조건에 맞는 룩이 없어요</h2><p className={quiet}>필터를 줄이면 더 많은 룩을 볼 수 있어요</p><button type="button" onClick={() => change({ body: null, style: "off", worn: item ? "off" : null, day: outfit ? "all" : null })} className={`${lineButton} mt-4`}>모든 룩 보기</button></div>}
        <SampleNote>새로 만드는 중인 화면이에요. 사람과 사진, 좋아요, 비슷한 체형과 스타일은 모두 예시예요.</SampleNote>
      </div>
    </>
  );
}
