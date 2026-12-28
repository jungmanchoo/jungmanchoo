import { readFile } from "node:fs/promises";
import { expect, test } from "vitest";
import { sizeAnswer } from "../fit/words.js";
import { exampleShoppers } from "../shopper-examples.js";
import { readGarment, typeOf } from "./from-shop.js";
import { shopProduct, shopSize } from "./shop.spec-util.js";

const stock = [{ size: "M", colorName: "블루", left: null }];

test("쇼핑몰의 상품을 껄룩이의 옷으로 바꾼다. 모르는 치수는 null이고 색 이름은 적어 두지 않는다", () => {
  const product = shopProduct("a", { fabric: "면 100%", note: "통이 넓어요", colors: [{ name: "중청", hex: "#1b1b1e" }, { name: "블루", hex: "#5a7699" }, { name: "이끼", hex: "#7e8260" }], sizes: [shopSize("M", { waistFlatCm: 38, thighFlatCm: 30 })] });
  expect(readGarment(product, stock)).toEqual({
    id: "a", name: "와이드 청바지", brand: "새 가게", target: "여성", price: 45000, kind: "pants", type: "청바지", colors: ["blue", "khaki"], colorNames: [],
    material: "면 100%", description: "통이 넓어요", soldOut: false, facts: { material: "면 100%", note: "통이 넓어요" },
    sizes: [{ size: "M", inseamIsEstimate: false, waistFlatCm: 38, hipFlatCm: null, hemFlatCm: null, inseamCm: null, shoulderCm: null, chestFlatCm: null, lengthCm: null, sleeveCm: null }],
  });
});

test.each([["male", "남성"], ["female", "여성"], ["unisex", "유니섹스"], [null, "유니섹스"]])("성별 %s은 %s으로 읽는다", (gender, target) => {
  expect(readGarment(shopProduct("a", { gender }), stock).target).toBe(target);
});

test("적지 않은 옷감과 설명은 상품 정보에 넣지 않는다", () => {
  expect(readGarment(shopProduct("a", { fabric: "", note: " " }), stock).facts).toEqual({});
});

test("모든 색과 사이즈의 재고가 0일 때만 품절이다. 모르는 재고(null)는 품절이 아니다", () => {
  const soldOut = (...lefts: (number | null)[]) => readGarment(shopProduct("a"), lefts.map((left) => ({ size: "M", colorName: "블루", left }))).soldOut;
  expect([soldOut(0, 0), soldOut(0, 1), soldOut(0, null), soldOut()]).toEqual([true, false, false, false]);
});

test("판매자가 어림잡은 치수는 어림잡았다고 말한다", () => {
  const { bodyProfile } = exampleShoppers.body.body;
  const sizes = [shopSize("M", { waistFlatCm: bodyProfile.body.waistGirthCm / 2, estimated: ["waistFlatCm", "inseamCm", "thighFlatCm"] })];
  const garment = readGarment(shopProduct("a", { sizes }), stock);
  expect(garment.sizes[0]).toMatchObject({ inseamIsEstimate: true, estimated: ["waistFlatCm"] });
  const { text } = sizeAnswer(bodyProfile as Parameters<typeof sizeAnswer>[0], garment);
  expect(text).toContain("허리 치수는 판매자가 어림잡은 값이에요.");
  expect(text).not.toContain("단면인지 둘레인지");
});

test.each([
  ["와이드 청바지", "pants", "청바지"], ["린넨 반바지", "pants", "반바지"], ["코튼 면바지", "pants", "면바지"], ["트레이닝 팬츠", "pants", "조거팬츠"], ["와이드 슬랙스", "pants", "슬랙스"],
  ["경량 바람막이", "outer", "바람막이"], ["울 카디건", "outer", "가디건"], ["오버핏 후드티", "top", "후드티"], ["기본 긴팔티", "top", "긴팔티"], ["울 스웨터", "top", "니트"],
  // 니트로 짠 바지는 니트가 아니고, 면 점퍼는 패딩이 아니다.
  ["니트 팬츠", "pants", "바지"], ["코튼 워크 점퍼", "outer", "재킷"], ["경량 패딩 점퍼", "outer", "패딩"],
  // 종류를 알려 주는 말이 없거나 판매자가 고른 종류와 다르면 비워 둔다.
  ["봄날 하루", "pants", ""], ["청바지에 어울리는 조끼", "top", ""],
] as const)("이름이 %s인 %s의 종류는 '%s'이다", (name, kind, type) => {
  expect(typeOf(name, kind)).toBe(type);
});

test.each([
  ["판매가", { salePrice: "45000" }], ["종류", { kind: "hat" }], ["성별", { gender: "kids" }], ["이름", { name: null }], ["색", { colors: [{ name: "블루" }] }], ["치수", { sizes: [shopSize("M", { waistFlatCm: "38" })] }],
])("%s의 모양이 다르면 까닭만 말하고 옷의 내용은 말하지 않는다", (what, over) => {
  expect(() => readGarment(shopProduct("a", over), stock)).toThrow(new RegExp(`^${what}: 약속과 다른 모양$`));
});

test("화면, 쇼핑몰 서버와 같은 색 표와 식을 쓴다", async () => {
  // 첫 줄은 ColorFamily를 가져오는 곳이 서로 달라서 뺀다.
  const [mine, api] = await Promise.all(["./color-family.ts", "../../../api/src/products/color-family.ts"].map(async (path) => (await readFile(new URL(path, import.meta.url), "utf8")).split(/\r?\n/).slice(1).join("\n")));
  expect(mine).toBe(api);
});
