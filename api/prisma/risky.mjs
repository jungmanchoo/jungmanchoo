// 값이 사라지거나, 표를 바꾼 뒤에도 잠시 켜져 있는 옛 서버가 멈출 수 있는 SQL.
// shortcut: 글자만 봐서 UPDATE로 덮어쓰는 값과 새로 거는 제약은 거르지 못한다. 그것으로 문제가 생기면 규칙을 더한다.
const RISKY = [
  /\b(DROP|RENAME|TRUNCATE)\b/i,
  /\bDELETE\s+FROM\b/i,
  /\bSET\s+(NOT\s+NULL|DATA\s+TYPE)\b/i,
  /\bALTER\s+(COLUMN\s+)?\S+\s+TYPE\b/i,
];

/** 더하는 칸 하나씩. COLUMN은 빼고 쓸 수 있다. DECIMAL(10, 2)의 쉼표에서 끊지 않는다. */
const NEW_COLUMN = /\bADD\s+(?!(CONSTRAINT|CHECK|FOREIGN|PRIMARY|UNIQUE|VALUE)\b)(\([^)]*\)|[^,;(])*/gi;

/** @param {string} sql migration 파일 하나의 내용 */
export function isRisky(sql) {
  if (RISKY.some((rule) => rule.test(sql))) return true;
  // 기본값 없이 꼭 채워야 하는 칸을 더하면, 그 칸을 모르는 옛 서버가 저장하지 못한다.
  return [...sql.matchAll(NEW_COLUMN)].some(([column]) => /\bNOT\s+NULL\b/i.test(column) && !/\bDEFAULT\b/i.test(column));
}
