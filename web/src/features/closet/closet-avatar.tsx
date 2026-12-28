"use client";
import { Rotate3d } from "lucide-react";
import type { RefObject } from "react";
import { type AvatarGroup, AvatarView, type Pose } from "@/features/fit/avatar-view";
import { type Dressed, dressUp } from "@/features/fit/dress-up";
import { CameraButtons, outfitHref } from "@/features/fit/fitting-link";
import { isSimilar, type Lists } from "@/features/fit/fitting-list";
import type { Outfit } from "@/features/shell/life-store";
import type { Member } from "@/features/shell/shop-store";

const reasonOf = ({ why, choice, sizes }: Dressed["missing"][number]) => ({
  together: "함께 고른 옷과는 같이 입혀 볼 수 없어요",
  size: `${choice.size} 사이즈는 아직 3D로 입혀 볼 수 없어요. ${sizes.join(", ")}만 돼요`,
  none: "아직 3D로 입혀 볼 수 없어요",
})[why];

/** 옷장에서 고른 옷을 함께 입은 3D 아바타. 입히지 못한 옷은 빼고 보여 주고, 까닭을 아래에 적는다. */
export function ClosetAvatar({ lists, member, outfit, pose, label, isMe = false, group, className }: { lists: Lists; member: Member; outfit: Outfit; pose: Pose; label: string; isMe?: boolean; group: RefObject<AvatarGroup>; className: string }) {
  const dressed = dressUp(lists, member, outfit);
  if (!dressed) return <p className={`grid place-items-center px-4 text-center ${className}`}>아직 비슷한 체형의 3D 아바타가 없어요.</p>;
  const { body, top, bottom, shown, missing } = dressed;
  const notes = !isMe ? [] : [
    shown.some(({ choice }) => choice.hemCutCm > 0) && "줄인 밑단은 아바타에 보이지 않아요.",
    // 3D 목록에는 어느 색으로 만들었는지 적혀 있지 않다.
    shown.some(({ product }) => product.colors.length > 1) && "아바타의 옷 색은 고른 색과 다를 수 있어요.",
  ].filter((note) => note !== false);
  return (
    <div className="min-w-0">
      <AvatarView bodyId={body.id} wearing={top ? { ...top, lower: bottom } : bottom} pose={pose} label={label} group={group} className={className} />
      <div className="px-3 py-2.5 text-center text-sm">
        <p><Rotate3d aria-hidden size={16} className="mr-1 inline align-[-3px]" />{isMe && isSimilar(dressed, member) ? `나와 비슷한 체형(키 ${body.heightCm}cm)` : `키 ${body.heightCm}cm 아바타`}</p>
        {missing.map((item) => <p key={item.product.id} className="mt-1"><b>{item.product.name}</b><br />{reasonOf(item)}.</p>)}
        {notes.map((note) => <p key={note} className="mt-1 text-stone-600">{note}</p>)}
      </div>
      {isMe && shown.length > 0 && <div className="relative z-2 px-3 pb-3"><CameraButtons hrefOf={(start) => outfitHref(shown[0].product.id, body.id, top, bottom, start)!} /></div>}
    </div>
  );
}
