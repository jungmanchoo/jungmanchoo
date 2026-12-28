import type { Conditions, FactField, Garment } from "../garment.js";
import type { Rule } from "./questions.js";

/*
 * 규칙을 만들 때 보지 않은 말. 규칙이 AI만큼 답하는지 말 하나하나를 견준다. (pnpm score fresh)
 * 규칙을 고치는 데 쓴 말은 새 말로 바꾼다. 그러지 않으면 외운 말로 채점하게 된다.
 */
export type FreshQuestion =
  /** must는 손님이 말로 밝힌 조건, right는 찾던 옷. must를 어기면 0점 */
  | { part: "search"; text: string; right: Rule; must?: Rule }
  /** 상품 화면에서 묻는다. 적혀 있으면 field의 값을, 없으면 topic으로 판매자에게 묻는 단추를 주어야 한다. */
  | { part: "product"; text: string; field: FactField; topic?: "delivery" | "return" | "sheer" | "hem" | "other" }
  /** 상품 화면에서 묻는다. asked는 손님이 말한 사이즈 */
  | { part: "fit"; text: string; asked?: string }
  /** first로 옷을 찾은 다음에 하는 말 */
  | { part: "followUp"; first: string; text: string; right: Rule; must?: Rule }
  /** 맞는 옷이 없을 말. must는 조건을 풀어도 남아야 하는 조건 */
  | { part: "notFound"; text: string; must: Rule }
  /** 상품 화면에서 묻는다. */
  | { part: "outfit"; text: string; kinds: Garment["kind"][]; must: Pick<Conditions, "maxPrice" | "season"> }
  /** 후기, 상품 설명, 인사. about은 답에 있어야 할 말이고, null이면 사람이 읽고 정한다. onProduct면 상품 화면에서 묻는다. */
  | { part: "talk"; text: string; about: RegExp | null; onProduct?: true }
  /** 규칙이 답하면 안 되는 말 */
  | { part: "leave"; text: string; onProduct?: true };

export const freshQuestions: FreshQuestion[] = [
  { part: "search", text: "바지", right: ({ kind }) => kind === "pants" },
  { part: "product", text: "소재가 뭐예요?", field: "material" },
];
