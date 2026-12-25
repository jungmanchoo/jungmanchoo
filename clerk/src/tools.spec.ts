import { expect, test } from "vitest";
import { samples } from "./app.spec-util.js";
import type { ClerkEvent, PageView } from "./contract.js";
import type { ReadQuery } from "./garment.js";
import { exampleShoppers } from "./shopper-examples.js";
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

test("담기와 입어 보기 단추: 손님이 말한 색, 화면에서 고른 색 순서로 따른다", async () => {
  const slacks = samples.find(({ id }) => id === "slacks")!;
  const { bodyProfile } = exampleShoppers.body.body;
  const labels = async (text: string, page: Partial<PageView>) => {
    const { turn, events } = turnOf(text);
    const shopper = { kind: "member", id: "body", personalized: true, taste: null, sex: "male", bodyProfile } as Turn["shopper"];
    await runTool("measure_size", { productId: "slacks" }, { ...turn, shopper, page: { path: "/products/slacks", productId: "slacks", visibleProductIds: [], ...page }, store: { ...turn.store, byIds: async () => [slacks] } });
    return events.flatMap((event) => (event.type === "offer" ? event.offers.map(({ label }) => label) : []));
  };
  expect(await labels("저한테 맞는 걸로 담아 줘", { colorName: "블랙" })).toEqual(["블랙 M 담기", "블랙 M 입어 보기"]);
  expect(await labels("베이지로 담아 줘", { colorName: "블랙" })).toEqual(["베이지 M 담기", "베이지 M 입어 보기"]);
  const all = ["차콜 M 담기", "블랙 M 담기", "베이지 M 담기", "차콜 M 입어 보기"];
  // 이 옷의 색 이름과 다르게 말했거나, 없는 색이거나, 다른 옷 화면에서 고른 색이면 좁히지 않는다.
  expect(await labels("회색으로 담아 줘", { colorName: "블랙" })).toEqual(all);
  expect(await labels("저한테 맞아요?", { colorName: "핑크" })).toEqual(all);
  expect(await labels("저한테 맞아요?", { productId: "other", visibleProductIds: ["slacks"], colorName: "블랙" })).toEqual(all);
});
