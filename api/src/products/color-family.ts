import type { ColorFamily } from "../generated/prisma/enums.js";

/** 판매자가 적은 색을 가장 가까운 묶음에 넣을 때 견주는 색. web의 catalog/color-family.ts와 같은 값이다. */
const nearby: [string, ColorFamily][] = [
  ["#1b1b1e", "black"], ["#3a3a3e", "black"], ["#6c6e74", "gray"], ["#c4c6ca", "gray"], ["#f4f4f1", "white"], ["#efe7d6", "white"], ["#cdb797", "beige"], ["#a87b51", "brown"], ["#79573f", "brown"],
  ["#6f2f3a", "red"], ["#94383f", "red"], ["#c8323c", "red"], ["#b7707a", "pink"], ["#efb6c2", "pink"], ["#7e8260", "khaki"], ["#4f5a3c", "khaki"], ["#b5cbe2", "blue"], ["#5a7699", "blue"], ["#33415f", "navy"], ["#36455f", "navy"], ["#e8c84a", "yellow"], ["#3f7d55", "green"], ["#7d5fa0", "purple"],
];
const parts = (hex: string) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
const distance = (a: string, b: string) => {
  const other = parts(b);
  return parts(a).reduce((sum, part, index) => sum + (part - other[index]) ** 2, 0);
};
const familyOf = (hex: string) => nearby.reduce((best, item) => (distance(hex, item[0]) < distance(hex, best[0]) ? item : best))[1];

/** 색 이름과 묶음. 팀 서버의 옷에 적힌 이름과 판매자 화면에서 고르는 이름이고, web의 catalog/color-family.ts와 같은 값이다. */
const byName = new Map<string, ColorFamily>([
  ["블랙", "black"], ["그레이", "gray"], ["화이트", "white"], ["아이보리", "white"], ["에크루", "white"], ["크림", "white"], ["베이지", "beige"], ["브라운", "brown"], ["레드", "red"], ["핑크", "pink"],
  ["카키", "khaki"], ["올리브", "khaki"], ["카키 브라운", "khaki"], ["블루", "blue"], ["중청", "blue"], ["네이비", "navy"], ["인디고", "navy"], ["다크 블루", "navy"],
  ["옐로", "yellow"], ["옐로우", "yellow"], ["그린", "green"], ["라임 그린", "green"], ["멜론", "green"], ["퍼플", "purple"],
  // 판매자 화면에서 고르는 이름 (web의 seller/sample-seller-data.ts)
  ["검정", "black"], ["회색", "gray"], ["갈색", "brown"], ["분홍", "pink"], ["하늘", "blue"], ["남색", "navy"], ["초록", "green"],
]);
/** 색 이름으로 묶음을 찾고, 모르는 이름이면 색 값으로 찾는다. 사진에서 뽑은 색 값은 이름과 크게 다를 때가 있다. */
export const familyOfColor = ({ name, hex }: { name: string; hex: string }) => byName.get(name) ?? familyOf(hex);
