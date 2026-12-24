import { Heart, MessageCircle, Play } from "lucide-react";
import type { ReactNode } from "react";
import { ArView } from "@/features/fit/ar-view";
import { fakeNumber, type Paper, type Post, useLife, type View } from "@/features/shell/life-store";
import { Worn } from "@/features/shell/parts";

export const views: { value: View; label: string }[] = [{ value: "mannequin", label: "마네킹" }, { value: "ar", label: "AR" }];
export const papers: { value: Paper; label: string }[] = [
  { value: "magazine", label: "잡지" }, { value: "polaroid", label: "즉석 사진" }, { value: "note", label: "공책" }, { value: "stamp", label: "우표" }, { value: "news", label: "신문" },
];

/** 손으로 찢은 종이의 가장자리. 같은 key면 늘 같은 모양이 나온다. */
export function torn(key: string, depth = 7) {
  const cut = (side: string, index: number) => fakeNumber(`${key}${side}${index * 37}`, 0, depth * 10) / 10;
  const steps = Array.from({ length: 21 }, (_, index) => index);
  const top = steps.map((index) => `${index * 5}% ${cut("t", index)}px`);
  const right = steps.slice(1, -1).map((index) => `calc(100% - ${cut("r", index) / 2}px) ${index * 5}%`);
  const bottom = steps.map((index) => `${100 - index * 5}% calc(100% - ${cut("b", index)}px)`);
  const left = steps.slice(1, -1).map((index) => `${cut("l", index) / 2}px ${100 - index * 5}%`);
  return `polygon(${[...top, ...right, ...bottom, ...left].join(",")})`;
}

const tapes = ["#f4d35ecc", "#e79aa8cc", "#9cc5b5cc", "#d8c3a0dd", "#a9bfe0cc"];
export const Tape = ({ seed, className = "" }: { seed: string; className?: string }) => (
  <span aria-hidden className={`absolute z-10 h-6 w-20 ${className}`} style={{ rotate: `${fakeNumber(`${seed}tape`, -9, 9)}deg`, background: `repeating-linear-gradient(90deg, transparent 0 6px, #ffffff38 6px 9px), ${tapes[fakeNumber(`${seed}color`, 0, tapes.length - 1)]}`, clipPath: "polygon(0 0, 3% 20%, 0 40%, 3% 60%, 0 80%, 3% 100%, 97% 100%, 100% 80%, 97% 60%, 100% 40%, 97% 20%, 100% 0)" }} />
);

/** 잡지에서 오려 붙인 글자로 쓴 제목 */
const letterStyles = ["bg-sun font-cut", "bg-ink text-white font-serif-kr", "bg-[#d9483b] text-white font-cut", "bg-white font-serif-kr"];
export const CutTitle = ({ text }: { text: string }) => (
  <h1 aria-label={text} className="flex gap-1">
    {[...text].map((letter, index) => <span key={index} aria-hidden className="drop-shadow-[0_3px_2px_#0004]" style={{ rotate: `${[-5, 3, -2, 5][index % 4]}deg` }}><span className={`grid size-17 place-items-center text-[52px] leading-none sm:size-21 sm:text-[66px] ${letterStyles[index % 4]}`} style={{ clipPath: torn(`title${index}`, 5) }}>{letter}</span></span>)}
  </h1>
);

export const BoughtInk = ({ bought, className = "" }: { bought: boolean; className?: string }) => (
  <span className={`inline-block -rotate-6 whitespace-nowrap rounded-md border-2 px-1.5 text-sm font-black leading-6 ${bought ? "border-[#b3261e] text-[#b3261e]" : "border-[#27509b] text-[#27509b]"} ${className}`}>{bought ? "샀어요" : "입어 봤어요"}</span>
);

const magazineColors = ["#e4572e", "#2e86ab", "#f2b134", "#7a9e7e", "#d77a9b"];
const softColors = ["#cfdde6", "#ead3c3", "#d3ddc4", "#ded0e6"];

