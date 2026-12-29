const MAX_SIDE = 1600;

/** 긴 쪽을 maxSide(처음 값 1600px)로 줄여 JPG로 바꾼다. 서버가 본문을 5MB까지만 받는다. 받은 그림은 다 쓰고 닫는다. */
export function shrink(bitmap: ImageBitmap, maxSide = MAX_SIDE): string {
  try {
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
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
