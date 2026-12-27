/* 다른 사이즈와 크게 어긋난 치수를 찾는다. web/src/features/seller/odd-values.ts와 같은 식이고, 다르면 api의 seller/odd-values.spec.ts가 실패한다. */

/** 견준 모든 사이즈와 20% 넘게 다르면 잘못 적은 값으로 보고 되묻는다. 98cm를 72cm로, 39cm를 390cm로 적은 실수를 모두 잡는다. */
const ODD_RATIO = 0.8;
const isNear = (value: number, other: number) => value > other * ODD_RATIO && value < other / ODD_RATIO;

export type MeasuredRow = { size: string; values: Record<string, number | null> };
/** near는 견줄 수 있는 가장 가까운 사이즈, fix는 소수점을 빠뜨린 것 같을 때 권하는 값이다. */
export type OddCell = { size: string; key: string; value: number; nearSize: string; nearValue: number; fix: number | null };

/** rows는 사이즈 순서대로, confirmed는 판매자가 맞다고 한 칸("L.waistFlatCm")이다. 맞다고 한 칸과는 견주지 않는다. */
export const findOddCells = (rows: MeasuredRow[], keys: string[], confirmed: string[]): OddCell[] =>
  keys.flatMap((key) => {
    const cells = rows.flatMap(({ size, values }, index) => {
      const value = values[key];
      return value && value > 0 && !confirmed.includes(`${size}.${key}`) ? [{ size, index, value }] : [];
    });
    return cells.flatMap((cell) => {
      const others = cells.filter((other) => other !== cell).sort((a, b) => Math.abs(a.index - cell.index) - Math.abs(b.index - cell.index));
      if (others.length === 0 || others.some((other) => isNear(cell.value, other.value))) return [];
      const [near] = others;
      return [{ size: cell.size, key, value: cell.value, nearSize: near.size, nearValue: near.value, fix: others.some((other) => isNear(cell.value / 10, other.value)) ? cell.value / 10 : null }];
    });
  });
