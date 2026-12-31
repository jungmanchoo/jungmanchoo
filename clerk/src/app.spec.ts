import { Logger } from "@nestjs/common";
import { afterAll, afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { calling, garment, heardText, readEvents, saidIn, samples, saying, serve, shownIn, startClerk, typesOf } from "./app.spec-util.js";

let clerk: Awaited<ReturnType<typeof startClerk>>;
beforeAll(async () => { clerk = await startClerk(); }, 30_000);
afterAll(() => clerk.stop());
beforeEach(() => { clerk.state.script = []; clerk.state.heard = []; clerk.state.dbIsDown = false; });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

const slacks = { path: "/products/slacks", productId: "slacks" };

test("이거 저한테 맞아요?: 재고, 가리키고, 말하고, 단추를 준 뒤 끝낸다", async () => {
  const item = { productId: "slacks", size: "M", hemCutCm: 0 };
  expect(await clerk.talk("이거 저한테 맞아요?", { page: slacks })).toEqual([
    { type: "working", text: "사이즈를 재 보고 있어요" },
    { type: "point", target: { kind: "size", size: "M" } },
    { type: "say", text: "M이 맞아요. 허리가 딱 맞고, L은 6cm 남아요. 길이는 4cm 줄이면 돼요. 다리 길이는 짐작한 치수라 조금 다를 수 있어요.", basis: { label: "허리 여유", value: "M 0cm, L 6cm" } },
    { type: "offer", offers: [
      { kind: "addToCart", label: "차콜 M 담기", item: { ...item, colorName: "차콜" } },
      { kind: "addToCart", label: "블랙 M 담기", item: { ...item, colorName: "블랙" } },
      { kind: "addToCart", label: "베이지 M 담기", item: { ...item, colorName: "베이지" } },
      { kind: "wear", label: "차콜 M 입어 보기", item: { ...item, colorName: "차콜", hemCutCm: 4 } },
    ] },
    { type: "done" },
  ]);
  // 분명한 첫 말이라 AI를 부르지 않는다.
  expect(clerk.state.heard).toEqual([]);
});

test("옷을 찾아 몇 벌이 맞는지 말한 뒤에도 몸 치수는 AI에게 보내지 않는다", async () => {
  clerk.state.script = [calling(["find_clothes", { kinds: ["pants"] }]), saying("네, 편하게 물어보세요.")];
  const conversationId = crypto.randomUUID();
  expect(saidIn(await clerk.talk("바지 보여 줘", { conversationId }))[0]).toContain("치수에 맞");
  await clerk.talk("그렇군요", { conversationId });
  const heard = heardText(clerk.state.heard);
  for (const secret of ["176", "waistGirth", "hipGirth", "bodyProfile", "measuredParts"]) expect(heard).not.toContain(secret);
});

test("쇼핑몰 서버가 손님을 알려 주지 못하면 맞는 옷을 말하지 않는다", async () => {
  clerk.state.script = [calling(["find_clothes", { kinds: ["pants"] }])];
  expect(saidIn(await clerk.talk("바지 보여 줘", { who: "down" }))).toEqual(["바지 조건으로 6벌 골라 왔어요."]);
});

test("몸 치수는 AI에게 보내지 않는다", async () => {
  clerk.state.script = [saying("네, 편하게 물어보세요.")];
  const conversationId = crypto.randomUUID();
  await clerk.talk("이거 저한테 맞아요?", { page: slacks, conversationId });
  await clerk.talk("그렇군요", { conversationId });
  const heard = heardText(clerk.state.heard);
  for (const secret of ["176", "waistGirth", "bodyProfile", "민준", "7b1f6c0e", "who=body"]) expect(heard).not.toContain(secret);
  expect(heard).toContain("손님 성별: 남성");
});

test("옷 찾기: 쓴 조건과 벌 수를 말하고 옷을 보여 준 뒤, AI에게 다시 묻지 않고 끝낸다", async () => {
  clerk.state.script = [calling(["find_clothes", { kinds: ["pants"], colors: ["black"], maxPrice: 45_000 }])];
  const events = await clerk.talk("입을 만한 4만 5천원 아래 검정 바지");
  expect(typesOf(events)).toEqual(["working", "say", "products", "offer", "done"]);
  expect(saidIn(events)).toEqual(["검은색, 45,000원 이하, 바지 조건으로 6벌 골라 왔어요. 모두 치수에 맞는 옷이에요."]);
  expect(clerk.state.heard).toHaveLength(1);
  expect(shownIn(events)).toHaveLength(6);
  for (const id of shownIn(events)) expect(garment(id)).toMatchObject({ kind: "pants", colors: expect.arrayContaining(["black"]) });
  for (const id of shownIn(events)) expect(garment(id).price).toBeLessThanOrEqual(45_000);
});

test("모델이 금액을 빠뜨리거나 다르게 적어도 손님이 말한 금액을 지킨다", async () => {
  for (const wrong of [{}, { maxPrice: 100_000 }]) {
    clerk.state.script = [calling(["find_clothes", { kinds: ["pants"], ...wrong }]), saying("바지예요.")];
    const shown = shownIn(await clerk.talk("입을 만한 4만원 이하 바지 있어요?"));
    expect(shown.length).toBeGreaterThan(0);
    for (const id of shown) expect(garment(id).price).toBeLessThanOrEqual(40_000);
  }
});

test("규칙이 다 읽지 못하는 금액은 모델이 적은 대로 둔다", async () => {
  const prices = async (text: string, given: object) => {
    clerk.state.script = [calling(["find_clothes", { kinds: ["pants"], ...given }]), saying("바지예요.")];
    return shownIn(await clerk.talk(text)).map((id) => garment(id).price);
  };
  for (const price of await prices("삼만원 이하 바지", { maxPrice: 30_000 })) expect(price).toBeLessThanOrEqual(30_000);
  for (const price of await prices("4만원 넘는 건 빼고 바지", { maxPrice: 40_000 })) expect(price).toBeLessThanOrEqual(40_000);
  expect((await prices("4만원 넘는 건 빼고 바지", {})).some((price) => price < 40_000)).toBe(true);
  for (const price of await prices("입을 만한 4만원 이상 바지", {})) expect(price).toBeGreaterThanOrEqual(40_000);
  const both = await prices("3~4만원대 바지", { minPrice: 30_000, maxPrice: 49_999 });
  expect(both.some((price) => price < 40_000)).toBe(true);
  expect(both.every((price) => price >= 30_000 && price < 50_000)).toBe(true);
});

test("화면에서 고른 사이즈나 말에 나온 사이즈를 물은 것으로 본다", async () => {
  for (const [text, size] of [["이 사이즈 저한테 맞아요?", "L"], ["L 사면 돼요?", "M"]]) {
    clerk.state.script = [calling(["measure_size", {}])];
    expect(saidIn(await clerk.talk(text, { page: { ...slacks, size } }))[0], text).toMatch(/^L은 허리가 6cm 남아요\. 손님에게는 M이 맞아요\./);
  }
});

test("여기 있는 거 말고, 그중에는 없다는 말은 그 옷들만 보여 달라는 말이 아니다", async () => {
  const visibleProductIds = ["knit", "oxford"];
  clerk.state.script = [calling(["find_clothes", { kinds: ["top"] }]), saying("다른 상의예요.")];
  expect(shownIn(await clerk.talk("여기 있는 거 말고 다른 상의 보여 줘", { page: { visibleProductIds } })).length).toBeGreaterThan(2);
  clerk.state.script = [calling(["find_clothes", { kinds: ["pants"] }]), saying("바지예요.")];
  expect(shownIn(await clerk.talk("여기 있는 거랑 어울리는 바지 보여 줘", { page: { visibleProductIds } }))).toHaveLength(6);
});

test("이어지는 말: 그중에 더 싼 것은 앞에서 보여 준 옷에서만 고르고, 남의 대화는 이어 볼 수 없다", async () => {
  const conversationId = crypto.randomUUID();
  const first = shownIn(await clerk.talk("바지 보여 줘", { conversationId }));
  // 모델이 "그중에"를 놓치고 전체에서 찾으려 해도 앞에서 보여 준 옷에서만 고른다.
  clerk.state.script = [calling(["find_clothes", { kinds: ["pants"], cheapestFirst: true }]), saying("싼 것부터 보여 드려요.")];
  const second = shownIn(await clerk.talk("그중에 좀 싼 거 있어?", { conversationId }));
  expect(second).toEqual([...first].sort((a, b) => garment(a).price - garment(b).price || second.indexOf(a) - second.indexOf(b)));
  expect(JSON.stringify(clerk.state.heard.at(-1))).toContain("바지 보여 줘");

  // 보고 있지 않은 옷이면 어떤 옷인지 밝힌다.
  clerk.state.script = [calling(["measure_size", { productId: second[0] }]), calling(["read_product", { productId: second[0], field: "washing", about: "세탁" }])];
  const { name } = garment(second[0]);
  expect(saidIn(await clerk.talk("첫 번째 거 맞아요?", { conversationId }))[0]).toMatch(new RegExp(`^${name} 치수로 재 봤어요\\. `));
  expect(saidIn(await clerk.talk("그거 세탁은요?", { conversationId }))).toEqual([`${name}의 세탁 방법은 상품 정보에 적혀 있지 않아요. 판매자에게 물어볼까요?`]);

  for (const who of ["other", "guest", "down"]) {
    clerk.state.script = [saying("어떤 옷을 찾으세요?")];
    await clerk.talk("그중에?", { conversationId, who });
    expect(JSON.stringify(clerk.state.heard.at(-1)), who).not.toContain("바지 보여 줘");
  }
});

test("누구인지 확인하지 못한 손님끼리도 쿠키가 다르면 대화가 섞이지 않는다", async () => {
  const conversationId = crypto.randomUUID();
  clerk.state.script = [saying("안녕하세요."), saying("안녕하세요.")];
  const body = (text: string) => ({ conversationId, text, page: { path: "/", visibleProductIds: [] } });
  await (await clerk.send(body("첫 손님의 말"), { who: "down; a=1" })).text();
  await (await clerk.send(body("둘째 손님의 말"), { who: "down; a=2" })).text();
  expect(JSON.stringify(clerk.state.heard[1])).not.toContain("첫 손님의 말");
});

test("여기 있는 거: 화면에 보이는 옷에서만 고르고, 화면에 없는 번호는 받지 않는다", async () => {
  clerk.state.script = [calling(["find_clothes", { among: "visible" }]), saying("이 둘이에요.")];
  expect(shownIn(await clerk.talk("여기 있는 거 중에 골라 줘", { page: { visibleProductIds: ["knit", "oxford"] } })).sort()).toEqual(["knit", "oxford"]);
  clerk.state.script = [calling(["measure_size", { productId: "tapered" }]), saying("어떤 옷을 말씀하세요?")];
  expect(typesOf(await clerk.talk("그거 맞아요?", { page: slacks }))).toEqual(["working", "say", "done"]);
});

test("로그인하지 않았거나 치수가 없으면 사이즈를 말하지 않고 다음 할 일을 알려 준다", async () => {
  const ask = async (who: string) => { clerk.state.script = [calling(["measure_size", {}])]; return clerk.talk("이거 맞아요?", { page: slacks, who }); };
  expect(await ask("guest")).toEqual([
    { type: "working", text: "사이즈를 재 보고 있어요" },
    { type: "say", text: "맞는 사이즈를 재려면 손님 치수가 필요해요. 로그인해 주시면 바로 재 드릴게요." },
    { type: "offer", offers: [{ kind: "open", label: "로그인", path: "/login" }] }, { type: "done" },
  ]);
  expect((await ask("noBody"))[2]).toEqual({ type: "offer", offers: [{ kind: "open", label: "체형 입력", path: "/join" }] });
  // 쇼핑몰 서버가 멈춘 것이지 로그인을 안 한 것이 아니다.
  const down = await ask("down");
  expect(typesOf(down)).toEqual(["working", "say", "done"]);
  expect(saidIn(down)[0]).toContain("불러오지 못했어요");
});

test("맞춤 추천을 끈 손님: 추천에 치수, 성별, 취향을 쓰지 않지만 직접 물으면 재 준다", async () => {
  clerk.state.script = [calling(["find_clothes", { kinds: ["pants"], fitsMe: true }])];
  expect(saidIn(await clerk.talk("나한테 맞는 바지", { who: "private" }))).toEqual(["맞춤 추천을 꺼 두셔서 몸에 맞는지는 거르지 못했어요. 바지 조건으로 6벌 골라 왔어요."]);
  expect(JSON.stringify(clerk.state.heard)).not.toMatch(/손님 성별|손님 취향/);
  expect(saidIn(await clerk.talk("이거 저한테 맞아요?", { page: slacks, who: "private" }))[0]).toContain("M이 맞아요");
});

test("몸에 맞는 것만: 입을 수 있는 옷만 보여 준다", async () => {
  // 허리 90, 엉덩이 104: 허리 여유 -1 이상 8 미만, 엉덩이 여유 1 이상인 사이즈가 하나는 있어야 한다.
  const isWearable = (id: string) => garment(id).sizes.some(({ waistFlatCm, hipFlatCm }) => waistFlatCm! * 2 - 90 >= -1 && waistFlatCm! * 2 - 90 < 8 && hipFlatCm! * 2 - 104 >= 1);
  const wearable = samples.filter(({ id, kind }) => kind === "skirt" && isWearable(id)).length + samples.filter(({ id, kind }) => kind === "pants" && isWearable(id)).length;
  expect(wearable).toBeLessThan(samples.filter(({ kind }) => kind === "pants" || kind === "skirt").length);
  const shown: string[] = [];
  for (const kinds of [["pants"], ["skirt"]]) {
    clerk.state.script = [calling(["find_clothes", { kinds, fitsMe: true, cheapestFirst: true }]), saying("골라 봤어요.")];
    shown.push(...shownIn(await clerk.talk("나한테 맞는 거", { who: "large" })));
  }
  expect(shown.length).toBeGreaterThan(0);
  expect(shown.filter((id) => !isWearable(id))).toEqual([]);
});

test("적힌 정보는 근거를 붙여 말하고, 없는 정보는 정해 둔 말로 답하고 판매자에게 묻게 한다", async () => {
  clerk.state.script = [calling(["read_product", { field: "material", about: "소재" }])];
  expect(await clerk.talk("소재가 뭐예요?", { page: slacks })).toEqual([
    { type: "working", text: "상품 정보를 읽고 있어요" },
    { type: "say", text: "소재는 '폴리에스터 68%, 레이온 28%, 스판 4%'라고 적혀 있어요.", basis: { label: "소재", value: "폴리에스터 68%, 레이온 28%, 스판 4%" } }, { type: "done" },
  ]);
  // 후기 글에 "후기"라는 말이 없어도, 읽은 것이면 후기라고 말할 수 있다.
  clerk.state.script = [calling(["read_product", { field: "reviews", about: "후기" }]), saying("후기를 보면 허리가 딱 맞다고 해요.")];
  expect(saidIn(await clerk.talk("후기 어때요?", { page: slacks }))).toEqual(["후기를 보면 허리가 딱 맞다고 해요."]);
  // 읽은 정보로 답하다가 사이즈 이야기를 덧붙이면 그 문장만 뺀다.
  clerk.state.script = [calling(["read_product", { field: "note", about: "설명" }]), saying("앞주름을 잡은 바지예요. 그래서 몸에 잘 맞아요.")];
  expect(saidIn(await clerk.talk("이 바지 어때요?", { page: slacks }))).toEqual(["앞주름을 잡은 바지예요."]);
  clerk.state.script = [calling(["read_product", { field: "washing", about: "세탁" }])];
  expect(await clerk.talk("세탁기에 돌려도 돼요?", { page: slacks })).toEqual([
    { type: "working", text: "상품 정보를 읽고 있어요" },
    { type: "say", text: "세탁 방법은 상품 정보에 적혀 있지 않아요. 판매자에게 물어볼까요?" },
    { type: "offer", offers: [{ kind: "askSeller", label: "판매자에게 묻기", productId: "slacks", topic: "wash", title: "세탁 방법 문의", question: "세탁기에 돌려도 돼요?" }] }, { type: "done" },
  ]);
});

test("AI가 확인하지 않고 지어낸 말은 내보내지 않는다", async () => {
  clerk.state.script = [saying("네, 세탁기에 돌려도 돼요.")];
  expect(typesOf(await clerk.talk("이거 세탁기에 돌려도 되고 안감도 있죠?", { page: slacks }))).toEqual(["say", "offer", "done"]);
  // 짐작한 사이즈는 빼고, 보고 있는 옷을 재서 답한다.
  clerk.state.script = [saying("M 사이즈로 사시면 돼요.")];
  expect(saidIn(await clerk.talk("이거 커요?", { page: slacks }))[0]).toMatch(/^일자 슬랙스 치수로 재 봤어요\. M이 맞아요\. 허리가 딱 맞고, L은 6cm 남아요\./);
  clerk.state.script = [saying("M이 맞아요.")];
  expect(saidIn(await clerk.talk("저는 뭐 입어요?"))).toEqual(["어떤 옷의 사이즈가 궁금하세요? 옷을 열어 놓고 물어보시면 바로 재 드릴게요."]);
  clerk.state.script = [saying("이 바지는 2만 9천원이에요.")];
  expect(saidIn(await clerk.talk("얼마예요?", { page: slacks }))).toEqual(["지금 보시는 옷은 39,000원이에요."]);
  // 옷을 찾은 뒤의 말은 코드가 하므로 값을 지어낼 수 없다.
  clerk.state.script = [calling(["find_clothes", { kinds: ["pants"] }]), saying("이 바지는 9,900원이에요.")];
  expect(saidIn(await clerk.talk("입을 만한 바지"))).toEqual(["바지 조건으로 6벌 골라 왔어요. 모두 치수에 맞는 옷이에요."]);
});

test("AI가 빈 답을 하거나 도구 이름을 글로 쓰면 한 번 더 묻고, 그래도 비거나 도구만 계속 불러도 말없이 끝내지 않는다", async () => {
  clerk.state.script = [saying(""), saying("안녕하세요.")];
  expect(saidIn(await clerk.talk("음"))).toEqual(["안녕하세요."]);
  clerk.state.script = [saying('find_clothes{kinds:["pants"]}'), saying("read_product를 써서 확인해 드릴게요.")];
  expect(saidIn(await clerk.talk("음"))[0]).toContain("잘 못 알아들었어요");
  clerk.state.script = [saying(""), saying(" ")];
  expect(await clerk.talk("음")).toEqual([{ type: "say", text: "제가 잘 못 알아들었어요. 찾는 옷이나 궁금한 점을 조금만 더 알려 주세요." }, { type: "done" }]);
  clerk.state.script = Array.from({ length: 9 }, () => calling(["measure_size", "{oops"], ["fly", {}]));
  const events = await clerk.talk("음");
  // 한 답에 AI를 세 번까지만 부른다. (docs/specs/clerk-agent.md의 "못 한 일")
  expect(clerk.state.heard).toHaveLength(2 + 2 + 2 + 3);
  expect(typesOf(events).slice(-2)).toEqual(["say", "done"]);
});

test("약속과 다른 요청은 400으로 답하고 AI를 부르지 않는다", async () => {
  const page = { path: "/", visibleProductIds: [] };
  const good = { conversationId: crypto.randomUUID(), text: "안녕", imageUrls: [], page };
  const wrong = [
    null, [], {}, { ...good, conversationId: undefined }, { ...good, conversationId: "../../a" }, { ...good, conversationId: "guest-shared-id" }, { ...good, text: "  " }, { ...good, text: 3 }, { ...good, text: "가".repeat(1_001) },
    { ...good, imageUrls: "http://a" }, { ...good, imageUrls: ["a", "b", "c", "d"] }, { ...good, page: undefined }, { ...good, page: { ...page, visibleProductIds: [1] } }, { ...good, page: { ...page, productId: {} } }, { ...good, page: { ...page, colorName: 3 } },
  ];
  for (const body of wrong) {
    const response = await clerk.send(body);
    expect(response.status, JSON.stringify(body)).toBe(400);
    expect(await response.json()).toMatchObject({ code: "BAD_REQUEST", message: expect.any(String) });
  }
  expect(clerk.state.heard).toEqual([]);
});

test("다른 사이트의 폼으로는 말을 걸 수 없다", async () => {
  const form = `conversationId=${crypto.randomUUID()}&text=hi&page[path]=/&page[visibleProductIds][]=slacks`;
  for (const type of ["application/x-www-form-urlencoded", "text/plain"]) {
    const response = await fetch(clerk.url, { method: "POST", headers: { origin: "https://evil.example", cookie: "who=body", "content-type": type }, body: form });
    expect(response.status).toBe(415);
    expect(await response.json()).toMatchObject({ code: "UNSUPPORTED_MEDIA_TYPE" });
    expect(response.headers.get("access-control-allow-origin")).not.toBe("https://evil.example");
  }
  expect(clerk.state.heard).toEqual([]);
});

test("AI가 멈추면 바로 답할 수 있는 단추를 주고, DB가 멈추면 읽을 수 있는 말이 든 error 하나로 끝낸다", async () => {
  vi.spyOn(Logger.prototype, "error").mockImplementation(() => {});
  const failed = { type: "error", code: "CLERK_FAILED", message: "지금은 답하기 어려워요. 잠시 뒤에 다시 말해 주세요." };
  clerk.state.script = [new Error("401 sk-secret")];
  expect(await clerk.talk("그렇군요")).toEqual([
    { type: "say", text: "지금은 자세히 답하기 어려워요. 아래 단추는 바로 답해 드릴 수 있어요." },
    { type: "offer", offers: ["소개팅 때 입을 바지", "5만 원 아래 바지", "검정 아우터 추천해 줘"].map((label) => ({ kind: "say", label })) }, { type: "done" },
  ]);
  clerk.state.script = [async () => { clerk.state.dbIsDown = true; return calling(["find_clothes", {}]); }];
  expect(await clerk.talk("입을 만한 바지")).toEqual([{ type: "working", text: "옷을 찾아보고 있어요" }, failed]);
});

test("60초가 지나면 멈춘다", async () => {
  const limit = new AbortController();
  vi.spyOn(AbortSignal, "timeout").mockImplementation((ms) => (ms === 60_000 ? limit.signal : new AbortController().signal));
  clerk.state.script = [() => { limit.abort(new DOMException("시간이 다 됨", "TimeoutError")); return new Promise(() => {}); }];
  expect(await clerk.talk("그렇군요")).toEqual([{ type: "error", code: "TOO_SLOW", message: expect.any(String) }]);
});

test("오래 걸리면 10초마다 아직 하고 있다고 알린다", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  let finish = (_: ReturnType<typeof saying>) => {};
  let asked = () => {};
  const started = new Promise<void>((resolve) => { asked = resolve; });
  clerk.state.script = [() => { asked(); return new Promise((resolve) => { finish = resolve; }); }];
  const answer = clerk.talk("그렇군요");
  await started;
  await vi.advanceTimersByTimeAsync(35_000);
  finish(saying("안녕하세요."));
  expect(typesOf(await answer)).toEqual(["working", "working", "working", "say", "done"]);
});

