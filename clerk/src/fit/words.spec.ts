import { describe, expect, it } from "vitest";
import { garment, row, shopper, slacks } from "./fixtures.spec-util.js";
import { findSize, sizeAnswer } from "./words.js";

/*
 * 손으로 계산한 값. 손님: 가슴 96, 허리 80, 엉덩이 97, 다리 79, snug(엉덩이 목표 5).
 * 슬랙스   허리 여유  엉덩이 여유  길이  점수
 *   XS       -12        -4          3    25 + 9 + 50 = 84
 *   S         -6         1          4    13 + 4 + 50 = 67
 *   M          0         6          4     1 + 1      = 2   ← 맞음
 *   L          6        11          5    11 + 6      = 17
 *   XL        12        16          5    23 + 11 + 50 = 84
 */
const LEG = "다리 길이는 짐작한 치수라 조금 다를 수 있어요.";
const FIT = "M이 맞아요. 허리가 딱 맞고, L은 6cm 남아요.";
const HEM = "길이는 4cm 줄이면 돼요.";
const all = ["heightCm", "shoulderCm", "chestGirthCm", "waistGirthCm", "hipGirthCm", "inseamCm"] as const;
const measured = (body = {}) => shopper(body, [...all]);

describe("sizeAnswer", () => {
  it("맞는 사이즈와 한 치수 큰 것을 견준다", () => {
    expect(sizeAnswer(shopper(), slacks())).toEqual({ text: `${FIT} ${HEM} ${LEG}`, basis: { label: "허리 여유", value: "M 0cm, L 6cm" }, size: "M", hemCutCm: 4 });
  });
  // 허리 90, 엉덩이 105: XL 허리 2, 엉덩이 8(점수 4), L 허리 -4
  it("더 큰 사이즈가 없으면 한 치수 작은 것을 견준다", () => {
    expect(sizeAnswer(measured({ waistGirthCm: 90, hipGirthCm: 105 }), slacks()).text).toBe("XL이 맞아요. 허리가 2cm 남고, L은 4cm 작아요. 길이는 5cm 줄이면 돼요.");
  });
  it("사이즈가 하나면 그것만 말한다", () => {
    const one = garment("pants", [row("M", { waistFlatCm: 40, hipFlatCm: 51.5, inseamCm: 83 })]);
    expect(sizeAnswer(measured({ waistGirthCm: 78 }), one).text).toBe(`M이 맞아요. 허리가 2cm 남아요. ${HEM}`);
  });
  it("어림한 안쪽 길이는 '약'을 붙이고 수선 길이를 넘기지 않는다", () => {
    const answer = sizeAnswer(measured(), slacks(() => ({ inseamIsEstimate: true })));
    expect(answer.text).toBe(`${FIT} 길이는 약 4cm 줄이면 돼요.`);
    expect(answer.hemCutCm).toBe(0);
  });
  // 다리 74: M은 83 - 74 = 9
  it("줄일 수 있는 것보다 길다", () => {
    const answer = sizeAnswer(measured({ inseamCm: 74 }), slacks());
    expect(answer.text).toBe(`${FIT} 길이는 9cm 길어서 6cm를 줄여도 조금 길어요.`);
    expect(answer.hemCutCm).toBe(6);
  });
  it("줄일 것이 없으면 길이를 말하지 않고, 다리 길이가 짐작이라고도 하지 않는다", () => {
    expect(sizeAnswer(shopper({ inseamCm: 83 }), slacks()).text).toBe(FIT);
  });
  it("엉덩이 치수가 없다", () => {
    expect(sizeAnswer(shopper(), slacks(() => ({ hipFlatCm: null }))).text).toBe(`${FIT} ${HEM} 엉덩이 치수는 적혀 있지 않아요. ${LEG}`);
  });
  it("길이 치수가 없다", () => {
    expect(sizeAnswer(shopper(), slacks(() => ({ inseamCm: null }))).text).toBe(`${FIT} 길이 치수는 적혀 있지 않아요.`);
  });
  it("엉덩이와 길이 치수가 없다", () => {
    expect(sizeAnswer(shopper(), slacks(() => ({ hipFlatCm: null, inseamCm: null }))).text).toBe(`${FIT} 엉덩이와 길이 치수는 적혀 있지 않아요.`);
  });
  it("짐작한 허리둘레", () => {
    expect(sizeAnswer(shopper({}, ["inseamCm"]), slacks()).text).toBe(`${FIT} ${HEM} 허리둘레는 짐작한 치수라 조금 다를 수 있어요.`);
  });
  it("짐작한 허리둘레와 다리 길이", () => {
    expect(sizeAnswer(shopper({}, []), slacks()).text).toBe(`${FIT} ${HEM} 허리둘레와 다리 길이는 짐작한 치수라 조금 다를 수 있어요.`);
  });
  // 가슴 단면 52, 54.5: 여유 8, 13
  it("윗옷은 가슴을 말한다", () => {
    const shirt = garment("top", [row("M", { chestFlatCm: 52 }), row("L", { chestFlatCm: 54.5 })]);
    expect(sizeAnswer(shopper(), shirt).text).toBe("M이 맞아요. 가슴이 8cm 남고, L은 13cm 남아요. 가슴둘레는 짐작한 치수라 조금 다를 수 있어요.");
  });
  it("물어본 사이즈가 맞는 것이 아니면 먼저 답한다", () => {
    expect(sizeAnswer(shopper(), slacks(), "L")).toEqual({ text: `L은 허리가 6cm 남아요. 손님에게는 M이 맞아요. ${HEM} ${LEG}`, basis: { label: "허리 여유", value: "L 6cm" }, size: "M", hemCutCm: 4 });
  });
  it("물어본 사이즈가 맞는 것이면 그대로 답한다", () => {
    expect(sizeAnswer(shopper(), slacks(), "m").text).toBe(`${FIT} ${HEM} ${LEG}`);
  });
  /*
   * 애매한 치마. 두 사이즈의 점수 차이가 2 이하면 둘 다 권한다.
   *       허리 여유  엉덩이 여유  점수
   *   S      -6         2         13 + 3 + 50 = 66
   *   M       0         5          1 + 0      = 1
   *   L       2         5          3 + 0      = 3
   */
  const close = garment("skirt", [row("S", { waistFlatCm: 37, hipFlatCm: 49.5 }), row("M", { waistFlatCm: 40, hipFlatCm: 51 }), row("L", { waistFlatCm: 41, hipFlatCm: 51 })]);
  const BOTH = "M은 허리가 딱 맞고, L은 2cm 남아요.";
  it("애매하면 두 사이즈를 권하고 어디가 다른지 말한다", () => {
    const answer = { text: `M과 L 둘 다 맞아요. ${BOTH}`, basis: { label: "허리 여유", value: "M 0cm, L 2cm" }, size: "M", hemCutCm: 0, second: { size: "L", hemCutCm: 0 } };
    expect(sizeAnswer(measured(), close)).toEqual(answer);
    expect(sizeAnswer(measured(), close, "M")).toEqual(answer);
    expect(sizeAnswer(measured(), close, "L")).toEqual(answer);
  });
  it("애매할 때 다른 사이즈를 물으면 그것부터 답하고 둘을 권한다", () => {
    expect(sizeAnswer(measured(), close, "S").text).toBe(`S는 허리가 6cm 작아요. 손님에게는 M과 L이 맞아요. ${BOTH}`);
    expect(sizeAnswer(measured(), close, "XXL").text).toBe(`이 옷에는 XXL 사이즈가 없어요. M과 L 둘 다 맞아요. ${BOTH}`);
  });
  // 허리 여유 WS 0, WM 6. 엉덩이 여유 WS 5, WM 12
  it("여성 사이즈 WM을 M이라고 물어도 알아듣고, M이 따로 있으면 M을 잰다", () => {
    const womens = [row("WS", { waistFlatCm: 40, hipFlatCm: 51 }), row("WM", { waistFlatCm: 43, hipFlatCm: 54.5 })];
    expect(sizeAnswer(measured(), garment("skirt", womens), "M").text).toBe("WM은 허리가 6cm 남아요. 손님에게는 WS가 맞아요.");
    expect(sizeAnswer(measured(), garment("skirt", womens), "S").text).toBe("WS가 맞아요. 허리가 딱 맞고, WM은 6cm 남아요.");
    expect(sizeAnswer(measured(), garment("skirt", [...womens, row("M", { waistFlatCm: 47, hipFlatCm: 58 })]), "M").text).toBe("M은 허리가 14cm 남아요. 손님에게는 WS가 맞아요.");
  });
  it("괄호가 붙은 M과 WM이 함께 있으면 손님이 말한 쪽을 찾고, WM이 없으면 M을 대신 찾지 않는다", () => {
    const found = (sizes: string[], asked: string) => findSize(garment("skirt", sizes.map((size) => row(size, {}))), asked)?.size;
    expect(found(["WM(85)", "M(95)"], "M")).toBe("M(95)");
    expect(found(["M(95)", "WM(85)"], "WM")).toBe("WM(85)");
    expect(found(["WS(80)", "WM(85)"], "M")).toBe("WM(85)");
    expect(found(["S", "M"], "WM")).toBeUndefined();
  });
  // 가슴 여유 8(점수 1), L은 10(점수 3)이면 차이 2, 11(점수 4)이면 차이 3
  it("점수 차이가 2면 둘, 3이면 하나를 권한다", () => {
    const shirt = (flat: number) => garment("top", [row("M", { chestFlatCm: 52 }), row("L", { chestFlatCm: flat })]);
    expect(sizeAnswer(measured(), shirt(53)).text).toBe("M과 L 둘 다 맞아요. M은 가슴이 8cm 남고, L은 10cm 남아요.");
    expect(sizeAnswer(measured(), shirt(53.5)).text).toBe("M이 맞아요. 가슴이 8cm 남고, L은 11cm 남아요.");
  });
  // 다리 79: M은 81 - 79 = 2, L은 82 - 79 = 3
  it("애매한 두 바지는 줄일 길이를 따로 말하고, 같으면 한 번만 말한다", () => {
    const pants = (long: number) => garment("pants", [row("M", { waistFlatCm: 40, hipFlatCm: 51, inseamCm: 81 }), row("L", { waistFlatCm: 41, hipFlatCm: 51, inseamCm: long })]);
    const answer = sizeAnswer(measured(), pants(82));
    expect(answer.text).toBe(`M과 L 둘 다 맞아요. ${BOTH} M 길이는 2cm 줄이면 돼요. L 길이는 3cm 줄이면 돼요.`);
    expect([answer.hemCutCm, answer.second]).toEqual([2, { size: "L", hemCutCm: 3 }]);
    expect(sizeAnswer(measured(), pants(81)).text).toBe(`M과 L 둘 다 맞아요. ${BOTH} 길이는 2cm 줄이면 돼요.`);
  });
  it("못 입는 사이즈는 점수가 비슷해도 함께 권하지 않는다", () => {
    // S는 허리 -3, 엉덩이 5(점수 7 + 0 + 50 = 57), M은 허리 0, 엉덩이 55(점수 1 + 50 = 51)
    const odd = garment("skirt", [row("S", { waistFlatCm: 38.5, hipFlatCm: 51 }), row("M", { waistFlatCm: 40, hipFlatCm: 76 })]);
    expect(sizeAnswer(measured(), odd)).toMatchObject({ text: "M이 맞아요. 허리가 딱 맞고, S는 3cm 작아요.", size: "M" });
    expect(sizeAnswer(measured(), odd).second).toBeUndefined();
  });
  it("없는 사이즈를 물었다", () => {
    expect(sizeAnswer(shopper(), slacks(), "XXL").text).toBe(`이 옷에는 XXL 사이즈가 없어요. ${FIT} ${HEM} ${LEG}`);
  });
  it("물어본 사이즈에 치수가 없다", () => {
    const answer = sizeAnswer(measured(), slacks((made) => (made.size === "L" ? { waistFlatCm: null } : {})), "L");
    expect(answer.text).toBe(`L은 허리 치수가 적혀 있지 않아요. 손님에게는 M이 맞아요. ${HEM}`);
    expect(answer.basis).toBeUndefined();
  });
  // 허리 95: XL 여유 -3(점수 70), L -9(77)
  it("허리가 작아 맞는 사이즈가 없다", () => {
    expect(sizeAnswer(shopper({ waistGirthCm: 95 }), slacks())).toEqual({ text: "맞는 사이즈가 없어요. 가장 가까운 XL도 허리가 3cm 작아요.", basis: { label: "허리 여유", value: "XL -3cm" }, size: null, hemCutCm: 0 });
  });
  it("못 입는 사이즈는 '남아요'나 '딱 맞아요'라고 하지 않고 어디가 안 맞는지 말한다", () => {
    // 허리 40 * 2 - 80 = 0이지만 엉덩이 45 * 2 - 97 = -7
    const tightHip = garment("pants", [row("S", { waistFlatCm: 40, hipFlatCm: 45 }), row("M", { waistFlatCm: 41, hipFlatCm: 51 })]);
    const asked = sizeAnswer(measured(), tightHip, "S");
    expect(asked.text).toMatch(/^S는 엉덩이가 7cm 작아요\. 손님에게는 M이 맞아요\./);
    expect(asked.basis).toEqual({ label: "엉덩이 여유", value: "S -7cm" });
    expect(sizeAnswer(measured(), tightHip).text).toMatch(/^M이 맞아요\. 허리가 2cm 남고, S는 엉덩이가 7cm 작아요\./);
    // 말한 부위가 짐작한 치수면 그 부위도 짐작이라고 한다.
    const guessedHip = { ...tightHip, sizes: tightHip.sizes.map((one) => ({ ...one, guessed: ["hipFlatCm" as const] })) };
    expect(sizeAnswer(shopper(), guessedHip, "S").text).toContain("엉덩이 치수는 단면인지 둘레인지 적혀 있지 않아서 짐작했어요. 엉덩이둘레는 짐작한 치수라 조금 다를 수 있어요.");
    // 겉옷 가슴 53 * 2 - 96 = 10(입으려면 11 이상), 56 * 2 - 96 = 16
    const jacket = garment("outer", [row("S", { chestFlatCm: 53 }), row("M", { chestFlatCm: 56 })]);
    expect(sizeAnswer(measured(), jacket, "S").text).toMatch(/^S는 겹쳐 입기에는 가슴 여유가 10cm뿐이에요\. 손님에게는 M이 맞아요\./);
    expect(sizeAnswer(measured(), jacket).text).toMatch(/^M이 맞아요\. 가슴이 16cm 남고, S는 겹쳐 입기에는 가슴 여유가 10cm뿐이에요\./);
  });
  it("M(30)을 M이라고 물어도 알아듣는다", () => {
    const named = garment("pants", [row("M(30)", { waistFlatCm: 40 }), row("L(32)", { waistFlatCm: 43 })]);
    expect(sizeAnswer(measured(), named, "m").text).toMatch(/^M\(30\)이 맞아요\. 허리가 딱 맞고/);
    expect(sizeAnswer(measured(), named, "L").text).toMatch(/^L\(32\)[은는] 허리가 6cm 남아요\. 손님에게는 M\(30\)이 맞아요\./);
  });
  it("재는 방법을 짐작한 치수면 그렇다고 말한다", () => {
    const NOTE = "허리 치수는 단면인지 둘레인지 적혀 있지 않아서 짐작했어요.";
    expect(sizeAnswer(measured(), slacks(() => ({ guessed: ["waistFlatCm"] }))).text).toBe(`${FIT} ${HEM} ${NOTE}`);
    expect(sizeAnswer(shopper({ waistGirthCm: 95 }), slacks(() => ({ guessed: ["waistFlatCm"] }))).text).toContain(NOTE);
    expect(sizeAnswer(measured(), slacks(() => ({ guessed: ["hipFlatCm"] }))).text).not.toContain("짐작");
  });
  it("허리가 2cm 작은 것까지는 화면처럼 딱 맞는다고 한다", () => {
    const text = (waistGirthCm: number) => sizeAnswer(measured({ waistGirthCm, hipGirthCm: 97 }), slacks()).text;
    const girth = slacks().sizes.find((row) => row.size === "M")!.waistFlatCm! * 2;
    for (const less of [1, 2]) expect(text(girth + less)).toMatch(/^M이 맞아요\. 허리가 딱 맞고, L은 \d+cm 남아요\./);
    expect(text(girth + 3)).toMatch(/M은 3cm 작아요|L이 맞아요/);
    expect(text(girth + 3)).not.toMatch(/M이 맞아요/);
  });
  it("고무줄 허리는 늘어날 수 있다고 함께 말한다", () => {
    const banded = (waistBanding: string) => ({ ...slacks(), facts: { waistBanding } });
    const NOTE = "허리가 고무줄이라 늘어나지만, 얼마나 늘어나는지는 적혀 있지 않아요.";
    expect(sizeAnswer(shopper({ waistGirthCm: 95 }), banded("전체")).text).toBe(`맞는 사이즈가 없어요. 가장 가까운 XL도 허리가 3cm 작아요. ${NOTE}`);
    expect(sizeAnswer(measured(), banded("일부 (사진을 보고 짐작함)"), "S").text).toBe(`S는 허리가 6cm 작아요. 손님에게는 M이 맞아요. ${NOTE} ${HEM}`);
    expect(sizeAnswer(shopper({ waistGirthCm: 95 }), banded("없음")).text).not.toContain("고무줄");
    expect(sizeAnswer(measured(), banded("전체")).text).not.toContain("고무줄");
  });
  // 허리 55, 엉덩이 85: XS 여유 13(점수 76)
  it("허리가 커서 맞는 사이즈가 없다", () => {
    expect(sizeAnswer(shopper({ waistGirthCm: 55, hipGirthCm: 85 }), slacks()).text).toBe("맞는 사이즈가 없어요. 가장 가까운 XS도 허리가 13cm 남아요.");
  });
  // 엉덩이 120: M 여유 -17(점수 75), L -12(76)
  it("엉덩이가 작아 맞는 사이즈가 없다", () => {
    expect(sizeAnswer(shopper({ hipGirthCm: 120 }), slacks()).text).toBe("맞는 사이즈가 없어요. 가장 가까운 M도 엉덩이가 17cm 작아요. 엉덩이둘레는 짐작한 치수라 조금 다를 수 있어요.");
  });
  it("몸보다 커도 여유가 모자라면 '남아요'라고 하지 않는다", () => {
    expect(sizeAnswer(measured(), garment("top", [row("M", { chestFlatCm: 49 })])).text).toBe("맞는 사이즈가 없어요. 가장 가까운 M도 가슴 여유가 2cm뿐이에요.");
    expect(sizeAnswer(measured(), garment("top", [row("M", { chestFlatCm: 48 })])).text).toBe("맞는 사이즈가 없어요. 가장 가까운 M도 가슴에 여유가 없어요.");
    expect(sizeAnswer(measured(), garment("outer", [row("M", { chestFlatCm: 53 })])).text).toBe("맞는 사이즈가 없어요. 가장 가까운 M도 겹쳐 입기에는 가슴 여유가 10cm뿐이에요.");
  });
  it("판단할 치수가 없다", () => {
    expect(sizeAnswer(shopper(), slacks(() => ({ waistFlatCm: null })), "L")).toEqual({ text: "이 옷은 치수가 적혀 있지 않아서 맞는 사이즈를 알 수 없어요.", size: null, hemCutCm: 0 });
  });
  it.each([["S", "S가", "S는"], ["XL", "XL이", "XL은"], ["100", "100이", "100은"], ["95", "95가", "95는"], ["FREE", "FREE가", "FREE는"]])("%s 뒤의 조사", (size, subject, topic) => {
    const fitting = row(size, { waistFlatCm: 40 });
    expect(sizeAnswer(measured(), garment("skirt", [fitting])).text).toContain(`${subject} 맞아요.`);
    expect(sizeAnswer(measured(), garment("skirt", [fitting, row("Z", { waistFlatCm: 43 })]), "Z").text).toContain(`손님에게는 ${subject} 맞아요.`);
    expect(sizeAnswer(measured(), garment("skirt", [row("Z", { waistFlatCm: 40 }), row(size, { waistFlatCm: 43 })])).text).toContain(`, ${topic} 6cm 남아요.`);
  });
});
