"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { SERVER } from "@/api/server";
import type { GarmentKind } from "@/features/catalog/catalog-types";
import { kindNames } from "@/features/catalog/listing";
import { shrink } from "@/features/member/shrink";
import { useLife } from "@/features/shell/life-store";
import { MemberOnly, Page } from "@/features/shell/parts";
import { Button, Choices } from "@/features/shell/ui";

/** 옷장에서 작게만 보여 주고, 브라우저 저장 공간이 작아서 많이 줄인다. */
const PHOTO_SIDE = 480;

/** 입던 옷 등록. 고른 사진, 종류, 이름만 이 브라우저에 둔다. 종류는 옷장에서 비슷한 옷을 추천할 때 쓴다. 치수를 모르므로 아바타에는 입히지 않는다. */
function Add() {
  const router = useRouter();
  const [photo, setPhoto] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [kind, setKind] = useState<GarmentKind | null>(null);
  const [problem, setProblem] = useState("");
  const [isSaved, setIsSaved] = useState(false);
  const choose = async (file: File) => {
    setProblem("");
    try {
      setPhoto(shrink(await createImageBitmap(file), PHOTO_SIDE));
    } catch {
      setProblem("이 사진을 열지 못했어요. JPG나 PNG 사진을 골라 주세요.");
    }
  };
  const save = () => {
    if (!photo || !kind) return;
    const { photoClothes, put } = useLife.getState();
    try {
      put({ photoClothes: [{ id: crypto.randomUUID(), name: name.trim(), photo, kind }, ...photoClothes] });
    } catch {
      // 저장 공간이 차면 화면에만 남았다가 사라지므로 되돌린다.
      put({ photoClothes });
      setProblem("이 브라우저에 사진을 더 넣을 자리가 없어요. 옷장에서 다른 사진을 뺀 뒤 다시 해 주세요.");
      return;
    }
    // 옷장으로 옮겨 가는 동안 다시 눌러도 또 넣지 않는다.
    setIsSaved(true);
    router.push("/closet?list=owned");
  };
  return (
    <Page narrow title="입던 옷 추가하기" back={{ href: "/closet", label: "내 옷장" }}>
      <p className="text-lg">가지고 있는 옷의 사진을 옷장에 넣어 두면 비슷한 옷을 추천해 드려요. {SERVER ? "사진은 이 브라우저에만 저장하고, 로그아웃하면 지워져요." : "사진은 이 브라우저에만 저장해요."} 아바타에는 입혀 볼 수 없어요.</p>
      <form className="mt-6 grid max-w-md gap-5" onDragOver={(event) => event.preventDefault()} onDrop={(event) => { event.preventDefault(); const file = event.dataTransfer.files[0]; if (file) void choose(file); }} onSubmit={(event) => { event.preventDefault(); save(); }}>
        {photo && <img src={photo} alt="고른 옷 사진" className="h-72 w-full rounded-2xl bg-stone-100 object-contain" />}
        <label className={`press inline-flex cursor-pointer items-center justify-center rounded-xl border-2 border-ink bg-white px-5 ${photo ? "min-h-13" : "min-h-40 border-dashed"} font-bold focus-within:outline-3 focus-within:outline-offset-2`}>{photo ? "다른 사진 고르기" : "사진을 끌어다 놓거나 눌러서 고르기"}<input type="file" accept="image/*" className="sr-only" onChange={(event) => { const file = event.target.files?.[0]; if (file) void choose(file); event.target.value = ""; }} /></label>
        {problem && <p role="alert" className="font-bold">{problem}</p>}
        <Choices legend="옷 종류" value={kind} onChange={setKind} options={(Object.keys(kindNames) as GarmentKind[]).map((value) => ({ value, label: kindNames[value] }))} />
        <label htmlFor="cloth-name" className="font-bold">옷 이름<input id="cloth-name" maxLength={16} value={name} onChange={(event) => setName(event.target.value)} className="field mt-2" /></label>
        <Button type="submit" disabled={!photo || !kind || !name.trim() || isSaved}>옷장에 넣기</Button>
      </form>
    </Page>
  );
}
export const ClosetAddPage = () => <MemberOnly needsBody path="/closet/add">{() => <Add />}</MemberOnly>;
