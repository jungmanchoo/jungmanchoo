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

/** 옷에서 떨어진 작은 표시(사진 구석의 상표)를 바탕으로 친다. 옷의 끈처럼 옷과 같은 높이와 폭 안에 있는 조각은 남긴다. */
function dropMarks(outside: Uint8Array, width: number) {
  const seen = outside.slice();
  const parts = [];
  for (let start = 0; start < seen.length; start++) {
    if (seen[start]) continue;
    const points: number[] = [];
    const visit = (at: number) => { if (seen[at] === 0) { seen[at] = 1; points.push(at); } };
    visit(start);
    let left = width, right = 0;
    for (let next = 0; next < points.length; next++) {
      const at = points[next], x = at % width;
      if (x < left) left = x;
      if (x > right) right = x;
      if (x > 0) visit(at - 1);
      if (x < width - 1) visit(at + 1);
      visit(at - width);
      visit(at + width);
    }
    parts.push({ points, left, right, top: Math.floor(start / width), bottom: 0 });
  }
  if (parts.length < 2) return;
  for (const part of parts) part.bottom = Math.floor(part.points.reduce((big, at) => Math.max(big, at), 0) / width);
  const garment = parts.reduce((big, part) => (part.points.length > big.points.length ? part : big));
  for (const { points, left, right, top, bottom } of parts) {
    const isApart = right < garment.left || left > garment.right || bottom < garment.top || top > garment.bottom;
    if (isApart && points.length < garment.points.length * 0.01) for (const at of points) outside[at] = 1;
  }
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
      // 그림자는 빨강, 초록, 파랑이 비슷하게 어둡다. 노란빛이 도는 그림자도 셋 다 바탕보다 어둡다. 어두운 옷에 붙은 아이보리 밑단이나 흰 줄은 그렇지 않아서 남는다.
      const reach = Math.min(40, middle * 0.35);
      outside = findOutside((at) => {
        const red = base[0] - data[at * 4], green = base[1] - data[at * 4 + 1], blue = base[2] - data[at * 4 + 2];
        const least = Math.min(red, green, blue), most = Math.max(red, green, blue);
        return most <= reach && least >= -8 && most - least <= (least >= 3 ? 14 : 8);
      }, width, height);
    } else { const edge = spread(spread(outside, 1, width), 1, width); outside = outside.map((value, at) => value | (edge[at] && gap(at) <= 12 ? 1 : 0)); }
  }

  dropMarks(outside, width);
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
