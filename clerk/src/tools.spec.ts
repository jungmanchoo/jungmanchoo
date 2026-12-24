import { expect, test } from "vitest";
import { samples } from "./app.spec-util.js";
import type { ClerkEvent } from "./contract.js";
import type { ReadQuery } from "./garment.js";
import { runTool, type Turn } from "./tools.js";

const dress = { ...samples[0]!, id: "dress", target: "여성" as const };

/** 여성 옷 한 벌만 있는 가게 */
function turnOf(text: string) {
  const asked: ReadQuery[] = [];
  const events: ClerkEvent[] = [];
  const turn: Turn = {
    store: { find: async (query) => { asked.push(query); return [undefined, "여성"].includes(query.conditions.target) ? [dress] : []; }, byIds: async () => [] },
    shopper: { kind: "guest" }, page: { path: "/", visibleProductIds: [] }, conversation: { turns: [], shownIds: [], known: [] },
    text, signal: new AbortController().signal, send: (event) => { events.push(event); },
  };
  return { turn, asked, events };
}

test("모델이 짐작한 대상에 맞는 옷이 없으면 풀고 찾고, 풀었다고 모델에게 알린다", async () => {
  const { turn, asked, events } = turnOf("원피스 있어요?");
  const { content } = await runTool("find_clothes", { kinds: ["dress"], target: "남성" }, turn);
  expect(asked.map(({ conditions }) => conditions.target)).toEqual(["남성", undefined]);
  expect(events).toEqual([{ type: "products", productIds: ["dress"] }]);
  expect(content).toMatchObject({ note: "남성 옷 가운데는 없어서 대상을 가리지 않고 찾았음. 그렇다고 말할 것" });
});

test("손님이 말한 대상과 아이 옷은 풀지 않는다", async () => {
  for (const [text, target] of [["남자 원피스 있어요?", "남성"], ["원피스 있어요?", "키즈"]]) {
    const { turn, asked, events } = turnOf(text!);
    expect(await runTool("find_clothes", { kinds: ["dress"], target }, turn), text).toEqual({ content: { found: [] } });
    expect(asked).toHaveLength(1);
    expect(events).toEqual([]);
  }
});
