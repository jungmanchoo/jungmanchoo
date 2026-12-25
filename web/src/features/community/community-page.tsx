"use client";
import { ChevronLeft, MessageCircle, Play, Plus, Repeat2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import { ProductPicture } from "@/features/catalog/product-card";
import { findProduct } from "@/features/catalog/products";
import { type Look, type Outfit, type Paper, type Post, useLife, useMark, type View } from "@/features/shell/life-store";
import { MemberOnly, refit } from "@/features/shell/parts";
import { type Member, type Slot, useMyName, useShop } from "@/features/shell/shop-store";
import { Button, ButtonLink, Choices, Empty } from "@/features/shell/ui";
import { Counts, CutTitle, papers, Scrap, Tape, views } from "./scrap";

/** 한 조각. 오른쪽 위 단추로 마네킹과 AR을 바로 바꿔 본다. */
export function PostCard({ post }: { post: Post }) {
  const [view, setView] = useState<View>(post.view ?? "mannequin");
  const next = view === "ar" ? "마네킹" : "AR";
  return (
    <div className="relative">
      <Link href={`/community/${post.id}`} className="press-card block"><Scrap post={post} view={view} footer={<Counts post={post} />} /></Link>
      <button type="button" aria-label={view === "ar" ? "마네킹으로 보기" : "AR로 보기"} onClick={() => setView(view === "ar" ? "mannequin" : "ar")} className="absolute -right-1.5 -top-2 z-20 flex min-h-11 items-center gap-1 rounded-full border-2 border-ink bg-white px-2.5 text-sm font-bold"><Repeat2 size={16} />{next}</button>
    </div>
  );
}

/** 다이어리 한 면. 룩로그의 모든 화면이 이 종이 위에 놓인다. */
const Diary = ({ back, children }: { back?: boolean; children: ReactNode }) => (
  <div className="diary -mb-20 pb-24"><div className="wrap pt-6 lg:pt-9">
    {back && <Link href="/community" className="press -ml-1.5 mb-3 inline-flex min-h-11 items-center gap-1 font-bold"><ChevronLeft size={19} />룩로그</Link>}
    {children}
  </div></div>
);

export function CommunityPage() {
  const posts = useLife((state) => state.posts);
  const marks = useLife((state) => state.marks);
  const member = useShop((state) => state.member);
  const [tab, setTab] = useState<"all" | "short" | "near" | "want">("all");
  const shown = posts.filter((post) => !marks[`hide:${post.id}`]).filter((post) => tab === "all" || (tab === "short" ? post.isShort : tab === "near" ? Math.abs(post.heightCm - (member?.info.heightCm ?? 165)) <= 4 : marks[`want:${post.id}`]));
  return (
    <Diary>
      <div className="mb-7 flex flex-wrap items-center justify-between gap-4"><CutTitle text="룩로그" /><ButtonLink href="/community/new"><Plus size={20} />자랑하기</ButtonLink></div>
      <Choices hideLegend legend="보기" value={tab} onChange={setTab} options={[{ value: "all", label: "모두" }, { value: "short", label: "숏폼" }, { value: "near", label: "나와 비슷한 키" }, { value: "want", label: "좋아요한 룩" }]} />
      {shown.length > 0 ? <ul className="mt-9 columns-2 gap-4 sm:gap-7 md:columns-3 lg:columns-4">{shown.map((post) => <li key={post.id} className="mb-7 break-inside-avoid pt-3"><PostCard post={post} /></li>)}</ul>
        : <div className="mt-6"><Empty title={tab === "want" ? "좋아요한 룩이 없어요" : "비슷한 키의 글이 없어요"}><Button onClick={() => setTab("all")}>모두 보기</Button></Empty></div>}
    </Diary>
  );
}

export function PostPage({ id }: { id: string }) {
  const router = useRouter();
  const { posts, comments, put } = useLife();
  const { member, wear, set } = useShop();
  const [wanted, setWanted] = useMark(`want:${id}`);
  const [reported, setReported] = useMark(`report:${id}`);
  const [text, setText] = useState("");
  const [playing, setPlaying] = useState(false);
  const name = useMyName();
  const post = posts.find((item) => item.id === id);
  const [view, setView] = useState<View>(post?.view ?? "mannequin");
  if (!post) return <div className="wrap pt-10"><Empty title="없는 글이에요"><ButtonLink href="/community">룩로그 보기</ButtonLink></Empty></div>;
  const tryOn = () => {
    if (!member) { set({ returnTo: `/community/${id}` }); router.push("/join"); return; }
    const mine = refit(member, post.outfit);
    (["outer", "top", "bottom"] as Slot[]).forEach((slot) => wear(slot, mine[slot] ?? null));
    router.push("/closet");
  };
  const talk = comments[id] ?? [];
  return (
    <Diary back>
      <div className="grid items-start gap-10 md:grid-cols-2">
        <div className="relative mx-auto w-full max-w-lg pt-3">
          <div className="mb-6"><Choices hideLegend legend="보는 방법" value={view} onChange={setView} options={views} /></div>
          <Scrap post={post} big view={view} playing={playing} />
          {post.isShort && <button type="button" onClick={() => setPlaying(!playing)} className="absolute inset-x-0 bottom-24 mx-auto flex min-h-12 w-fit items-center gap-2 rounded-full bg-ink px-6 font-bold text-white">{playing ? "멈추기" : <><Play size={18} className="fill-white" />재생</>}</button>}
        </div>
        <div>
          <h1 className="font-hand text-[38px] leading-[1.15] sm:text-[46px]">{post.text}</h1>
          <ul className="mt-6 flex flex-wrap gap-5">{Object.values(post.outfit).map((choice) => { const product = choice && findProduct(choice.productId); return product && <li key={product.id} className="relative w-36 pt-2" style={{ rotate: `${product.id.length % 2 ? 2 : -2}deg` }}><Tape seed={product.id} className="left-8 -top-1" /><Link href={`/products/${product.id}`} className="press-card block bg-white p-3 shadow-md"><ProductPicture product={product} color={product.colors.find(({ name }) => name === choice.colorName)} className="h-24 w-full" /><b className="mt-2 block">{product.name}</b><span className="text-stone-600">{choice.size}{choice.hemCutCm > 0 && `, ${choice.hemCutCm}cm 줄임`}</span></Link></li>; })}</ul>
          <div className="mt-7 flex flex-wrap gap-2"><Button tone={wanted ? "yellow" : "line"} aria-pressed={!!wanted} onClick={() => setWanted(wanted ? "" : "yes")} className="flex-1 whitespace-nowrap">좋아요 {post.wants + (wanted ? 1 : 0)}</Button><Button onClick={tryOn} className="flex-1 whitespace-nowrap">나도 입어 보기</Button></div>
          <h2 className="mt-9 flex items-center gap-2 text-xl font-black"><MessageCircle size={21} />댓글 {talk.length}</h2>
          <ul className="mt-4 flex flex-wrap gap-4">{talk.map((item, index) => <li key={index} className="min-w-36 max-w-full p-4 pb-6 shadow-md" style={{ background: ["#fff1a8", "#ffd3dc", "#cfe8d5", "#d3e3f7"][index % 4], rotate: `${[-1.5, 1.2, -0.6, 1.8][index % 4]}deg` }}><b className="block text-sm">{item.name}</b><span className="font-hand text-2xl leading-tight">{item.text}</span></li>)}</ul>
          <form className="mt-6 flex gap-2" onSubmit={(event) => { event.preventDefault(); if (!text.trim()) return; put({ comments: { ...comments, [id]: [...talk, { name: name ?? "손님", text: text.trim() }] } }); setText(""); }}>
            <input id="comment" aria-label="댓글" maxLength={100} value={text} onChange={(event) => setText(event.target.value)} className="field !h-12 min-w-0 flex-1 !text-base" /><Button type="submit" disabled={!text.trim()}>쓰기</Button>
          </form>
          <button type="button" disabled={!!reported} onClick={() => setReported("yes")} className="mt-4 min-h-11 text-stone-700 underline underline-offset-4 disabled:no-underline">{reported ? "신고했어요" : "신고하기"}</button>
        </div>
      </div>
    </Diary>
  );
}

function NewPost({ member }: { member: Member }) {
  const router = useRouter();
  const { wearing, orders } = useShop();
  const { looks, posts, put } = useLife();
  const now: Look[] = Object.values(wearing).some(Boolean) ? [{ id: "now", name: "지금 입은 옷", outfit: wearing as Outfit }] : [];
  const options = [...now, ...looks];
  const [lookId, setLookId] = useState(options[0]?.id ?? "");
  const [text, setText] = useState("");
  const [isShort, setIsShort] = useState(false);
  const [paper, setPaper] = useState<Paper>("magazine");
  const [view, setView] = useState<View>("mannequin");
  const look = options.find(({ id }) => id === lookId);
  if (!look) return <Diary back><Empty title="먼저 옷장에서 옷을 입어 주세요"><ButtonLink href="/closet">옷장 가기</ButtonLink></Empty></Diary>;
  const boughtIds = new Set(orders.filter((order) => !order.canceled).flatMap((order) => order.lines).map((line) => line.productId));
  const bought = Object.values(look.outfit).some((choice) => choice && boughtIds.has(choice.productId));
  const draft: Post = { id: `m${posts.length}`, author: member.name, body: member.body, heightCm: member.info.heightCm, text: text.trim(), outfit: look.outfit, bought, wants: 0, isShort, mine: true, paper, view };
  return (
    <Diary back>
      <h1 className="title mb-7">자랑하기</h1>
      <div className="grid items-start gap-10 md:grid-cols-2">
        <div className="mx-auto w-full max-w-sm pt-3"><Scrap post={draft} view={view} playing={isShort} /></div>
        <div className="grid gap-6">
          <Choices legend="올릴 모습" value={lookId} onChange={setLookId} options={options.map(({ id, name }) => ({ value: id, label: name }))} />
          <Choices legend="모양" value={isShort ? "short" : "photo"} onChange={(value) => setIsShort(value === "short")} options={[{ value: "photo", label: "사진" }, { value: "short", label: "숏폼" }]} />
          <Choices legend="먼저 보일 모습" value={view} onChange={setView} options={views} />
          <Choices legend="종이" value={paper} onChange={setPaper} options={papers} />
          <label htmlFor="post-text" className="font-bold">한마디<textarea id="post-text" maxLength={200} value={text} onChange={(event) => setText(event.target.value)} className="field mt-2 !h-28 py-3" /></label>
          <Button disabled={!text.trim()} onClick={() => { put({ posts: [draft, ...posts] }); router.push(`/community/${draft.id}`); }}>올리기</Button>
        </div>
      </div>
    </Diary>
  );
}
export const NewPostPage = () => <MemberOnly needsBody path="/community/new">{(member) => <NewPost member={member} />}</MemberOnly>;
