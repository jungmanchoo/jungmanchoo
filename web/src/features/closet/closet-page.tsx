"use client";
import { X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useAddToCart, useWishes } from "@/api/queries";
import { ProductPicture } from "@/features/catalog/product-card";
import type { Size } from "@/features/catalog/catalog-types";
import { canBuy, findProduct } from "@/features/catalog/products";
import { won } from "@/features/catalog/sample-products";
import type { AvatarGroup } from "@/features/fit/avatar-view";
import { bestFit, guessesLength, hemToSuggest, isShorts, knowsLength, MAX_HEM_CUT_CM, measureFit, UNKNOWN_FIT } from "@/features/fit/fit-rules";
import { subject } from "@/features/fit/fit-words";
import { useLists } from "@/features/fit/fitting-list";
import { GuessMark } from "@/features/fit/guess-mark";
import { mendText } from "@/features/fit/mending";
import { actGroups, pickScene, type Room, rooms } from "@/features/fit/scene";
import { Magnifier } from "@/features/fit/magnifier";
import { Mannequin } from "@/features/fit/mannequin";
import { alertNames } from "@/features/shell/wish-alert";
import { type Choice, type Slot, sameChoice, slotOf, useMyName, useShop } from "@/features/shell/shop-store";
import { LoadFailed } from "@/features/shell/loading";
import { Button, ButtonLink, Choices, Empty } from "@/features/shell/ui";
import { type Outfit, useLife, useMark } from "@/features/shell/life-store";
import { NeedsBody, refit, Worn } from "@/features/shell/parts";
import { useKept } from "@/features/shell/place";
import { shows } from "@/features/shell/unready";
import { showLooklog } from "@/features/community/looklog";
import { ClosetAvatar, ClosetCamera } from "./closet-avatar";
import { FriendPicker } from "./friend-picker";
import { useOwned } from "./use-owned";
import { WearableList } from "./wearable-list";

/** 이 화면을 떠나도 새로고침하기 전까지 기억하는 것. 웹캠 화면에 다녀와도 고른 목록과 동작, 장소가 그대로다. */
const chosen: Record<string, unknown> = {};
const poses = { stand: "서기", walk: "걷기", sit: "앉기" };
const lists = { wishes: "찜한 옷", owned: "가진 옷", recent: "최근 본 옷" };
type ListName = keyof typeof lists | "wearable";
const backdrops = {
  studio: { label: "스튜디오", background: "linear-gradient(#f4f2ef 0 82%, #e2ded8 82%)" },
  street: { label: "낮 거리", background: "linear-gradient(#bfe0f2 0 58%, #e9e4d8 58% 82%, #c9c5bd 82%)" },
  evening: { label: "저녁 불빛", background: "radial-gradient(circle at 70% 18%, #ffd9a0 0, #d58f6b 34%, #6d4c63 82%)" },
};
const stageHeight = "h-[clamp(420px,64vh,680px)] w-full";
const slotNames: Record<Slot, string> = { top: "상의", bottom: "하의", outer: "아우터" };

/** 3D 아바타 옆에서는 룩북에 그림 마네킹 대신 옷 사진을 보여 준다. */
const LookPictures = ({ outfit }: { outfit: Outfit }) => (
  <span className="flex h-24 items-center justify-center gap-1 rounded-lg bg-[#f1efec] p-1">{(["outer", "top", "bottom"] as Slot[]).flatMap((slot) => {
    const choice = outfit[slot];
    const product = choice && findProduct(choice.productId);
    return product ? [<ProductPicture key={slot} product={product} color={product.colors.find(({ name }) => name === choice.colorName)} className="h-full min-w-0 flex-1" />] : [];
  })}</span>
);

