"use client";
import { Check, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { backIfFrom, BackLink, columnsStyle, lineButton, NicknameWindow, pageStyle, pageTitle, partTitle, quiet, SampleNote, textButton, useNicknameWindow, yellowButton } from "./looklog-parts";
import { addMine, useLooklog } from "./looklog-store";
import { PhoneBar } from "./order-parts";
import { myLook } from "./sample-looklog";
import { TopBar } from "./shell";

/** 옷장에서 찍은 내 룩을 올린다. 사진과 소개 글, 태그는 예시다. */
export function LooklogNewPage() {
  const router = useRouter();
  const nicknameWindow = useNicknameWindow();
  const isNicknameAsked = useLooklog((state) => state.isNicknameAsked);
  const [draft, setDraft] = useState(0);
  /** 손님이 고친 글. 고치지 않았으면 초안을 보여 준다. */
  const [edited, setEdited] = useState<string>();
  const [cutTags, setCutTags] = useState<string[]>([]);
  const [hiddenIds, setHiddenIds] = useState<string[]>([]);
  const text = edited ?? myLook.drafts[draft];
  const tags = myLook.tags.filter((tag) => !cutTags.includes(tag));
  const send = () => {
    addMine({ text: text.trim(), tags, itemIds: myLook.items.map(({ id }) => id).filter((id) => !hiddenIds.includes(id)) });
    // 올린 룩이 조건에 가려지지 않게 모든 룩을 보여 준다.
    router.replace("/v2/looklog?style=off");
  };
  const press = () => { if (isNicknameAsked) send(); else nicknameWindow.open(); };
  const actions = (
    <div className="flex gap-2 lg:gap-2.5">
      <Link href="/v2/closet" onNavigate={backIfFrom("/v2/closet")} className={`${lineButton} h-13.5! lg:h-14!`}>나중에 하기</Link>
      <button type="button" onClick={press} className={`${yellowButton} h-13.5! flex-1 lg:h-14! lg:text-lg`}>룩로그에 올리기</button>
    </div>
  );
  return (
    <>
      <TopBar title="룩 올리기" backTo="/v2/closet" toLast />
      <div className={`${pageStyle} pb-[calc(112px+env(safe-area-inset-bottom))]`}>
        <BackLink href="/v2/closet" onNavigate={backIfFrom("/v2/closet")}>내 옷장으로 돌아가기</BackLink>
        <h1 className={`${pageTitle} max-lg:hidden`}>룩 올리기</h1>
        <div className={columnsStyle}>
          <img src={myLook.photo} alt="내가 입은 모습" className="aspect-[300/380] w-full object-cover max-lg:mx-auto max-lg:w-55" />
          <div className="flex min-w-0 flex-col gap-5.5 lg:gap-6.5">
            <section className="grid gap-2.5">
              <div className="flex items-center justify-between gap-3"><h2 className={partTitle}>소개 글</h2><button type="button" onClick={() => { setEdited(undefined); setDraft((draft + 1) % myLook.drafts.length); }} className={lineButton}>AI로 다시 쓰기</button></div>
              <textarea value={text} onChange={(event) => setEdited(event.target.value)} aria-label="소개 글" placeholder="어떤 날 입기 좋은지 적어보세요" maxLength={500} className="field-sizing-content min-h-32 w-full resize-y rounded-xl border-[1.5px] border-[#a39c94] bg-white px-4 py-3.5 placeholder:text-[#6b645d] lg:min-h-26" />
              <p className={`text-base ${quiet}`}>{edited === undefined ? "AI가 입은 옷을 보고 쓴 초안이에요. 마음대로 고쳐보세요" : "직접 고친 글이에요"}</p>
            </section>
            <section className="grid gap-2.5">
              <div><h2 className={partTitle}>AI가 붙인 태그</h2><p className={`text-base ${quiet}`}>{tags.length ? "입은 옷을 보고 붙였어요. 맞지 않으면 빼주세요" : "태그 없이 올려요"}</p></div>
              <div className="flex flex-wrap items-center gap-2">
                {tags.map((tag) => <span key={tag} className="flex h-11 items-center rounded-full bg-[#f2f2f2] pl-4 font-semibold">#{tag}<button type="button" aria-label={`${tag} 태그 빼기`} onClick={() => setCutTags([...cutTags, tag])} className="grid h-11 w-10.5 place-items-center"><X size={16} strokeWidth={2.4} /></button></span>)}
                {cutTags.length > 0 && <button type="button" onClick={() => setCutTags([])} className={textButton}>뺀 태그 되돌리기</button>}
              </div>
            </section>
            <section>
              <div className="border-b-[1.5px] border-ink pb-3"><h2 className={partTitle}>함께 보여줄 옷</h2><p className={`text-base ${quiet}`}>사람들이 누르면 상품 정보가 나와요</p></div>
              <ul>{myLook.items.map((item) => (
                <li key={item.id} className="border-b border-ink/12"><label className="flex cursor-pointer items-center gap-3.5 py-[11px] text-lg font-medium">
                  <input type="checkbox" checked={!hiddenIds.includes(item.id)} onChange={({ target }) => setHiddenIds(target.checked ? hiddenIds.filter((id) => id !== item.id) : [...hiddenIds, item.id])} className="peer sr-only" />
                  <span aria-hidden className="grid size-6.5 shrink-0 place-items-center rounded-full border-[1.5px] border-[#8b847c] text-transparent peer-checked:border-ink peer-checked:bg-ink peer-checked:text-sun peer-focus-visible:outline-3 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[#1d6fd8]"><Check size={18} strokeWidth={3} /></span>
                  <img src={item.photo} alt="" className="h-17 w-14 object-cover" />{item.name}
                </label></li>
              ))}</ul>
            </section>
            <p className="rounded-xl bg-[#f2f2f2] px-4.5 py-[15px] text-[#3d3730]">키와 몸무게는 다른 사람에게 보이지 않아요. 비슷한 체형을 찾을 때만 써요.</p>
            <SampleNote>사진과 글, 태그는 예시예요. 올려도 이 탭에서만 보이고 다른 사람에게는 보이지 않아요.</SampleNote>
            <div className="max-lg:hidden">{actions}</div>
          </div>
        </div>
      </div>
      <PhoneBar>{actions}</PhoneBar>
      {nicknameWindow.isOpen && <NicknameWindow isPosting onClose={() => nicknameWindow.close()} onSaved={() => { useLooklog.setState({ isNicknameAsked: true }); nicknameWindow.close(send); }} />}
    </>
  );
}
