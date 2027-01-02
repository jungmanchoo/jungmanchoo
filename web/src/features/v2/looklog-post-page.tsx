"use client";
import { ChevronRight, Pencil } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import { won } from "@/features/catalog/sample-products";
import { backIfFrom, BackLink, columnsStyle, LikeButton, lineButton, NicknameWindow, pageStyle, partTitle, quiet, SampleNote, Tags, textButton, useNicknameWindow, yellowButton } from "./looklog-parts";
import { pressSave, removeMine, useLooklog, usePosts } from "./looklog-store";
import { tellUnready } from "./notice";
import type { WornItem } from "./sample-looklog";
import { Icon } from "./icon";
import { TopBar } from "./shell";

/** 그 옷의 상품 상세로 간다. 상품 상세가 없는 예시 옷은 "준비 중"을 알린다. */
const ItemLink = ({ item, label, className, children }: { item: WornItem; label?: string; className: string; children: ReactNode }) => item.href
  ? <Link href={item.href} aria-label={label} className={`press ${className}`}>{children}</Link>
  : <button type="button" aria-label={label} onClick={() => tellUnready("이 옷의 상품 상세는")} className={className}>{children}</button>;

/** 룩 하나. 사진의 점을 누르면 그 옷을 알려 준다. */
export function LooklogPostPage({ id }: { id: string }) {
  const router = useRouter();
  const nicknameWindow = useNicknameWindow();
  const nickname = useLooklog((state) => state.nickname);
  const isSaved = useLooklog((state) => state.saved.includes(id));
  const found = usePosts().find((post) => post.id === id);
  // 지우면 목록으로 옮기는 동안 보던 룩이 사라져 보이지 않게, 처음 본 것을 그린다.
  const [post] = useState(found);
  const [pickedId, setPickedId] = useState<string>();
  const top = <TopBar title="룩로그" backTo="/v2/looklog" toLast />;
  if (!post) return <>{top}<div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-4 text-center text-[17px]"><h2 className={partTitle}>올린 룩이 없어요</h2><Link href="/v2/looklog" className={lineButton}>룩로그 보기</Link></div></>;

  const shown = post.isMine ? { ...post, who: nickname } : post;
  const picked = post.items.find((item) => item.id === pickedId);
  const remove = () => { removeMine(); router.replace("/v2/looklog?style=off"); };
  return (
    <>
      {top}
      <div className={`${pageStyle} pb-10`}>
        <BackLink href="/v2/looklog" onNavigate={backIfFrom("/v2/looklog")}>룩로그로 돌아가기</BackLink>
        <div className={columnsStyle}>
          <div className="relative">
            <img src={post.photo} alt={`${shown.who}의 룩 사진`} className="aspect-[300/380] w-full object-cover" />
            {post.items.map((item) => {
              const isOn = item === picked;
              return <button key={item.id} type="button" aria-pressed={isOn} aria-label={`${item.name} 정보 보기`} onClick={() => setPickedId(isOn ? undefined : item.id)} style={{ left: `${item.at[0]}%`, top: `${item.at[1]}%` }} className="group absolute -ml-5.5 -mt-5.5 grid size-11 place-items-center">
                <span className={`rounded-full shadow-[0_2px_8px_#0000004d] transition-[scale] group-hover:scale-115 ${isOn ? "size-7.5 border-3 border-ink bg-sun" : "size-5 border-5 border-white bg-ink"}`} />
              </button>;
            })}
            {picked && (
              <div role="status" className="enter absolute inset-x-3 bottom-3 flex items-center gap-3 rounded-[14px] bg-white p-2.5 shadow-[0_10px_28px_#00000040] lg:hidden">
                <img src={picked.photo} alt="" className="h-17.5 w-14.5 object-cover" />
                <p className="min-w-0 flex-1 leading-[1.35]"><span className={`block text-sm ${quiet}`}>{picked.brand}</span><b className="block truncate font-semibold">{picked.name}</b>{won(picked.price)}</p>
                <ItemLink item={picked} className={yellowButton}>상품 보기</ItemLink>
              </div>
            )}
          </div>
          <div className="flex min-w-0 flex-col gap-5.5 lg:gap-6.5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="flex items-center text-[23px] font-bold leading-[1.35] tracking-[-0.04em] lg:text-[26px]"><span className="min-w-0 wrap-anywhere">{shown.who}</span>{post.isMine && <button type="button" aria-label="닉네임 바꾸기" onClick={nicknameWindow.open} className={`-my-2 ml-0.5 grid size-11 shrink-0 place-items-center hover:text-ink ${quiet}`}><Pencil size={20} strokeWidth={1.8} /></button>}</h2>
                <div className="mt-0.5"><Tags post={shown} /></div>
              </div>
              <LikeButton post={shown} className="h-12 rounded-xl border-[1.5px] border-[#a39c94] px-4 hover:border-ink" />
            </div>
            {post.text && <p className="whitespace-pre-line leading-[1.7] wrap-anywhere lg:text-lg">{post.text}</p>}
            {!post.isMine && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <button type="button" aria-pressed={isSaved} onClick={() => pressSave(id)} className={`${lineButton} gap-2 ${isSaved ? "border-ink! bg-sun!" : ""}`}><Icon name="bookmark" className="size-5" />{isSaved ? "옷장에 저장했어요" : "옷장에 이 룩 저장"}</button>
                {isSaved && <Link href="/v2/closet?tab=book" className={`inline-flex items-center ${textButton}`}>내 옷장에서 보기</Link>}
              </div>
            )}
            {post.items.length > 0 && (
              <section>
                <h2 className={`border-b-[1.5px] border-ink pb-3 ${partTitle}`}>입은 옷<span className={`ml-2 text-[17px] font-normal tracking-[-0.02em] ${quiet}`}>{post.items.length}벌</span></h2>
                <ul>{post.items.map((item) => {
                  const isOn = item === picked;
                  return <li key={item.id}><ItemLink item={item} label={`${item.name} 상품 보기`} className={`flex w-full items-center gap-4 py-3 text-left lg:px-3 ${isOn ? "rounded-xl bg-[#fff6d6] px-3 shadow-[inset_0_0_0_2px_var(--color-ink)]" : "border-b border-ink/12 hover:bg-[#f8f8f8]"}`}>
                    <img src={item.photo} alt="" className="h-21.5 w-18 shrink-0 object-cover" />
                    <span className="min-w-0 flex-1"><span className={`block text-base ${quiet}`}>{item.brand}</span><span className="block font-semibold tracking-[-0.03em] lg:text-lg">{item.name}</span><b className="block">{won(item.price)}</b></span>
                    {isOn && <b className="whitespace-nowrap">상품 보기</b>}<ChevronRight size={18} className="shrink-0" />
                  </ItemLink></li>;
                })}</ul>
              </section>
            )}
            {post.isMine && <button type="button" onClick={remove} className={`self-start ${textButton}`}>이 룩 지우기</button>}
            <SampleNote>{post.isMine ? "예시 사진이에요. 올린 룩은 이 탭에서만 보이고 다른 사람에게는 보이지 않아요." : "사람과 옷, 좋아요는 모두 예시예요."}</SampleNote>
          </div>
        </div>
      </div>
      {post.isMine && nicknameWindow.isOpen && <NicknameWindow onClose={() => nicknameWindow.close()} onSaved={() => nicknameWindow.close()} />}
    </>
  );
}
