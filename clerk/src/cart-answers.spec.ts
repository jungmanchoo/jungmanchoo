import type { RequestListener } from "node:http";
import { Logger } from "@nestjs/common";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { calling, heardText, saidIn, saying, shownIn, startClerk } from "./app.spec-util.js";

/* 장바구니를 묻는 단추. 글은 화면의 screen-questions.ts가 보여 주는 것과 같아야 한다. */
const FIT = "담은 옷 저한테 다 맞아요?";
const STOCK = "곧 품절되는 옷 있어요?";
const MATCH = "담은 옷이랑 어울리는 옷 찾아 줘";

let clerk: Awaited<ReturnType<typeof startClerk>>;
beforeAll(async () => { clerk = await startClerk(); }, 30_000);
afterAll(() => clerk.stop());

type Line = { id: string; name?: string; size?: string; colorName?: string; hemCutCm?: number; checked?: boolean; quantity?: number; left?: number | null };
const names: Record<string, string> = { slacks: "일자 슬랙스", knit: "라운드 니트", tapered: "테이퍼드 슬랙스", "wide-slacks": "와이드 슬랙스", "slacks-2": "데일리 일자 슬랙스" };
const answering = (status: number, body: unknown): RequestListener => (_, response) => { response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body)); };
const put = (...lines: Line[]) => {
  clerk.cart.answer = answering(200, {
    items: lines.map(({ id, name = names[id] ?? id, size = "M", colorName = "블랙", hemCutCm = 0, checked = true, quantity = 1, left = null }) => ({ product: { id, name }, size, colorName, hemCutCm, checked, quantity, left })),
    nextCursor: null, total: lines.length,
  });
};
const sql = (query: string, values: unknown[] = []) => clerk.memory.query(query, values);
beforeEach(async () => {
  clerk.state.heard.length = 0;
  clerk.state.script = [];
  clerk.cart.asked.length = 0;
  await sql("update search_products set sold_out = false, meaning = null");
});

const said = async (text: string, who?: string) => saidIn(await clerk.talk(text, { who })).join(" ");

test("장바구니를 못 읽으면 비었다고 하지 않고, 비었으면 비었다고 한다", async () => {
  clerk.cart.answer = answering(500, {});
  for (const label of [FIT, STOCK, MATCH]) expect(await said(label)).toBe("장바구니를 불러오지 못했어요. 잠시 뒤에 다시 물어봐 주세요.");
  put();
  expect(await said(FIT, "guest")).toBe("장바구니에 담은 옷이 없어요.");
  expect(clerk.cart.asked).toHaveLength(4);
  expect(clerk.state.heard).toEqual([]);
});

test("안 맞는 옷, 알 수 없는 옷, 맞는 옷 순서로 말하고 맞는 사이즈를 알려 준다", async () => {
  await sql("update search_products set kind = 'dress' where id = 'wide-slacks'");
  put({ id: "knit" }, { id: "slacks", size: "S" }, { id: "slacks", size: "S", colorName: "차콜" }, { id: "tapered", size: "XXXL" }, { id: "gone", name: "사라진 옷" }, { id: "wide-slacks" });
  const text = await said(FIT);
  await sql("update search_products set kind = 'pants' where id = 'wide-slacks'");
  expect(text).toBe("일자 슬랙스 S는 허리가 6cm 작아요. M은 맞지만 길이가 4cm 길어서 줄이면 돼요. 테이퍼드 슬랙스 XXXL, 사라진 옷 M, 와이드 슬랙스 M은 치수를 견줄 수 없어 맞는지 모르겠어요. 나머지는 맞아요. 가슴둘레와 다리 길이는 짐작한 치수라 조금 다를 수 있어요.");
});

test("다 맞으면 이름을 셋까지 말하고, 짐작한 치수면 그렇다고 한다. 맞춤 추천을 꺼도 직접 물으면 잰다", async () => {
  put({ id: "knit" }, { id: "slacks", hemCutCm: 4 }, { id: "slacks", size: "L", hemCutCm: 6 }, { id: "slacks-2", hemCutCm: 6 });
  const text = "라운드 니트 M, 일자 슬랙스 M, 일자 슬랙스 L 외 1벌은 모두 맞아요. 가슴둘레는 짐작한 치수라 조금 다를 수 있어요.";
  expect(await said(FIT)).toBe(text);
  expect(await said(FIT, "private")).toBe(text);
});

