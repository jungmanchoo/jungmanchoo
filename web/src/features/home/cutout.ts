import { useQuery } from "@tanstack/react-query";
import type { Product } from "@/features/catalog/catalog-types";

function load(url: string) {
  return new Promise<HTMLImageElement>((done, fail) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => done(image);
    image.onerror = fail;
    image.src = url;
  });
}

/** 점마다 둘레 5x5칸에 flag인 칸이 하나라도 있으면 1. 사진 밖은 치지 않는다. */
function spread(from: Uint8Array, flag: number, width: number) {
  const size = from.length;
  const row = new Uint8Array(size), all = new Uint8Array(size);
  for (let at = 0; at < size; at++) if (from[at] === flag) { const x = at % width; for (let to = Math.max(0, x - 2); to <= Math.min(width - 1, x + 2); to++) row[at - x + to] = 1; }
  for (let at = 0; at < size; at++) if (row[at]) for (let step = -2; step <= 2; step++) { const to = at + step * width; if (to >= 0 && to < size) all[to] = 1; }
  return all;
}

/** 가장자리에서 이어진 바탕을 찾는다. 흰 옷의 흐린 테두리 틈으로 새지 않게, 둘레 2칸까지 모두 바탕인 점으로만 번진 뒤 2칸을 되돌린다. */
function findOutside(isBase: (at: number) => boolean, width: number, height: number) {
  const size = width * height;
  const base = new Uint8Array(size);
  for (let at = 0; at < size; at++) base[at] = isBase(at) ? 1 : 0;
  const blocked = spread(base, 0, width);
  const flooded = new Uint8Array(size);
  const stack: number[] = [];
  const visit = (at: number) => { if (!flooded[at] && !blocked[at]) { flooded[at] = 1; stack.push(at); } };
  for (let x = 0; x < width; x++) { visit(x); visit(size - width + x); }
  for (let y = 0; y < height; y++) { visit(y * width); visit(y * width + width - 1); }
  while (stack.length > 0) {
    const at = stack.pop()!;
    const x = at % width;
    if (x > 0) visit(at - 1);
    if (x < width - 1) visit(at + 1);
    if (at >= width) visit(at - width);
    if (at < size - width) visit(at + width);
  }
  return spread(flooded, 1, width).map((value, at) => value & base[at]);
}

/** 값이 0인 점들을 서로 이어진 조각으로 나눈다. */
function piecesOf(mask: Uint8Array, width: number) {
  const seen = mask.slice();
  const pieces: number[][] = [];
  for (let start = 0; start < seen.length; start++) {
    if (seen[start]) continue;
    const points: number[] = [];
    const visit = (at: number) => { if (seen[at] === 0) { seen[at] = 1; points.push(at); } };
    visit(start);
    for (let next = 0; next < points.length; next++) {
      const at = points[next], x = at % width;
      if (x > 0) visit(at - 1);
      if (x < width - 1) visit(at + 1);
      visit(at - width);
      visit(at + width);
    }
    pieces.push(points);
  }
  return pieces;
}

/** 사진 구석에 있는 작은 상표를 바탕으로 친다. 구석이 아닌 조각은 옷에서 떨어져 보이는 끈일 수 있어 남긴다. */
function dropMarks(outside: Uint8Array, width: number, height: number) {
  const pieces = piecesOf(outside, width);
  const garment = Math.max(...pieces.map((points) => points.length));
  const isEdge = (value: number, size: number) => value < size * 0.2 || value > size * 0.8;
  for (const points of pieces) {
    if (points.length < garment * 0.03 && points.every((at) => isEdge(at % width, width) && isEdge(at / width, height))) for (const at of points) outside[at] = 1;
  }
}

/** 그림자로 보이는 점(more에만 있는 점)을 바탕에 더한다. 옅은 밑단이나 회색 소매와 색이 같을 수 있으므로, 그림자처럼 얇은 조각만 더하고 두꺼운 조각과 줄무늬, 끈은 천으로 보고 남긴다. */
function addThinShadow(outside: Uint8Array, more: Uint8Array, clean: Uint8Array, width: number) {
  const isRest = more.map((value, at) => (value && !outside[at] ? 0 : 1));
  /** 이 점을 오른쪽 아래 모서리로 하는 가장 큰 정사각형의 한 변 */
  const side = new Uint16Array(isRest.length);
  for (let at = width; at < side.length; at++) if (!isRest[at] && at % width > 0) side[at] = 1 + Math.min(side[at - 1], side[at - width], side[at - width - 1]);
  /** 옷 사이에 낀 줄무늬나 양옆이 바탕인 어깨끈인지 본다. 그림자는 한쪽만 옷에 닿고, 천은 깨끗한 바탕(clean)과 뚝 끊긴다. */
  const isCloth = (points: number[]) => {
    const beside = (at: number, isIt: (to: number) => boolean) => isIt(at - 1) || isIt(at + 1) || isIt(at - width) || isIt(at + width);
    const rim = points.filter((at) => beside(at, (to) => outside[to] === 1));
    const inner = points.filter((at) => beside(at, (to) => isRest[to] === 1 && outside[to] === 0));
    const share = rim.length / (rim.length + inner.length);
    return (share < 0.3 || share > 0.7) && rim.filter((at) => clean[at]).length > rim.length * 0.3;
  };
  const shadows = piecesOf(isRest, width).filter((points) => points.every((at) => side[at] < width / 26) && !isCloth(points));
  for (const points of shadows) for (const at of points) outside[at] = 1;
}