test("화면이 연결을 끊거나 새로 말하면 AI 부르기를 멈춘다", async () => {
  const body = { conversationId: crypto.randomUUID(), text: "그렇군요", page: { path: "/", visibleProductIds: [] } };
  const waiting = () => {
    let heard = (_: AbortSignal) => {};
    const signal = new Promise<AbortSignal>((resolve) => { heard = resolve; });
    const step = (_: unknown, given: AbortSignal) => { heard(given); return new Promise<never>(() => {}); };
    return { signal, step };
  };

  const closing = waiting();
  clerk.state.script = [closing.step];
  const screen = new AbortController();
  const response = await clerk.send(body, { signal: screen.signal });
  const closed = await closing.signal;
  screen.abort();
  await response.text().catch(() => {});
  await vi.waitFor(() => expect(closed.aborted).toBe(true));

  const replaced = waiting();
  clerk.state.script = [replaced.step, saying("새 말에 답했어요.")];
  const first = clerk.send(body).then((one) => one.text());
  const old = await replaced.signal;
  expect(readEvents(await (await clerk.send(body)).text())).toEqual([{ type: "say", text: "새 말에 답했어요." }, { type: "done" }]);
  expect(old.aborted).toBe(true);
  expect(readEvents(await first)).toEqual([{ type: "error", code: "REPLACED", message: expect.any(String) }]);
});