/** 룩로그에 붙이는 한 조각. 올린 사람이 고른 종이에 따라 모양이 다르다. */
export function Scrap({ post, big = false, playing = false, view = "mannequin", footer }: { post: Post; view?: View; big?: boolean; playing?: boolean; footer?: ReactNode }) {
  const paper = post.paper ?? papers[fakeNumber(post.id, 0, papers.length - 1)].value;
  const color = magazineColors[fakeNumber(`${post.id}m`, 0, 4)];
  const soft = softColors[fakeNumber(`${post.id}s`, 0, 3)];
  const figure = (size: string) => view === "ar" ? <ArView body={post.body} outfit={post.outfit} moving={playing} label={`${post.author} 님이 AR로 입은 모습`} className={big ? "h-[clamp(380px,60vh,580px)]" : size} /> : <Worn body={post.body} outfit={post.outfit} label={`${post.author} 님의 룩`} className={`cutout relative mx-auto w-full ${big ? "h-[clamp(380px,60vh,580px)]" : size} ${playing ? "turning" : ""}`} />;
  const name = <span className="whitespace-nowrap"><b>{post.author}</b> {post.heightCm}cm</span>;
  const words = big ? null : <span className="font-hand mt-1.5 line-clamp-3 text-[23px] leading-[1.12] sm:text-[27px]">{post.text}</span>;
  const short = post.isShort && !big && <span className="absolute bottom-2 right-2 grid size-10 place-items-center rounded-full bg-ink text-white"><Play size={18} className="fill-white" /></span>;

  const body = {
    magazine: (
      <span className="block bg-white p-[5px]" style={{ clipPath: torn(post.id, 8) }}>
        <span className="block" style={{ background: color, clipPath: torn(`${post.id}in`, 6) }}>
          <span className="relative block overflow-hidden px-2 pb-1 pt-4">
            {view === "mannequin" && <span aria-hidden className="font-cut absolute inset-y-0 left-0 text-center text-[64px] leading-none text-white [writing-mode:vertical-rl] sm:text-[96px]">{post.heightCm}</span>}
            {figure("h-60 sm:h-80")}{short}
          </span>
          <span className="block bg-white px-3 pb-4 pt-3"><span className="flex flex-wrap items-center justify-between gap-1">{name}<BoughtInk bought={post.bought} /></span>{words}{footer}</span>
        </span>
      </span>
    ),
    polaroid: (
      <span className="block bg-[#fffdf8] p-2.5 pb-4 sm:p-3.5">
        <span className="relative block overflow-hidden pt-3 shadow-[inset_0_0_14px_#0003]" style={{ background: `linear-gradient(160deg, ${soft}, #fff6)`, backgroundColor: soft }}>{figure("h-52 sm:h-72")}{short}</span>
        <span className="mt-3 flex flex-wrap items-center justify-between gap-1">{name}<BoughtInk bought={post.bought} /></span>{words}{footer}
      </span>
    ),
    note: (
      <span className="note-lines block pb-4 pl-9 pr-2 pt-5" style={{ clipPath: torn(post.id, 6) }}>
        <span className="relative block">{figure("h-52 sm:h-72")}{short}</span>
        <span className="mt-1 flex flex-wrap items-center justify-between gap-1">{name}<BoughtInk bought={post.bought} /></span>{words}{footer}
      </span>
    ),
    stamp: (
      <span className="stamp-edge relative isolate block p-4">
        <span className="relative block border-2 border-ink/70" style={{ background: soft }}>
          {view === "mannequin" && <span aria-hidden className="font-serif-kr absolute left-2 top-1 text-3xl sm:text-4xl">{post.heightCm}</span>}
          <span className={`block ${view === "mannequin" ? "pt-4" : ""}`}>{figure("h-52 sm:h-68")}</span>{short}
        </span>
        <span className="mt-2 flex flex-wrap items-center justify-between gap-1">{name}<BoughtInk bought={post.bought} /></span>{words}{footer}
      </span>
    ),
    news: (
      <span className="block bg-[#e9e6dd] px-3 pb-5 pt-4" style={{ clipPath: torn(post.id, 9) }}>
        <span className="flex items-center justify-between border-y-2 border-ink py-1 text-sm">{name}</span>
        {!big && <span className="font-serif-kr mt-2 block text-xl leading-snug sm:text-[26px]">{post.text}</span>}
        <span className="dots relative mt-2 block pt-2">{figure("h-52 sm:h-72")}{short}</span>
        <span className="mt-2 block"><BoughtInk bought={post.bought} /></span>{footer}
      </span>
    ),
  }[paper];

  return (
    <span className="relative block" style={{ rotate: big ? "-1.2deg" : `${fakeNumber(`${post.id}turn`, -22, 22) / 10}deg` }}>
      <Tape seed={post.id} className="-top-2.5 left-1/2 -ml-10" />
      <span className="block drop-shadow-[0_4px_5px_#0003]">{body}</span>
    </span>
  );
}

export function Counts({ post }: { post: Post }) {
  const talk = useLife((state) => state.comments[post.id]?.length ?? 0);
  const wanted = useLife((state) => state.marks[`want:${post.id}`]);
  return <span className="mt-2 flex items-center gap-3 text-sm font-bold"><span className="flex items-center gap-1"><Heart size={17} aria-label="좋아요" className={wanted ? "fill-[#d9483b] text-[#d9483b]" : ""} />{post.wants + (wanted ? 1 : 0)}</span><span className="flex items-center gap-1"><MessageCircle size={17} aria-label="댓글" />{talk}</span></span>;
}
