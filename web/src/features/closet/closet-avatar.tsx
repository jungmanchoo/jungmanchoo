"use client";
import { Rotate3d } from "lucide-react";
import type { RefObject } from "react";
import { FeelPanel } from "./feel-panel";
import { type AvatarGroup, AvatarView, type Pose } from "@/features/fit/avatar-view";
import { type Dressed, dressUp } from "@/features/fit/dress-up";
import { CameraButtons, outfitHref } from "@/features/fit/fitting-link";
import { mendText } from "@/features/fit/mending";
import type { Room } from "@/features/fit/scene";
import { isSimilar, type Lists, sizesFor } from "@/features/fit/fitting-list";
import type { Outfit } from "@/features/shell/life-store";
import { ButtonLink } from "@/features/shell/ui";
import { type Choice, type Member, slotOf } from "@/features/shell/shop-store";

const reasonOf = ({ why, choice, sizes }: Dressed["missing"][number]) => ({
  together: "함께 고른 옷과는 같이 입혀 볼 수 없어요",
  size: `${choice.size} 사이즈는 아직 3D로 입혀 볼 수 없어요. ${sizes.join(", ")}만 돼요`,
  none: "아직 3D로 입혀 볼 수 없어요",
})[why];

/** 옷장에서 고른 옷을 함께 입은 3D 아바타. 입히지 못한 옷은 빼고 보여 주고, 까닭을 아래에 적는다. */
export function ClosetAvatar({ lists, member, outfit, pose, room, isGlowing, label, isMe = false, group, className, onShown, hasFeel = false, hasSpace = false }: { hasFeel?: boolean; hasSpace?: boolean; onShown?: () => void; lists: Lists; member: Member; outfit: Outfit; pose: Pose; room: Room | null; isGlowing: boolean; label: string; isMe?: boolean; group: RefObject<AvatarGroup>; className: string }) {
  const dressed = dressUp(lists, member, outfit);
  if (!dressed) return <p className={`grid place-items-center px-4 text-center ${className}`}>아직 비슷한 체형의 3D 아바타가 없어요.</p>;
  const { body, top, bottom, shown, missing } = dressed;
  const mended = shown.find(({ choice }) => choice.mend);
  // 옆에 적는 핏은 손님의 치수로 계산한다. 아바타의 체형이 다르면 아바타로 잰 숫자를 함께 보여 주지 않는다.
  const isLikeMe = isSimilar(dressed, member);
  const notes = !isMe ? [] : [
    shown.some(({ choice }) => choice.hemCutCm > 0) && "줄인 밑단은 아바타에 보이지 않아요.",
    mended && "허리와 품을 고친 모습은 옷장 아바타에 보이지 않아요. 웹캠 화면에서 볼 수 있어요.",
    // 3D 목록에는 어느 색으로 만들었는지 적혀 있지 않다.
    shown.some(({ product }) => product.colors.length > 1) && "아바타의 옷 색은 고른 색과 다를 수 있어요.",
    hasFeel && !isLikeMe && shown.length > 0 && `색은 내 체형이 아니라 키 ${body.heightCm}cm 아바타로 계산했어요.`,
    (hasFeel || hasSpace) && shown.length > 0 && "착용감과 여유는 3D로 계산한 값이라 실제로 입었을 때와 다를 수 있어요.",
  ].filter((note) => typeof note === "string");
  return (
    <div className="min-w-0">
      <div className="relative">
        <AvatarView bodyId={body.id} wearing={top ? { ...top, lower: bottom } : bottom} pose={pose} room={room} isGlowing={isGlowing} label={label} group={group} className={className} onShown={onShown} hasFeel={hasFeel && shown.length > 0} hasSpace={hasSpace && shown.length > 0} hidesNumbers={isMe && !isLikeMe} />
        {isMe && isLikeMe && (hasFeel || hasSpace) && shown.length > 0 && <FeelPanel group={group} />}
      </div>
      <div className="px-3 py-2.5 text-center text-sm">
        <p><Rotate3d aria-hidden size={16} className="mr-1 inline align-[-3px]" />{isMe && isLikeMe ? `나와 비슷한 체형(키 ${body.heightCm}cm)` : `키 ${body.heightCm}cm 아바타`}</p>
        {missing.map((item) => <p key={item.product.id} className="mt-1"><b>{item.product.name}</b><br />{reasonOf(item)}.</p>)}
        {notes.map((note) => <p key={note} className="mt-1 text-stone-600">{note}</p>)}
      </div>
    </div>
  );
}

/** 지금 아바타가 입은 옷의 사이즈 비교로 가는 단추. 그 몸에 입혀 둔 사이즈가 하나뿐이면 견줄 것이 없어 나오지 않는다. */
export function ClosetCompare({ lists, member, outfit, choice }: { lists: Lists; member: Member; outfit: Outfit; choice: Choice }) {
  const dressed = dressUp(lists, member, outfit);
  const piece = dressed?.shown.find((one) => one.choice === choice);
  if (!dressed || !piece) return null;
  const sizes = sizesFor(lists, piece.product, dressed.body.id);
  if (sizes.size < 2) return null;
  return <ButtonLink tone="line" className="mt-3 w-full" href={`/products/${choice.productId}/fitting?${new URLSearchParams({ body: dressed.body.id, garment: lists.products[choice.productId].garment, size: sizes.get(choice.size)!, color: choice.colorName, from: "closet" })}`}>사이즈 비교</ButtonLink>;
}

/** 지금 입은 옷 그대로 웹캠을 켜는 단추. 3D로 입힌 옷이 없으면 나오지 않는다. */
export function ClosetCamera({ lists, member, outfit, room }: { lists: Lists; member: Member; outfit: Outfit; room: Room | null }) {
  const dressed = dressUp(lists, member, outfit);
  if (!dressed?.shown.length) return null;
  const { body, top, bottom, shown } = dressed;
  const mended = shown.find(({ choice }) => choice.mend);
  return <CameraButtons hrefOf={(start) => `${outfitHref(shown[0].product.id, body.id, top, bottom, start, mended && { text: mendText(mended.choice), isTop: slotOf(mended.product.kind) !== "bottom" })}&from=closet&place=${room ?? "none"}`} />;
}