test("사진: 화면이 줄인 큰 사진도 말과 함께 받고, 본문이 너무 크면 거절한다", async () => {
  const photo = (size: number) => `data:image/jpeg;base64,${Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(size)]).toString("base64")}`;
  clerk.state.script = [calling(["find_clothes", { types: ["슬랙스"], colors: ["black"] }])];
  expect(shownIn(await clerk.talk("이런 거 있어요?", { imageUrls: [photo(1_500_000)] })).length).toBeGreaterThan(0);
  expect(JSON.stringify(clerk.state.heard)).not.toContain("base64");
  const page = { path: "/", visibleProductIds: [] };
  const refused = await clerk.send({ conversationId: crypto.randomUUID(), text: "", imageUrls: [photo(4_000_000)], page });
  expect(refused.status).toBe(413);
  expect(await refused.json()).toMatchObject({ code: "PAYLOAD_TOO_LARGE" });
});

test("사진: 글로 바꿔 옷을 찾고, 허락하지 않은 주소면 까닭을 알려 준다", async () => {
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(20)]);
  const { origin, server } = await serve((_, response) => response.end(png));
  clerk.imageOrigins.push(origin);
  clerk.state.script = [calling(["find_clothes", { types: ["슬랙스"], colors: ["black"] }])];
  const events = await clerk.talk("", { imageUrls: [`${origin}/a.png`] });
  expect(typesOf(events)).toEqual(["working", "working", "say", "products", "offer", "done"]);
  for (const id of shownIn(events)) expect(garment(id)).toMatchObject({ type: "슬랙스", colors: expect.arrayContaining(["black"]) });
  const heard = JSON.stringify(clerk.state.heard[0]);
  expect(heard).toContain("[손님이 보낸 사진 속 옷: 검정 슬랙스]");
  expect(heard).not.toContain("base64");

  clerk.state.seeing = "옷 없음";
  expect(saidIn(await clerk.talk("", { imageUrls: [`${origin}/a.png`] }))[0]).toContain("옷을 찾지 못했어요");
  clerk.state.seeing = "검정 슬랙스";
  expect((await clerk.talk("이거 찾아 줘", { imageUrls: ["http://169.254.169.254/latest"] })).at(-1)).toMatchObject({ type: "error", code: "PHOTO_REFUSED" });
  server.close();
});