test("긴 바지는 맞는다고만 하지 않고, 줄이기로 한 만큼은 뺀다", async () => {
  put({ id: "slacks" }, { id: "knit" });
  expect(await said(FIT)).toContain("일자 슬랙스 M은 길이가 4cm 길어서 줄이면 돼요. 나머지는 맞아요.");
  // 같은 옷을 한 줄만 줄이기로 했으면 다른 줄은 아직 길다.
  put({ id: "slacks", hemCutCm: 4 }, { id: "slacks" });
  expect(await said(FIT)).toContain("일자 슬랙스 M은 길이가 4cm 길어서 줄이면 돼요.");
  put({ id: "slacks", hemCutCm: 1 });
  expect(await said(FIT)).toContain("일자 슬랙스 M은 1cm를 줄여도 길이가 3cm 길어요.");
});

/** 견본 옷 하나의 사이즈표를 바꿔 묻고 되돌린다. */
async function saidWith(change: (row: Record<string, unknown>) => object, facts: object, size = "M") {
  const { rows: [before] } = await sql("select sizes, facts from search_products where id = 'slacks'");
  const { sizes, facts: old } = before as { sizes: Record<string, unknown>[]; facts: object };
  await sql("update search_products set sizes = $1, facts = $2 where id = 'slacks'", [JSON.stringify(sizes.map((row) => ({ ...row, ...change(row) }))), JSON.stringify({ ...old, ...facts })]);
  put({ id: "slacks", size, hemCutCm: 6 });
  const text = await said(FIT);
  await sql("update search_products set sizes = $1, facts = $2 where id = 'slacks'", [JSON.stringify(sizes), JSON.stringify(old)]);
  return text;
}

test("옷의 치수를 모르거나 짐작했으면 그렇다고 한다", async () => {
  expect(await saidWith(() => ({ inseamCm: null }), {})).toContain("일자 슬랙스 M은 길이 치수가 적혀 있지 않아 거기는 견주지 못했어요.");
  // 담은 옷이 안 맞아 권하는 다른 사이즈도 마찬가지다.
  expect(await saidWith(() => ({ inseamCm: null }), {}, "S")).toContain("M은 맞아요. 일자 슬랙스 M은 길이 치수가 적혀 있지 않아 거기는 견주지 못했어요.");
  expect(await saidWith(() => ({ inseamCm: 95 }), {})).toContain("일자 슬랙스 M은 길이가 16cm 길어서 6cm를 줄여도 조금 길어요.");
  expect(await saidWith(() => ({ guessed: ["waistFlatCm"] }), {})).toContain("일자 슬랙스 M의 허리 치수는 단면인지 둘레인지 적혀 있지 않아서 짐작했어요.");
  expect(await saidWith(() => ({ estimated: ["waistFlatCm"] }), {})).toContain("일자 슬랙스 M의 허리 치수는 판매자가 어림잡은 값이에요.");
  expect(await saidWith(() => ({}), { waistBanding: "전체 밴딩" }, "S")).toContain("허리가 고무줄이라 늘어나지만");
});

test("잴 수 없는 손님에게는 사이즈를 잴 때와 같은 말을 한다", async () => {
  put({ id: "slacks" });
  for (const [who, start, path] of [["guest", "맞는 사이즈를 재려면 손님 치수가 필요해요. 로그인", "/login"], ["noBody", "맞는 사이즈를 재려면 손님 치수가 필요해요. 키와", "/join"], ["down", "지금은 손님 치수를 불러오지 못했어요.", null]] as const) {
    const events = await clerk.talk(FIT, { who });
    expect(saidIn(events)[0], who).toContain(start);
    expect(events.flatMap((event) => (event.type === "offer" ? event.offers : [])), who).toEqual(path ? [expect.objectContaining({ kind: "open", path })] : []);
  }
});

