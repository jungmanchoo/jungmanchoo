"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ClosetChat } from "./closet-chat";
import { BagWindow, ExitWindow, PhotoWindow } from "./closet-windows";
import { ClosetList } from "./closet-list";
import { useClosetPlace } from "./closet-place";
import { ClosetRoom, type Popup, Wall } from "./closet-room";
import { tellUnready } from "./notice";
import { closetItems, firstLook, lookOf, themeStyle } from "./sample-closet";

/** 새 디자인의 내 옷장. 웹은 왼쪽이 방이고 오른쪽이 옷장, 휴대폰은 방 위로 옷장이 올라온다. 아직 모양만 있다(docs/specs/web-v2.md의 "내 옷장"). */
export function ClosetPage() {
  const place = useClosetPlace();
  const router = useRouter();
  const [worn, setWorn] = useState(firstLook);
  const [size, setSize] = useState(firstLook.pieces[0].size);
  const [popup, setPopup] = useState<Popup>();
  const [isFolded, setFolded] = useState(false);
  /** 방금 담은 옷의 이름. "담았어요"는 정말 담은 옷에만 보여 준다. */
  const [bagged, setBagged] = useState<string[]>([]);
  const [isListening, setListening] = useState(false);
  const inChat = place.open === "chat";
  const wear = (id: string, keepsSize = false) => { const next = lookOf(id); setWorn(next); setPopup(undefined); if (!keepsSize) setSize(next.pieces[0].size); };
  const toggle = (name: Popup) => setPopup(popup === name ? undefined : name);
  const bagTop = () => { const { name } = worn.pieces[0]; if (popup === "bag" && bagged.includes(name)) setPopup(undefined); else { setBagged([name]); setPopup("bag"); } };
  const isMic = isListening && place.isMirror;
  // 휴대폰은 말로 묻는 동안 옷장을 접고, 끄면 되돌린다. 대화는 접힌 자리에 펼친다.
  const isLow = (isFolded || isMic) && !inChat;
  const fold = (folded: boolean) => { setFolded(folded); setListening(false); setPopup(undefined); if (inChat) place.close(); };
  const openPhoto = () => { setPopup(undefined); place.show("photo"); };

  return (
    <div style={themeStyle(worn.theme)} className={`closet relative h-dvh overflow-hidden bg-(--deep) lg:grid lg:min-h-[620px] ${isLow ? "[--sheet:calc(130px+env(safe-area-inset-bottom))]" : "[--sheet:min(55%,calc(100%-370px))] [@media(height<=740px)]:[--sheet:min(55%,calc(100%-330px))]"} ${isFolded ? "lg:[--middle:50%]" : "lg:grid-cols-[minmax(0,1fr)_320px] lg:[--middle:calc(50%-160px)]"}`}>
      <h1 className="sr-only">내 옷장</h1>
      <Wall isMirror={place.isMirror} />
      <ClosetRoom worn={worn} size={size} popup={popup} onToggle={toggle} isFolded={isFolded} isLow={isLow} onFold={fold} isMic={isMic} place={place}
        onMic={() => { setPopup(undefined); setListening(!isMic); if (!isMic) tellUnready("말로 묻기는"); }}
        onMirror={(on) => { setPopup(undefined); setListening(false); place.showMirror(on); }} onPhoto={openPhoto} />
      <ClosetList items={closetItems(worn)} worn={worn} size={size} isFolded={isFolded} isLow={isLow} isHidden={inChat} place={place} isInBag={popup === "bag" && bagged.includes(worn.pieces[0].name)}
        onFold={() => fold(true)} onWear={wear} onSize={(next) => { setSize(next); setPopup(undefined); }} onBag={bagTop} />
      {inChat && <ClosetChat key={worn.id} worn={worn} isFolded={isFolded} isBagged={popup === "bag"} onUndo={() => setPopup(undefined)} onClose={place.close} onSimilar={() => { setPopup(undefined); setFolded(false); place.showSimilar(worn.id); }} />}
      {place.open === "bag" && <BagWindow worn={worn} size={size} onClose={place.close} onDone={(names) => { place.close(); setBagged(names); setPopup("bag"); }} />}
      {place.open === "exit" && <ExitWindow worn={worn} onClose={place.close} onLeave={place.leave} />}
      {place.open === "photo" && <PhotoWindow worn={worn} onClose={place.close} onShare={() => router.replace("/v2/looklog/new")} />}
    </div>
  );
}
