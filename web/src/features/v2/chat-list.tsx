"use client";
import { Plus, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useMyName } from "@/features/shell/shop-store";
import { useChatList } from "./chat-store";
import { Icon } from "./icon";
import { answerTo, chats, productOf } from "./sample-chat";

const headingStyle = "mb-1 mt-6.5 text-[15px] font-medium text-[#5c5650] lg:mt-4.5 lg:px-3";

/** 을, 를 */
const withObject = (word: string) => `‘${word}’${(word.charCodeAt(word.length - 1) - 0xac00) % 28 ? "을" : "를"}`;

function ChatRow({ id, title, note }: { id: string; title: string; note: string }) {
  const list = useChatList();
  const href = `/v2/chat/${id}`;
  return (
    <li><Link href={href} onClick={() => { list.closeFor(href); }} className="press flex items-center gap-3 border-b border-ink/12 py-2.5 hover:bg-ink/6 lg:rounded-[10px] lg:border-0 lg:px-3 lg:py-2">
      <span className="min-w-0 flex-1"><span className="block truncate font-bold">{title}</span><span className="block truncate text-[15px] text-[#77706a]">{note}</span></span>
      <Icon name="next" className="size-4 lg:hidden" />
    </Link></li>
  );
}

function Results({ word }: { word: string }) {
  const list = useChatList();
  const found = chats.flatMap(({ items }) => items).map((chat) => ({ ...chat, seen: (answerTo(chat).picks ?? []).map(({ id }) => productOf(id)).filter(({ name }) => name.includes(word)) })).filter(({ title, seen }) => seen.length > 0 || title.includes(word));
  const seen = [...new Set(found.flatMap((chat) => chat.seen))];
  if (found.length === 0) return <p className="py-4.5 text-[#5c5650] lg:px-3">검색 결과가 없어요</p>;
  return (
    <>
      {seen.length > 0 && <>
        <h2 className={headingStyle}>대화에서 본 옷 {seen.length}</h2>
        <ul className="no-bar flex gap-2.5 overflow-x-auto overflow-y-hidden py-1.5 lg:px-3">{seen.map(({ id, name, photo }) => {
          const href = `/v2/chat/${found.find((chat) => chat.seen.some((product) => product.id === id))!.id}`;
          return <li key={id} className="shrink-0"><Link href={`${href}?open=${id}`} onClick={() => list.closeFor(href)} className="press-card block w-27 text-[15px] font-medium leading-[1.3] lg:w-21"><img src={photo} alt="" className="mb-[7px] aspect-square w-full object-cover object-[50%_30%]" />{name}</Link></li>;
        })}</ul>
      </>}
      <h2 className={headingStyle}>대화 {found.length}</h2>
      <ul>{found.map(({ id, title, note, seen }) => <ChatRow key={id} id={id} title={title} note={seen[0] ? `${withObject(seen[0].name)} 추천받았어요` : note} />)}</ul>
    </>
  );
}

/** 지난 대화와 검색. 웹은 왼쪽 메뉴 옆의 칸에, 휴대폰은 화면 전체에 나온다. */
export function ChatList() {
  const isMember = useMyName() !== null;
  const [word, setWord] = useState("");
  return (
    <>
      <label className="flex h-13 items-center gap-2.5 rounded-full border border-[#8b847c] px-4.5 focus-within:border-ink lg:mr-[50px] lg:h-[46px] lg:rounded-[10px] lg:px-3.5">
        <Icon name="search" className="size-5" />
        <input enterKeyHint="search" value={word} onChange={(event) => setWord(event.target.value)} aria-label="대화나 옷 검색" placeholder="대화나 옷 검색" className="h-full min-w-0 flex-1 outline-none placeholder:text-[#5c5650]" />
      </label>
      {!isMember ? <p className="py-4.5 text-[#5c5650] lg:px-3">로그인하면 나눈 대화가 여기에 저장돼요</p>
        : word.trim() ? <Results word={word.trim()} />
        : <>{chats.map(({ when, items }) => <section key={when}><h2 className={headingStyle}>{when}</h2><ul>{items.map((chat) => <ChatRow key={chat.id} {...chat} />)}</ul></section>)}<p className="pt-5 text-[15px] text-[#5c5650] lg:px-3">새로 만드는 중인 화면이에요. 지난 대화는 예시예요.</p></>}
    </>
  );
}

/** 웹에서 왼쪽 메뉴 옆에 열리는 칸 */
export function ChatListPanel() {
  const list = useChatList();
  if (!list.isOpen) return null;
  return (
    <aside aria-label="지난 대화" className="sticky top-0 flex h-dvh w-[300px] shrink-0 flex-col border-r border-ink/12 px-4 pb-4 pt-5.5 max-lg:hidden">
      <div className="no-bar min-h-0 flex-1 overflow-y-auto"><ChatList /></div>
      <Link href="/v2/chat/new" onClick={() => list.closeFor("/v2/chat/new")} className="press mt-3 flex h-13 shrink-0 items-center justify-center gap-2 rounded-[10px] border border-ink font-bold hover:bg-ink/6"><Plus size={19} strokeWidth={2.3} />새 채팅</Link>
      <button type="button" aria-label="채팅 목록 닫기" onClick={() => list.setOpen(false)} className="absolute right-3 top-[23px] grid size-11 place-items-center rounded-full hover:bg-ink/6"><X size={23} /></button>
    </aside>
  );
}