test("재고는 같은 옷의 줄을 더해서 보고, 모르는 것은 품절이라 하지 않는다", async () => {
  put({ id: "slacks", left: 0 }, { id: "knit", quantity: 2, left: 3 }, { id: "knit", quantity: 2, left: 3 }, { id: "tapered", left: 3 }, { id: "slacks-2", left: 4 }, { id: "wide-slacks", left: null });
  expect(await said(STOCK, "guest")).toBe("일자 슬랙스 블랙 M은 품절이에요. 라운드 니트 블랙 M(3벌 남음, 4벌 담음)은 담은 수만큼 살 수 없어요. 테이퍼드 슬랙스 블랙 M(3벌 남음)이 곧 품절될 수 있어요. 나머지 1가지는 재고를 알 수 없어요.");
  put({ id: "slacks", left: 4 }, { id: "knit" });
  expect(await said(STOCK)).toBe("일자 슬랙스 블랙 M은 곧 품절될 정도는 아니에요. 나머지 1가지는 재고를 알 수 없어요.");
  put({ id: "slacks" });
  expect(await said(STOCK)).toBe("담은 옷의 재고는 알 수 없어요.");
  expect(clerk.state.heard).toEqual([]);
});

const near = (at: number) => `[${Array.from({ length: 1024 }, (_, index) => (index === at ? 1 : 0.001)).join(",")}]`;

test("어울리는 옷은 체크한 옷을 기준으로 그 뜻에 가까운 것부터 찾고, 담은 옷은 빼며, AI를 부르지 않는다", async () => {
  // 담은 니트가 뜻으로는 가장 가까워서, 빼지 않으면 첫 번째로 나온다.
  await sql("update search_products set meaning = $1::vector where id = 'knit'", [near(0)]);
  for (const [id, at] of [["slacks", 0], ["wide-slacks", 1], ["knit-2", 0], ["knit-3", 1]] as const) await sql("update search_products set meaning = $2::vector where id = $1", [id, near(at)]);
  const lists: string[][] = [];
  for (const base of ["slacks", "wide-slacks"]) {
    put({ id: "knit", checked: false }, { id: base });
    const events = await clerk.talk(MATCH, { who: "guest" });
    expect(saidIn(events)[0]).toContain(`${names[base]}에 어울리는 옷으로`);
    expect(shownIn(events)).not.toContain("knit");
    lists.push(shownIn(events));
  }
  expect(lists[0]![0]).toBe("knit-2");
  expect(lists[1]![0]).toBe("knit-3");
  expect(clerk.state.heard).toEqual([]);
});

test("코드가 고른 어울리는 색이라도 손님이 피하는 색이면 뒤로 보낸다", async () => {
  const { rows } = await sql("select id, colors from search_products where kind in ('top', 'outer')");
  await sql("update search_products set colors = '{black}' where kind in ('top', 'outer')");
  await sql("update search_products set colors = '{white}' where id = 'knit-3'");
  for (const [id, at] of [["slacks", 0], ["knit-2", 0], ["knit-3", 0]] as const) await sql("update search_products set meaning = $2::vector where id = $1", [id, near(at)]);
  put({ id: "slacks" });
  const before = shownIn(await clerk.talk(MATCH))[0];
  const color = before === "knit-3" ? "white" : "black";
  const kept = clerk.memories.answer;
  clerk.memories.answer = answering(200, { items: [{ id: "0", createdAt: "2026-12-27T00:00:00Z", text: "이 색은 안 입어요", likes: false, conditions: { colors: [color] } }], nextCursor: null, total: 1 });
  const after = shownIn(await clerk.talk(MATCH))[0];
  clerk.memories.answer = kept;
  for (const { id, colors } of rows as { id: string; colors: string[] }[]) await sql("update search_products set colors = $2 where id = $1", [id, colors]);
  expect([before, after].sort()).toEqual(["knit-2", "knit-3"]);
});

test("코드가 고른 색의 옷이 없으면 말없이 색을 뺀다", async () => {
  const { rows } = await sql("select id, colors from search_products where kind in ('top', 'outer')");
  await sql("update search_products set colors = '{red}' where kind in ('top', 'outer')");
  put({ id: "slacks" });
  const events = await clerk.talk(MATCH);
  for (const { id, colors } of rows as { id: string; colors: string[] }[]) await sql("update search_products set colors = $2 where id = $1", [id, colors]);
  expect(shownIn(events).length).toBeGreaterThan(0);
  expect(saidIn(events).join()).not.toContain("뺐어요");
});

test("어울리는 옷이 없어도 AI를 부르지 않고, 담은 옷을 모르면 그렇다고 한다", async () => {
  await sql("update search_products set sold_out = true where kind in ('top', 'outer')");
  put({ id: "slacks" });
  const events = await clerk.talk(MATCH);
  expect(saidIn(events)).toEqual(["일자 슬랙스에 어울리는 옷을 못 찾았어요."]);
  expect(events).toContainEqual({ type: "offer", offers: [{ kind: "say", label: "싼 옷부터 보여 줘" }] });
  put({ id: "gone", name: "사라진 옷" });
  expect(await said(MATCH)).toBe("담은 옷의 정보를 찾지 못해서 어울리는 옷을 고르지 못했어요.");
  expect(clerk.state.heard).toEqual([]);
});

