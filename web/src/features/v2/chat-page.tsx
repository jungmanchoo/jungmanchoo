"use client";
import { Plus } from "lucide-react";
import Link from "next/link";
import { useMyName } from "@/features/shell/shop-store";
import { ChatList, ChatListPanel } from "./chat-list";
import { PhoneNewChat } from "./chat-talk";
import { useHomeSample } from "./home-page";
import { HeroPart } from "./home-parts";
import { guestHome, memberHome } from "./sample-home";
import { TopBar } from "./shell";

/** 웹은 채팅 목록과 큰 그림, 휴대폰은 채팅 목록만 나온다. */
export function ChatHome() {
  const { hero } = useHomeSample();
  return (
    <div className="lg:flex">
      <ChatListPanel />
      <div className="min-w-0 flex-1 max-lg:hidden"><HeroPart hero={hero} isChat /></div>
      <div className="lg:hidden">
        <TopBar title="채팅" />
        <div className="px-4 pb-28 pt-4"><ChatList /></div>
        <Link href="/v2/chat/new" className="press fixed bottom-[calc(16px+env(safe-area-inset-bottom))] right-4 flex h-13.5 items-center gap-2.5 rounded-full bg-ink pl-4 pr-5 text-[17px] font-bold text-white shadow-[0_12px_30px_#00000045]"><Plus size={20} strokeWidth={2.4} />새 채팅</Link>
      </div>
    </div>
  );
}

export function NewChat() {
  const name = useMyName();
  return (
    <>
      <div className="flex max-lg:hidden"><ChatListPanel /><div className="min-w-0 flex-1"><HeroPart hero={(name ? memberHome(name) : guestHome).hero} isChat hasQuestions={false} /></div></div>
      <PhoneNewChat />
    </>
  );
}
