"use client";
import { Camera } from "lucide-react";
import { useState } from "react";
import type { MeasureBody } from "@/api/queries";
import { Button } from "@/features/shell/ui";
import { PoseGuide } from "./pose-guide";

type View = "front" | "side";
type Notice = { kind: "alert" | "status"; text: string };

const views = [
  { key: "front", name: "앞모습" },
  { key: "side", name: "옆모습" },
] as const;

const MAX_SIDE = 1600;
async function shrink(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("그림을 그릴 수 없어요.");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, width, height);
    context.drawImage(bitmap, 0, 0, width, height);
    return canvas.toDataURL("image/jpeg", 0.85);
  } finally {
    bitmap.close();
  }
}

/** 사진 두 장을 줄여 서버에 보내고, 답이 오면 고른 사진을 비운다. 사진은 이 컴포넌트 안에만 둔다. */
export function BodyPhotos({ measure, editing }: { measure: MeasureBody; editing: boolean }) {
  const [photos, setPhotos] = useState<Record<View, string | null>>({ front: null, side: null });
  const [notice, setNotice] = useState<Notice | null>(null);
  const measuring = measure.isPending;
  const ready = !!photos.front && !!photos.side;

  const choose = async (view: View, file: File) => {
    setNotice(null);
    measure.reset();
    try {
      const url = await shrink(file);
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
        setNotice({ kind: "status", text: "사진으로 잰 치수로 바꿨어요. 직접 잰 치수는 그대로 있어요." });
      },
      onError: (error) => setNotice({ kind: "alert", text: error.message }),
    });
  };

  return (
    <div>
      <p className="mb-4 text-stone-700">전신이 보이게, 앞모습은 팔을 벌려 주세요.</p>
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
              <span className="flex items-center gap-2 text-lg font-bold"><Camera size={24} aria-hidden />{name}</span>
            </label>
          );
        })}
      </div>
      <div className="mt-4">
        <Button disabled={!ready || measuring || editing} onClick={start}>치수 재기</Button>
        {editing && <p className="mt-2 text-stone-700">고치던 치수를 저장하거나 취소한 뒤에 재 주세요.</p>}
        {measuring && <p role="status" className="mt-2">사진으로 치수를 재고 있어요. 30초쯤 걸릴 수 있어요.</p>}
        {notice && (notice.kind === "alert"
          ? <p role="alert" className="error">{notice.text}</p>
          : <p role="status" className="mt-2 rounded-xl bg-stone-100 px-4 py-3">{notice.text}</p>)}
      </div>
    </div>
  );
}