/** 아바타의 동작, 장소, 조명. 이름을 앞에 적고 한 줄씩 둔다. 입은 옷과 본 옷에 맞춰 고른 것에는 추천을 붙인다. */
const SceneRows = ({ rows }: { rows: { name: string; options: Record<string, string>; value: string; best?: string; onChange: (value: string) => void }[] }) => (
  <div className="mt-3 grid gap-1">{rows.map(({ name, options, value, best, onChange }) => (
    <div key={name} role="group" aria-label={name} className="flex items-start gap-3">
      <b className="w-8 shrink-0 text-[15px] leading-11 text-stone-600">{name}</b>
      <div className="flex min-w-0 flex-wrap gap-x-4">{Object.entries(options).map(([key, label]) => (
        <button key={key} type="button" aria-pressed={key === value} onClick={() => onChange(key)} className="min-h-11 whitespace-nowrap border-b-3 border-transparent font-medium text-stone-600 hover:text-ink aria-pressed:border-ink aria-pressed:font-bold aria-pressed:text-ink">{label}{key === best && <span className="ml-1 rounded-full border-2 border-ink bg-sun px-1.5 text-xs font-bold text-ink">추천</span>}</button>
      ))}</div>
    </div>
  ))}</div>
);

export function ClosetPage() {
  const router = useRouter();
  const { alerts, stopAlert } = useShop();
  const { member, recent, wearing, wear, photoAsked, set } = useShop();
  const { owned, isFetching, error, retry } = useOwned();
  const wishes = useWishes().data;
  const add = useAddToCart();
  const [list, setList] = useKept<ListName>(chosen, "list", "owned");
  const [backdrop, setBackdrop] = useState<keyof typeof backdrops>("studio");
  const { looks, photoClothes, friends, togetherId, put } = useLife();
  const [light, setLight] = useMark("closetLight");
  const [pose, setPose] = useState<keyof typeof poses>("stand");
  const name = useMyName();
  const [savedCount, setSavedCount] = useState(0);
  // 서버에 3D 목록이 없으면 그림 마네킹을 보여 준다.
  const { data: fittings, isPending: isFittingsPending } = useLists();
  const group = useRef<AvatarGroup>({ frames: new Set(), turned: null });
  const friend = shows.friends ? friends.find(({ id, shares }) => id === togetherId && shares) : undefined;
  // 아바타는 입은 옷과 본 옷에 어울리는 장소에서 어울리는 동작을 하며 시작한다. 손님이 고르면 웹캠 화면에 다녀와도 그대로 둔다.
  const scene = pickScene(Object.values(wearing).map((choice) => choice && findProduct(choice.productId)), [...recent, ...owned.map(({ productId }) => productId)].map((id) => findProduct(id)));
  const [pickedRoom, setRoom] = useKept<Room | "none" | null>(chosen, "room", null);
  const [pickedAct, setAct] = useKept<string | null>(chosen, "act", null);
  const [isGlowing, setIsGlowing] = useKept(chosen, "glow", false);
  const room = pickedRoom === "none" ? null : pickedRoom ?? scene.room, act = pickedAct ?? scene.act;
  const [selected, setSelected] = useState<Slot>(wearing.bottom ? "bottom" : wearing.top ? "top" : wearing.outer ? "outer" : "bottom");
  const wornCount = Object.values(wearing).filter(Boolean).length;
  // 주소에 목록이 있으면(내 옷을 넣고 오면 ?list=owned, 옛 /mirror에서 오면 ?list=wearable) 그 목록을 연다. 없으면 전에 보던 목록을, 처음이면 찜한 옷을 연다.
  const opened = useRef(false);
  useEffect(() => {
    if (!wishes || opened.current) return;
    opened.current = true;
    const asked = new URLSearchParams(window.location.search).get("list");
    if (asked === "owned" || asked === "wearable") setList(asked);
    else if (!("list" in chosen) && wishes.length > 0) setList("wishes");
  }, [wishes]);

  // 여러 벌을 담다가 하나가 품절이면 멈춘다. 다시 눌러도 앞에서 담은 옷을 또 담지 않게 적어 둔다.
  const added = useRef<Choice[]>([]);

  // 이 화면을 보는 중에 로그인이 끝나면 member가 비워진다. use로 시작하는 함수는 모두 여기보다 위에 둔다.
  if (!member && name) return <NeedsBody path="/closet" />;
  if (!member) return <div className="wrap pt-10"><Empty title="회원가입하면 내 몸에 입혀 볼 수 있어요"><div className="flex gap-2"><ButtonLink href="/join" tone="line" onClick={() => set({ returnTo: "/closet" })}>회원가입</ButtonLink><ButtonLink href="/login" onClick={() => set({ returnTo: "/closet" })}>로그인</ButtonLink></div></Empty></div>;

  const suggest = (productId: string): Choice => {
    const product = findProduct(productId)!;
    return { productId, size: bestFit(member.body, product, member.preference).garment.size, colorName: product.colors[0].name, hemCutCm: 0 };
  };
  // 오래전에 본 옷은 상품 정보가 이 브라우저에 남아 있지 않을 수 있다.
  const known = (id: string) => !!findProduct(id);
  const choices: Record<keyof typeof lists, Choice[]> = { wishes: (wishes ?? []).map(({ id }) => id).filter(known).map(suggest), owned: owned.filter(({ productId }) => known(productId)), recent: recent.filter(known).map(suggest) };
  const slots = (["outer", "top", "bottom"] as Slot[]).filter((slot) => wearing[slot] && known(wearing[slot].productId));
  const current = slots.find((slot) => slot === selected) ?? slots[0];
  const items = slots.map((slot) => {
    const choice = wearing[slot]!;
    const product = findProduct(choice.productId)!;
    return {
      garment: product.sizes.find((garment) => garment.size === choice.size)!,
      colorHex: product.colors.find((color) => color.name === choice.colorName)!.hex, detail: product.detail, hemCutCm: choice.hemCutCm,
    };
  });
  // 허리나 품을 고치기로 한 것만 다르면 같은 옷이다
  const isOwned = (choice: Choice) => owned.some((item) => sameChoice(item, { ...choice, mend: undefined }));
  const onSale = slots.map((slot) => wearing[slot]!).filter((choice) => canBuy(choice.productId));
  const isNew = slots.some((slot) => !isOwned(wearing[slot]!));
  // 새 옷이 있으면 가진 옷은 빼고 담는다. 모두 가진 옷이면 한 벌 더 살 수 있다.
  const buyable = isNew ? onSale.filter((choice) => !isOwned(choice)) : onSale;
  const buy = async () => {
    try {
      for (const item of buyable) {
        if (added.current.some((one) => sameChoice(one, item))) continue;
        await add.mutateAsync({ productId: item.productId, size: item.size, colorName: item.colorName, hemCutCm: item.hemCutCm });
        added.current.push(item);
      }
    } catch { return; }
    router.push("/cart");
  };

  const choice = current && wearing[current]!;
  const product = choice && findProduct(choice.productId)!;
  const garment = product && product.sizes.find((item) => item.size === choice.size)!;
  const fit = garment && measureFit(member.body, garment, member.preference);
  const change = (next: Partial<Choice>) => current && choice && wear(current, { ...choice, ...next });
  const hemNeeded = fit ? hemToSuggest(fit) : 0;
  // 넓은 화면에서는 오른쪽 위에, 휴대폰에서는 아바타 바로 아래에 둔다.
  const camera = fittings && <ClosetCamera lists={fittings} member={member} outfit={wearing} room={room} />;
  const shade = <span aria-hidden className="pointer-events-none absolute inset-0 z-1 bg-[#3b2a55]" style={{ opacity: (100 - Number(light || 100)) / 160 }} />;

  return (
    <div className="wrap pt-8">
      <div className="flex flex-wrap items-center justify-between gap-3"><h1 className="title">{member.name} 님의 옷장</h1><div className="flex flex-wrap gap-2"><ButtonLink href="/closet/add" tone="line" className="!min-h-11">내 옷 등록하기</ButtonLink><ButtonLink href="/care" tone="line" className="!min-h-11">수선 / 맞춤 제작</ButtonLink></div></div>
      {!photoAsked && (
        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-xl bg-sunlight px-5 py-4">
          <p className="max-w-2xl"><b>{fittings ? "적어 주신 키와 비슷한 아바타예요." : "적어 주신 키와 몸무게로 만든 마네킹이에요."}</b> <Link href="/report" className="font-bold underline underline-offset-4">사진을 올리면</Link> {fittings && "사이즈를 "}더 정확하게 맞춰 드려요.</p>
          <Button tone="line" onClick={() => set({ photoAsked: true })}>나중에 할게요</Button>
        </div>
      )}

      <div className="mt-6 grid items-start gap-6 lg:grid-cols-[250px_minmax(0,1fr)_330px]">
        <section aria-label="옷 고르기" className="order-2 min-w-0 lg:order-1">
          <div role="tablist" aria-label="옷 목록" className={`grid border-b border-stone-300 ${fittings ? "grid-cols-4 lg:grid-cols-2" : "grid-cols-3"}`}>
            {([...Object.entries(lists), ...(fittings ? [["wearable", "다른 옷"]] : [])] as [ListName, string][]).map(([name, label]) => (
              <button key={name} type="button" role="tab" aria-selected={list === name} onClick={() => setList(name)}
                className="-mb-px min-h-11 whitespace-nowrap border-b-4 border-transparent text-[15px] font-bold text-stone-500 aria-selected:border-ink aria-selected:text-ink">{label}</button>
            ))}
          </div>
          {list === "owned" && error && <div className="mt-3"><LoadFailed what="산 옷을" error={error} onRetry={retry} /></div>}
          {list === "wearable" ? <WearableList member={member} wearing={wearing} like={product} onWear={(choice, slot) => { wear(slot, choice); if (choice) setSelected(slot); }} /> : <><ul className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:max-h-[620px] lg:grid-cols-1 lg:overflow-y-auto">
            {choices[list].map((item) => {
              const row = findProduct(item.productId)!;
              const slot = slotOf(row.kind);
              const worn = wearing[slot];
              const on = !!worn && (list === "owned" ? sameChoice(worn, item) : worn.productId === item.productId);
              return (
                <li key={`${item.productId}${item.size}${item.colorName}${item.hemCutCm}`}>
                  <button type="button" aria-pressed={on} onClick={() => { wear(slot, on ? null : item); if (!on) setSelected(slot); }}
                    className="flex w-full items-center gap-3 rounded-xl border-2 border-stone-200 p-2 text-left hover:border-ink aria-pressed:border-ink aria-pressed:bg-sunlight">
                    <span className="h-18 w-15 shrink-0 rounded-lg bg-[#f1efec] p-1"><ProductPicture product={row} color={row.colors.find((color) => color.name === item.colorName)} className="size-full" /></span>
                    <span className="min-w-0"><b className="block leading-snug">{row.name}</b><span className="text-[15px] text-stone-600">{item.colorName}, {item.size}{item.hemCutCm > 0 && `, ${item.hemCutCm}cm 줄임`}</span></span>
                  </button>
                </li>
              );
            })}
          </ul>
          {choices[list].length === 0 && !(list === "owned" && (isFetching || error)) && <p className="py-8 text-center text-stone-600">{{ wishes: "하트를 누른 옷이 여기에 모여요.", owned: "산 옷이 여기에 모여요.", recent: "아직 본 옷이 없어요." }[list]}<br /><Link href="/" className="mt-2 inline-flex min-h-11 items-center font-bold text-ink underline underline-offset-4">쇼핑 계속하기</Link></p>}</>}
          {list === "owned" && photoClothes.length > 0 && (
            <ul aria-label="사진으로 넣은 옷" className="mt-3 grid grid-cols-3 gap-2 border-t border-stone-300 pt-3">
              {photoClothes.map(({ id, name, photo }) => (
                <li key={id} className="text-center text-sm">
                  <img src={photo} alt="" className="h-20 w-full rounded-lg bg-stone-100 object-contain" />
                  <span className="wrap-anywhere">{name}</span>
                  <button type="button" aria-label={`${name} 빼기`} onClick={() => put({ photoClothes: photoClothes.filter((cloth) => cloth.id !== id) })} className="block min-h-11 w-full font-bold underline underline-offset-4">빼기</button>
                </li>
              ))}
            </ul>
          )}
          <div hidden={looks.length === 0} className="mt-5 border-t border-stone-300 pt-3">
            <h2 className="font-bold">룩북</h2>
            <ul className="mt-2 grid grid-cols-3 gap-2">{looks.map((look) => <li key={look.id}><button type="button" onClick={() => { const mine = refit(member, look.outfit); (["outer", "top", "bottom"] as Slot[]).forEach((slot) => wear(slot, look.id === "look1" ? mine[slot] ?? null : look.outfit[slot] ?? null)); }} className="w-full rounded-xl border-2 border-stone-200 p-1 text-sm font-bold hover:border-ink">{fittings ? <LookPictures outfit={look.outfit} /> : <Worn body={member.body} outfit={look.outfit} label="" className="h-24 w-full" />}{look.name}{Object.values(look.outfit).map((choice) => choice?.mend && <span key={choice.productId} className="block text-xs font-medium text-stone-600">{mendText(choice)}</span>)}</button></li>)}</ul>
          </div>
          {shows.alerts && alerts.length > 0 && <ul aria-label="켜 둔 알림" className="mt-4 border-t border-stone-300 pt-2">{alerts.map((kind) => <li key={kind} className="flex items-center justify-between gap-2">새 {alertNames[kind].short} 알림 켜짐<button type="button" aria-label={`새 ${alertNames[kind].short} 알림 끄기`} onClick={() => stopAlert(kind)} className="min-h-11 px-2 font-bold underline underline-offset-4">끄기</button></li>)}</ul>}
        </section>

        <section aria-label="입은 모습" className="order-1 min-w-0 lg:order-2">
          {/* 돋보기는 그림을 한 벌 더 그려서 키우므로 3D에는 쓰지 않는다. */}
          {fittings || isFittingsPending ? <div className="relative overflow-hidden rounded-2xl bg-stone-100">
            {/* 아래에 붙는 설명 글까지 배경이 늘어나면 바닥이 발보다 내려간다. */}
            <div aria-hidden className={`absolute inset-x-0 top-0 ${stageHeight}`} style={{ background: backdrops[backdrop].background }} />
                        {!fittings ? <div className={stageHeight} /> : <div className={friend ? "grid grid-cols-2" : ""}>
              <ClosetAvatar isMe lists={fittings} member={member} outfit={wearing} pose={act} room={room} isGlowing={isGlowing} label="고른 옷을 입은 3D 아바타" group={group} className={stageHeight} />
              {friend && <ClosetAvatar lists={fittings} member={friend.member} outfit={refit(friend.member, wearing)} pose={act} room={room} isGlowing={isGlowing} label={`${subject(friend.member.name)} 같은 옷을 입은 3D 아바타`} group={group} className={stageHeight} />}
            </div>}
          </div> : <Magnifier>
          <div className="relative" style={{ background: backdrops[backdrop].background }}>
            {shade}
            <div className={friend ? "grid grid-cols-2 pt-14" : ""}>
            <Mannequin body={member.body} items={items} showHemLine={hemNeeded !== choice?.hemCutCm} label="고른 옷을 입은 모습" className={`${stageHeight} py-3`} />
            {friend && <Worn body={friend.member.body} outfit={refit(friend.member, wearing)} label={`${subject(friend.member.name)} 같은 옷을 입은 모습`} className={`${stageHeight} py-3`} />}
            </div>
            {pose !== "stand" && <p className="absolute inset-x-6 bottom-6 z-2 rounded-xl bg-ink/85 px-4 py-3 text-center font-bold text-white">{poses[pose]} 모습은 준비 중이에요</p>}
          </div>
          </Magnifier>}
          {!fittings && !isFittingsPending && <div className="mt-3 flex flex-wrap items-end justify-between gap-3">
            <Choices hideLegend legend="배경" value={backdrop} onChange={setBackdrop} options={(Object.keys(backdrops) as (keyof typeof backdrops)[]).map((value) => ({ value, label: backdrops[value].label }))} />
            <Choices hideLegend legend="자세" value={pose} onChange={setPose} options={(Object.keys(poses) as (keyof typeof poses)[]).map((value) => ({ value, label: poses[value] }))} />
            <label className="flex w-full items-center gap-3 font-medium">조명<input type="range" aria-label="조명" min={20} max={100} value={Number(light || 100)} onChange={(event) => setLight(event.target.value)} className="h-11 flex-1 accent-ink" /></label>
          </div>}
          {camera && <div className="mt-3 lg:hidden">{camera}</div>}
          {fittings && <SceneRows rows={[
            ...actGroups.map(([name, acts]) => ({ name, options: acts, value: act, best: scene.isDefault ? undefined : scene.act, onChange: setAct })),
            { name: "장소", options: { ...rooms, none: "배경 없음" }, value: room ?? "none", best: scene.isDefault ? undefined : scene.room, onChange: (value) => setRoom(value as Room | "none") },
            { name: "조명", options: { off: "기본 조명", on: "빛에 비추기" }, value: isGlowing ? "on" : "off", onChange: (value) => setIsGlowing(value === "on") },
          ]} />}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Button tone="line" disabled={wornCount === 0} onClick={() => { put({ looks: [{ id: crypto.randomUUID(), name: `내 룩 ${looks.filter(({ id }) => id !== "look1").length + 1}`, outfit: { ...wearing } }, ...looks] }); setSavedCount(savedCount + 1); }}>{savedCount > 0 ? `룩북에 ${savedCount}벌 저장했어요` : "룩북에 저장"}</Button>
            {showLooklog && <Button tone="line" disabled={wornCount === 0} onClick={() => router.push("/community/new")}>자랑하기</Button>}
            {shows.friends && <FriendPicker friends={friends} chosen={friend} onChoose={(togetherId) => put({ togetherId })} />}
          </div>
        </section>

        <section aria-label="입은 옷" className="order-3 min-w-0">
          {camera && <div className="mb-6 max-lg:hidden">{camera}</div>}
          {!choice || !product || !fit || !current ? <p className="rounded-xl bg-stone-100 px-5 py-10 text-center text-lg">옷을 누르면 {fittings ? "아바타가" : "마네킹이"} 입어요.</p> : <>
            {slots.length > 1 && <Choices hideLegend legend="살펴볼 옷" value={current} onChange={setSelected} options={slots.map((slot) => ({ value: slot, label: slotNames[slot] }))} />}
            <div className="mt-4 flex items-start justify-between gap-2">
              <div><p className="text-stone-600">{product.brand}</p><h2 className="text-2xl font-black"><Link href={`/products/${product.id}`} className="hover:underline hover:underline-offset-4">{product.name}</Link></h2><p className="text-lg">{isOwned(choice) ? `가진 옷${canBuy(product.id) ? `, ${won(product.salePrice)}` : ""}` : won(product.salePrice)}</p>{choice.mend && <p className="mt-1 font-bold">수선: {choice.mend}</p>}</div>
              <button type="button" aria-label={`${product.name} 벗기`} onClick={() => wear(current, null)} className="grid size-11 shrink-0 place-items-center rounded-full border-2 border-stone-300 hover:border-ink"><X size={20} /></button>
            </div>
            <div className="mt-4"><Choices legend="사이즈" value={choice.size} onChange={(size: Size) => change({ size, hemCutCm: 0, mend: undefined })} options={product.sizes.map(({ size }) => ({ value: size, label: size }))} /></div>
            {!fit.known && <p className="mt-5 rounded-xl bg-stone-100 px-4 py-3">이 사이즈는 치수를 다 알지 못해서 {UNKNOWN_FIT}.</p>}
            <dl className="mt-5 border-b border-stone-200">
              {fit.lines.map((line) => {
                const cutDone = line.label === "길이" && knowsLength(fit) && choice.hemCutCm > 0;
                const left = fit.tooLongCm - choice.hemCutCm;
                const text = !cutDone ? line.text : left > 1 ? `아직 ${left}cm 김` : left < -1 ? `${-left}cm 짧음` : "딱 맞음";
                return <div key={line.label} className="flex justify-between border-t border-stone-200 py-2 text-lg"><dt>{line.label}</dt><dd className={`font-bold ${text === "딱 맞음" || !(cutDone || line.warn) ? "" : "text-alert"}`}>{text}{line.guessed && <GuessMark />}</dd></div>;
              })}
            </dl>
            {fittings && <p className="mt-2 text-sm text-stone-600">핏은 아바타가 아니라 내 치수로 계산했어요.</p>}
            {garment.kind === "pants" && !isShorts(garment) && (
              <div className="mt-5">
                <label htmlFor="hem-cut" className="flex items-baseline justify-between font-bold">밑단 줄이기 <output className="text-2xl font-black">{choice.hemCutCm}cm</output></label>
                <input id="hem-cut" type="range" min={0} max={MAX_HEM_CUT_CM} step={1} value={choice.hemCutCm} onChange={(event) => change({ hemCutCm: Number(event.target.value) })} className="mt-1 h-11 w-full accent-ink" />
                {hemNeeded > 0 && choice.hemCutCm !== hemNeeded && <Button tone="yellow" className="w-full" onClick={() => change({ hemCutCm: hemNeeded })}>추천대로 {hemNeeded}cm 줄이기</Button>}
                {guessesLength(fit) && <p className="mt-3 rounded-lg bg-stone-100 px-4 py-3">안쪽 기장은 추정한 치수예요. 먼저 입어 보고 줄이세요.</p>}
                {choice.hemCutCm > 0 && <p className="mt-3 rounded-lg border-2 border-stone-300 px-4 py-3"><b>수선한 옷은 교환과 반품이 안 돼요.</b></p>}
              </div>
            )}
            {choice.hemCutCm === 0 && owned.some((item) => item.fromOrder && sameChoice(item, choice)) && <Link href="/me/orders" className="mt-3 inline-flex min-h-11 items-center font-bold underline underline-offset-4">주문 내역에서 반품하기</Link>}
          </>}
          {buyable.some(({ mend }) => mend) && <p className="mt-5 rounded-xl bg-sunlight px-4 py-3">{buyable.flatMap(({ mend }) => mend ?? []).join(", ")}, 이 수선은 장바구니에 담기지 않아요. 옷을 산 뒤 <b>수선 / 맞춤 제작</b>에서 맡길 수 있어요.</p>}
          {add.error && <p role="alert" className="mt-4 rounded-xl border-2 border-alert px-4 py-3 font-bold">담지 못했어요. {add.error.message}</p>}
          <Button className="mt-6 w-full" disabled={buyable.length === 0 || add.isPending} onClick={() => void buy()}>
            {buyable.length > 0 ? isNew ? "입은 옷 장바구니에 담기" : `${buyable.length > 1 ? `${buyable.length}벌` : "한 벌"} 더 담기` : slots.length > 0 && slots.every((slot) => isOwned(wearing[slot]!)) ? "이미 가진 옷" : "입은 옷 장바구니에 담기"}
          </Button>
        </section>
      </div>
    </div>
  );
}
