"use client";
import { useState } from "react";
import type { MeasureBody } from "@/api/queries";
import { Button } from "@/features/shell/ui";

type View = "front" | "side";
type Notice = { kind: "alert" | "status"; text: string };

const views = [
  { key: "front", name: "앞모습", guide: "팔을 몸에서 조금 벌리고 정면으로 서요" },
  { key: "side", name: "옆모습", guide: "완전히 옆으로 돌아 서요" },
] as const;

const figure = "h-20 w-auto";
const frontFigure = (
  <svg aria-hidden="true" viewBox="0 0 64 96" className={figure} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
    <circle cx="32" cy="14" r="8" />
    <path d="M32 23v34M32 29l-16 15M32 29l16 15M32 57l-9 29M32 57l9 29" />
  </svg>
);
const sideFigure = (
  <svg aria-hidden="true" viewBox="0 0 64 96" className={figure} fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
    <circle cx="31" cy="14" r="8" />
    <path d="M39 14l4 2M33 23v34M35 29v21M33 57v29M38 86h-7" />
  </svg>
);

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
      <div className="grid grid-cols-2 gap-4 sm:max-w-lg">
        {views.map(({ key, name, guide }) => {
          const photo = photos[key];
          return (
            <label key={key} className={`press flex min-h-48 flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-stone-400 p-2 text-center ${measuring ? "pointer-events-none opacity-60" : "cursor-pointer hover:border-ink focus-within:border-ink"}`}>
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
              {photo ? (
                <>
                  <img src={photo} alt={`${name} 사진`} className="h-48 w-full rounded-xl bg-stone-100 object-contain" />
                  <span className="text-[15px] font-bold">{name} · 눌러서 바꾸기</span>
                </>
              ) : (
                <>
                  {key === "front" ? frontFigure : sideFigure}
                  <span className="font-bold">{name}</span>
                  <span className="text-[15px] text-stone-600">{guide}</span>
                </>
              )}
            </label>
          );
        })}
      </div>
      <ul className="mt-4 grid gap-1 text-[15px] text-stone-700">
        <li>머리부터 발까지 나오게 찍어 주세요.</li>
        <li>단순한 배경 앞에서 찍어 주세요.</li>
        <li>몸에 붙는 옷일수록 정확해요.</li>
        <li>사진은 치수를 재는 데만 쓰고 저장하지 않아요.</li>
      </ul>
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
