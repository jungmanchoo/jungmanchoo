// 사이즈를 추천할 때 쓰는 핏 기준. 상품 화면의 기준(web/src/features/fit/fit-rules.ts)과 같은 숫자다.
// 두 곳이 달라지면 web/test/fit-rule.test.mjs 가 실패한다. 단위는 옷 둘레에서 몸 둘레를 뺀 cm
export const CHEST = [3, 10, 18], HIP = [1, 8, 15], WAIST = [-2, 4, 8], OUTER = 8;
// 화면에 적는 ease 는 고무줄 허리를 0으로 바꿔 두므로, 판단에는 옷과 몸의 둘레를 그대로 뺀 값을 쓴다
const gap = f => (f ? Math.round((f.garment - f.body) * 10) / 10 : null);
/** 작거나 커서 상품 화면이 못 입는다고 하는 부위. 없으면 null. outer 는 겉옷 */
export function misfit(fit, { top = false, outer = false } = {}) {
  const part = (key, ko, low, high) => {
    const e = gap(fit?.[key]);
    return e === null ? null : e < low ? { key, ko, e, small: true } : e >= high ? { key, ko, e, small: false } : null;
  };
  if (top) return part("chest", "가슴", CHEST[0] + (outer ? OUTER : 0), Infinity);
  return part("waist", "허리", WAIST[0], WAIST[2]) ?? part("hip", "엉덩이", HIP[0], Infinity);
}
/** 천이 늘어나 몸보다 작게 만드는 옷. 상품 화면에 이런 옷의 기준이 아직 없어서 추천하지 않고 cm와 착용감만 보여 준다 */
export const stretchy = p => !!p?.cling || (p?.kind === "top" && !!p?.sport);
/** 못 입는 까닭을 적는 말 */
export const why = m => `${m.ko}${m.ko === "가슴" ? "이" : "가"} ${m.small ? (m.e < -.3 ? `몸보다 ${n1(m.e)}cm 작아요` : m.e < .3 ? "몸과 거의 같아 여유가 모자라요" : `몸보다 ${n1(m.e)}cm만 커서 여유가 모자라요`) : `몸보다 ${n1(m.e)}cm 커요`}`;
const n1 = v => Math.abs(v).toFixed(1).replace(".0", "");
