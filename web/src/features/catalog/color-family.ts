import type { ColorFamily } from "@/api/contract";

export const colorFamilies: Record<ColorFamily, { label: string; hex: string }> = {
  black: { label: "블랙", hex: "#26262a" }, gray: { label: "그레이", hex: "#8d9097" }, white: { label: "화이트", hex: "#fbfaf6" }, beige: { label: "베이지", hex: "#d8c4a4" }, brown: { label: "브라운", hex: "#86603f" },
  red: { label: "레드", hex: "#a8323c" }, pink: { label: "핑크", hex: "#dc93a2" }, khaki: { label: "카키", hex: "#7e8260" }, blue: { label: "블루", hex: "#7fa6d0" }, navy: { label: "네이비", hex: "#2f3f63" },
  yellow: { label: "옐로", hex: "#e8c84a" }, green: { label: "그린", hex: "#3f7d55" }, purple: { label: "퍼플", hex: "#7d5fa0" },
};

/** 판매자가 적은 색을 가장 가까운 묶음에 넣을 때 견주는 색 */
const nearby: [string, ColorFamily][] = [
  ["#1b1b1e", "black"], ["#3a3a3e", "black"], ["#6c6e74", "gray"], ["#c4c6ca", "gray"], ["#f4f4f1", "white"], ["#efe7d6", "white"], ["#cdb797", "beige"], ["#a87b51", "brown"], ["#79573f", "brown"],
  ["#6f2f3a", "red"], ["#94383f", "red"], ["#c8323c", "red"], ["#b7707a", "pink"], ["#efb6c2", "pink"], ["#7e8260", "khaki"], ["#4f5a3c", "khaki"], ["#b5cbe2", "blue"], ["#5a7699", "blue"], ["#33415f", "navy"], ["#36455f", "navy"], ["#e8c84a", "yellow"], ["#3f7d55", "green"], ["#7d5fa0", "purple"],
];
const parts = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
const distance = (a: string, b: string) => { const other = parts(b); return parts(a).reduce((sum, part, index) => sum + (part - other[index]) ** 2, 0); };
export const familyOf = (hex: string) => nearby.reduce((best, item) => (distance(hex, item[0]) < distance(hex, best[0]) ? item : best))[1];
