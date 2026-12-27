import { api } from "@/api/client";
import type { ColorFamily, ProductQuery } from "@/api/contract";
import type { ClerkEvent } from "./agent-contract";
import type { Drop } from "./clerk-types";
import { askAgent, conversationId, endConversation } from "./agent-client";

/* 옷을 못 찾았을 때, 껄룩이가 알아들은 조건(notFound)을 하나씩 눌러서 뺄 수 있게 한다. */

/** 조건을 뺀다는 말. "검은색 빼고"라는 조건을 빼면 검은색도 찾는다. */
export const dropWords = (condition: string) => condition.endsWith(" 빼고") ? `${condition.slice(0, -" 빼고".length)}도 넣고` : `${condition} 빼고`;

const plainWords: Record<string, string> = { "밝은 색": "흰색", "저렴한 순서": "저렴한" };
/** 조건을 껄룩이가 다시 알아들을 수 있는 말로 바꾼다. 껄룩이의 규칙은 "39,000원"을 못 읽고 "3.9만원"은 읽는다. */
const sayable = (condition: string) => (plainWords[condition] ?? condition)
  .replace(/([\d,]+)원에서 ([\d,]+)원/, "$1원 이상 $2원 이하")
  .replace(/([\d,]+)원/g, (_, price: string) => `${Number(price.replaceAll(",", "")) / 10_000}만원`);

/** 껄룩이 서버는 "티셔츠"를 "반팔티", "긴팔티" 두 조건으로 말하는데, AI가 멈추면 옷 종류가 둘인 말에는 답하지 못한다. */
const sayAll = (conditions: string[]) => conditions.map(sayable).join(" ").replace("반팔티 긴팔티", "티셔츠");

/** 껄룩이 서버(clerk/src/search/words.ts의 colorWords)와 연습 규칙(find-clothes.ts)이 조건으로 말하는 색 이름 */
const colorNames: Record<string, ColorFamily> = {
  검은색: "black", 검정: "black", 회색: "gray", 흰색: "white", "밝은 색": "white", 베이지: "beige", 갈색: "brown", 빨간색: "red", 분홍색: "pink",
  카키: "khaki", 파란색: "blue", 노란색: "yellow", 초록색: "green", 보라색: "purple", 남색: "navy",
};
const genders: Record<string, ProductQuery["gender"]> = { 남성: "male", 여성: "female", 유니섹스: "unisex" };
/** 색, 값, 성별만 남았으면 쇼핑몰 서버에서 찾을 조건으로 바꾼다. 하나라도 다른 조건이 있으면 null */
function shopQuery(conditions: string[]): ProductQuery | null {
  const query: ProductQuery = {};
  for (const condition of conditions) {
    const color = colorNames[condition];
    const [first, last] = [...condition.matchAll(/([\d,]+)원/g)].map(([, price]) => Number(price.replaceAll(",", "")));
    if (color) query.color = [...(query.color ?? []), color];
    else if (genders[condition]) query.gender = genders[condition];
    else if (last !== undefined) Object.assign(query, { minPrice: first, maxPrice: last });
    else if (first !== undefined) query[condition.endsWith("이상") ? "minPrice" : "maxPrice"] = first;
    else return null;
  }
  return query;
}

/** 이만큼 기다려도 모르면 모두 단추로 보여 준다. */
const CHECK_MS = 1_500;

/** 뺄 수 있는 조건을 고른다. 빼도 옷이 없는 줄 미리 알 수 있으면 헛누르지 않게 보여 주지 않는다. 조건이 하나뿐이면 빼고 찾을 것이 없다. */
export async function dropsOf(conditions: string[]): Promise<Drop[]> {
  if (conditions.length < 2) return [];
  const drops = conditions.map((condition) => ({ condition, left: conditions.filter((one) => one !== condition) }));
  const isEmpty = async ({ left }: Drop) => {
    // 옷 종류가 남으면 껄룩이가 찾으므로 여기서는 알 수 없다.
    const query = shopQuery(left);
    return !!query && (await api.products({ ...query, limit: 1 })).total === 0;
  };
  const late = new Promise<boolean>((resolve) => setTimeout(resolve, CHECK_MS, false));
  const empty = await Promise.all(drops.map((drop) => Promise.race([isEmpty(drop).catch(() => false), late])));
  const useful = drops.filter((_, index) => !empty[index]);
  return useful.length > 0 ? useful : drops;
}

/** 남은 조건으로 다시 찾는다. 앞에서 말한 조건이 다시 섞이지 않게 새 대화로 시작한다. */
export async function* findWith(conditions: string[], signal: AbortSignal): AsyncGenerator<ClerkEvent> {
  endConversation();
  const query = shopQuery(conditions);
  // 껄룩이의 규칙은 옷 종류가 없는 말을 못 알아듣는다. AI가 멈춰도 답할 수 있게 쇼핑몰 서버에서 바로 찾는다.
  if (!query) return yield* askAgent({ conversationId: conversationId(), text: `${sayAll(conditions)} 찾아줘`, imageUrls: [], page: { path: "/", visibleProductIds: [] } }, signal);
  yield { type: "working", text: "옷을 찾아보고 있어요" };
  const { items } = await api.products({ ...query, limit: 6 });
  const words = conditions.join(", ");
  if (items.length === 0) {
    yield { type: "say", text: `${words} 조건에 맞는 옷을 못 찾았어요.` };
    return yield { type: "notFound", conditions };
  }
  yield { type: "say", text: `${words} 조건으로 ${items.length}벌 골라 왔어요.` };
  yield { type: "products", productIds: items.map(({ id }) => id) };
}
