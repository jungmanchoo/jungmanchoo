"use client";
import { Camera, ImagePlus } from "lucide-react";
import { useState } from "react";
import type { MeasureBody } from "@/api/queries";
import { Button } from "@/features/shell/ui";
import { BodyCamera } from "./body-camera";
import { PoseGuide, type View } from "./pose-guide";
import { shrink } from "./shrink";

type Notice = { kind: "alert" | "status"; text: string };

const views = [
  { key: "front", name: "앞모습" },
  { key: "side", name: "옆모습" },
] as const;

/** 사진 두 장을 줄여 서버에 보내고, 답이 오면 고른 사진을 비운다. 사진은 이 컴포넌트 안에만 둔다. */
export function BodyPhotos({ measure, editing }: { measure: MeasureBody; editing: boolean }) {
  const [photos, setPhotos] = useState<Record<View, string | null>>({ front: null, side: null });
  const [notice, setNotice] = useState<Notice | null>(null);
  const [shooting, setShooting] = useState(false);
  const [shot, setShot] = useState(false);
  const measuring = measure.isPending;
  const ready = !!photos.front && !!photos.side;

  const choose = async (view: View, file: File) => {
    setNotice(null);
    measure.reset();
    try {
      const url = shrink(await createImageBitmap(file));
      setPhotos((old) => ({ ...old, [view]: url }));
    } catch {
      setNotice({ kind: "alert", text: "이 사진을 열지 못했어요. JPG나 PNG 사진을 골라 주세요." });
    }
  };

  const start = () => {
    if (!photos.front || !photos.side) return;
    setNotice(null);
    measure.mutate({ front: photos.front, side: photos.side }, {
      onSuccess: () => {
        setPhotos({ front: null, side: null });
        setShot(false);
        setNotice({ kind: "status", text: "사진으로 잰 치수로 바꿨어요. 직접 잰 치수는 그대로 있어요." });
      },
      onError: (error) => setNotice({ kind: "alert", text: error.message }),
    });
  };

  return (
    <div>
      <p className="mb-4 text-stone-700">전신이 보이게, 앞모습은 팔을 벌려 주세요.</p>
      <Button tone="line" className="mb-4" disabled={measuring || shooting} onClick={() => { setNotice(null); measure.reset(); setShooting(true); }}><Camera size={22} aria-hidden />{shot ? "다시 찍기" : "카메라로 찍기"}</Button>
      {shooting && (
        <BodyCamera
          onDone={(taken) => { setPhotos(taken); setShot(true); setShooting(false); }}
          onClose={(problem) => { setShooting(false); if (problem) setNotice({ kind: "alert", text: problem }); }}
        />
      )}
      <div className="grid grid-cols-2 gap-4 sm:max-w-lg">
        {views.map(({ key, name }) => {
          const photo = photos[key];
          return (
            <label key={key} className={`press flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-stone-400 p-4 ${measuring ? "pointer-events-none opacity-60" : "cursor-pointer hover:border-ink focus-within:border-ink"}`}>
              <input
                type="file"
                accept="image/*"
                className="sr-only"
                disabled={measuring}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = "";
                  if (file) void choose(key, file);
                }}
              />
              {photo ? <img src={photo} alt={`${name} 사진`} className="h-48 w-full rounded-xl object-contain" /> : <PoseGuide view={key} />}
              <span className="flex items-center gap-2 text-lg font-bold"><ImagePlus size={24} aria-hidden />{name}</span>
            </label>
          );
        })}
      </div>
      <div className="mt-4">
        <Button disabled={!ready || measuring || editing || shooting} onClick={start}>치수 재기</Button>
        {shooting && <p role="status" className="mt-2 text-stone-700">카메라를 켜고 있어요. 권한을 묻는 창이 뜨면 허용하거나 거절해 주세요.</p>}
        {editing && <p className="mt-2 text-stone-700">고치던 치수를 저장하거나 취소한 뒤에 재 주세요.</p>}
        {measuring && <p role="status" className="mt-2">사진으로 치수를 재고 있어요. 30초쯤 걸릴 수 있어요.</p>}
        {notice && (notice.kind === "alert"
          ? <p role="alert" className="error">{notice.text}</p>
          : <p role="status" className="mt-2 rounded-xl bg-stone-100 px-4 py-3">{notice.text}</p>)}
      </div>
    </div>
  );
}