/** 사진 가장자리에서 이어진 한 가지 색 바탕을 지우고 옷이 있는 자리를 찾는다. 바탕이 한 가지 색이 아니면 null이다. 이미 투명한 사진은 자리만 찾는다. */
export function cutOut({ data, width, height }: ImageData) {
  const corners = [0, width - 1, (height - 1) * width, height * width - 1];
  const isClear = corners.every((at) => data[at * 4 + 3] < 10);
  const base = [0, 1, 2].map((channel) => data[channel]);
  /** 바탕색과 가장 많이 다른 색의 차이 */
  const gap = (at: number) => Math.max(Math.abs(data[at * 4] - base[0]), Math.abs(data[at * 4 + 1] - base[1]), Math.abs(data[at * 4 + 2] - base[2]));
  if (!isClear && !corners.every((at) => gap(at) <= 8)) return null;
  let outside = findOutside(isClear ? (at) => data[at * 4 + 3] < 10 : (at) => gap(at) <= 2, width, height);
  if (!isClear) {
    const gaps: number[] = [];
    for (let at = 0; at < outside.length; at += 7) if (!outside[at]) gaps.push((Math.abs(data[at * 4] - base[0]) + Math.abs(data[at * 4 + 1] - base[1]) + Math.abs(data[at * 4 + 2] - base[2])) / 3);
    const middle = gaps.sort((a, b) => a - b)[gaps.length >> 1] ?? 0;
    // 옷 색이 바탕과 많이 다르면 옷 둘레의 그림자까지 지운다. 흰 옷은 옷이 뜯기지 않게 테두리 4칸에 남은 바탕만 지운다.
    if (middle >= 60) {
      // 그림자는 빨강, 초록, 파랑이 비슷하게 어둡다. 어두운 옷에 붙은 아이보리 밑단이나 흰 줄은 그렇지 않아서 남는다.
      /** tint는 세 색이 서로 달라도 되는 정도, from과 to는 바탕보다 어두운 정도의 범위 */
      const isShadow = (at: number, tint: number, from = -8, to = 40) => {
        const red = base[0] - data[at * 4], green = base[1] - data[at * 4 + 1], blue = base[2] - data[at * 4 + 2];
        const least = Math.min(red, green, blue), most = Math.max(red, green, blue);
        return most >= from && most <= Math.min(to, middle * 0.35) && least >= -8 && most - least <= (least >= 3 ? tint : 8);
      };
      /** 처음부터 바탕색이던 점과 그 둘레 4칸 */
      const clean = spread(spread(outside, 1, width), 1, width);
      const loose = findOutside((at) => isShadow(at, 14), width, height);
      // 노란빛이 도는 점이 거의 없는 사진은 한 번만 찾아서 시간을 아낀다.
      if (loose.reduce((count, value, at) => count + (value && !isShadow(at, 8) ? 1 : 0), 0) < 200) outside = loose;
      else {
        outside = findOutside((at) => isShadow(at, 8), width, height);
        addThinShadow(outside, loose, clean, width);
      }
      // 옷 바로 옆의 더 어두운 그림자. 밝은 점으로는 번지지 않아, 그림자와 맞닿은 흰 줄이 뜯기지 않는다.
      addThinShadow(outside, findOutside((at) => outside[at] === 1 || isShadow(at, 8, 25, 90), width, height), clean, width);
    } else { const edge = spread(spread(outside, 1, width), 1, width); outside = outside.map((value, at) => value | (edge[at] && gap(at) <= 12 ? 1 : 0)); }
  }

  if (!isClear) dropMarks(outside, width, height);
  let left = width, right = 0, top = height, bottom = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const at = y * width + x;
    if (outside[at]) { data[at * 4 + 3] = 0; continue; }
    left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
    if (isClear) continue;
    // 바탕과 맞닿은 점에는 바탕색이 섞여 있어, 옅게 해서 밝은 테두리가 남지 않게 한다.
    let near = 0;
    for (const dy of [-1, 0, 1]) for (const dx of [-1, 0, 1]) near += outside[Math.min(height - 1, Math.max(0, y + dy)) * width + Math.min(width - 1, Math.max(0, x + dx))];
    data[at * 4 + 3] = Math.round(255 * Math.max(0, 1 - near / 4));
  }
  return right > left && bottom > top ? { left, top, width: right - left + 1, height: bottom - top + 1 } : null;
}

async function toCutOut(urls: string[]) {
  for (const url of urls) {
    const image = await load(url).catch(() => null);
    if (!image) continue;
    // 휴대폰에서는 옷이 작게 보이므로 더 작은 사진으로 빨리 지운다.
    const scale = Math.min(1, (window.innerWidth < 640 ? 480 : 720) / image.naturalWidth);
    const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(image.naturalWidth * scale), height: Math.round(image.naturalHeight * scale) });
    const context = canvas.getContext("2d", { willReadFrequently: true })!;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
    const box = cutOut(pixels);
    if (!box) return null;
    Object.assign(canvas, { width: box.width, height: box.height });
    context.putImageData(pixels, -box.left, -box.top);
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done));
    return blob && URL.createObjectURL(blob);
  }
  return null;
}

/** 바탕을 지운 옷 사진. 흰 옷도 배경 위에서 제 색으로 보인다. 지우는 동안은 undefined, 지우지 못하면 null이다. */
export const useCutOut = (product: Product) => useQuery({ queryKey: ["cutout", ...product.imageUrls], queryFn: () => toCutOut(product.imageUrls), staleTime: Infinity, gcTime: Infinity }).data;