test("치수와 재고의 답은 대화에 남기지 않고, 어울리는 옷은 남긴다. 쿠키는 로그에 없다", async () => {
  const logged = (["log", "warn", "error"] as const).map((level) => vi.spyOn(Logger.prototype, level));
  const conversationId = crypto.randomUUID();
  put({ id: "slacks", name: "비밀 바지", size: "S", left: 2 });
  await clerk.talk(FIT, { conversationId });
  await clerk.talk(STOCK, { conversationId });
  clerk.state.script = [saying("네."), saying("네.")];
  await clerk.talk("음 글쎄", { conversationId });
  for (const secret of ["비밀 바지", "6cm", "2벌", "answer_cart"]) expect(heardText(clerk.state.heard)).not.toContain(secret);
  await clerk.talk(MATCH, { conversationId });
  await clerk.talk("음 그렇구나", { conversationId });
  expect(heardText(clerk.state.heard.at(-1))).toContain("일자 슬랙스에 어울리는 옷으로");
  clerk.cart.answer = answering(500, {});
  await clerk.talk(STOCK, { conversationId });
  expect(JSON.stringify(logged.map((spy) => spy.mock.calls))).not.toContain("who=");
  expect(clerk.cart.asked.at(-1)!.cookie).toBe("who=body");
  for (const spy of logged) spy.mockRestore();
});

test("단추와 다르게 물으면 담은 옷을 AI에게 알려 주고, AI가 고른 옷으로 답한다", async () => {
  put({ id: "knit", size: "S" }, { id: "slacks", hemCutCm: 4 });
  clerk.state.script = [calling(["measure_size", { productId: "knit", size: "M" }])];
  expect(await said("담은 니트 한 치수 큰 건 어때요?")).toContain("라운드 니트 치수로 재 봤어요.");
  expect(String(clerk.state.heard[0]![0]!.content)).toContain('"inCart":{"size":"S","color":"블랙"}');

  clerk.state.script = [calling(["find_clothes", { goesWith: "slacks", kinds: ["top"], rest: "단정한" }])];
  expect(await said("담은 바지에 어울리는 윗옷 있어요?")).toContain("일자 슬랙스에 어울리는");
  clerk.state.script = [calling(["answer_cart", { about: "list" }])];
  expect(await said("장바구니에 뭐 있어요?")).toBe("장바구니에는 라운드 니트 블랙 S, 일자 슬랙스 블랙 M이 담겨 있어요. 빼거나 바꾸기와 합친 금액은 장바구니 화면에 있어요.");
  clerk.state.script = [calling(["answer_cart", { about: "stock" }])];
  expect(await said("담은 것 중에 품절 임박한 거 있나요?")).toBe("담은 옷의 재고는 알 수 없어요.");
});

test("장바구니를 묻지 않으면 읽지 않고, 못 읽었거나 비었으면 AI에게 그렇다고 한다", async () => {
  put({ id: "knit" });
  for (const text of ["니트 찾아 줘", "장바구니에 담아 줘", "이거 담아 주세요"]) {
    clerk.state.script = [saying("네, 어떤 옷일까요?")];
    await said(text);
  }
  expect(clerk.cart.asked).toHaveLength(0);
  clerk.state.script = [calling(["answer_cart", { about: "list" }]), saying("무엇을 찾으세요?")];
  expect(await said("장바구니에 담아 줘")).not.toContain("담겨 있어요");

  put();
  clerk.state.script = [saying("아직 담은 옷이 없어요.")];
  expect(await said("담은 셔츠 한 치수 큰 건 어때요?")).toBe("아직 담은 옷이 없어요.");
  expect(heardText(clerk.state)).toContain("장바구니는 비어 있다");
  clerk.cart.answer = answering(500, {});
  clerk.state.script = [saying("장바구니를 불러오지 못했어요.")];
  await said("담은 셔츠 한 치수 큰 건 어때요?");
  expect(heardText(clerk.state)).toContain("장바구니를 불러오지 못했다");
});
