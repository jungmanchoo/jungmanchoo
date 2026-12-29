import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { calling, saidIn, samples, saying, shownIn, startClerk } from "./app.spec-util.js";
import type { Db } from "./db.js";
import { digest, putDigest } from "./garments/reviews.js";
import { searchQuestions } from "./score/questions.js";
import { type Opinion, opinionsIn } from "./search/opinions.js";
import { readReviewWish } from "./search/review-wish.js";

describe("후기 한 줄에서 의견 읽기", () => {
  test.each<[line: string, opinions: Opinion[]]>([
    ["속이 비쳐요", ["비침:있다"]], ["안 비쳐요", ["비침:없다"]], ["흰색인데 비치지 않아요", ["비침:없다"]], ["비침은 전혀 없었어요", ["비침:없다"]], ["비침 걱정 없이 입어요", ["비침:없다"]],
    ["얇은데 안 비쳐요", ["두께:얇다", "비침:없다"]], ["안 비치는데 얇아요", ["비침:없다", "두께:얇다"]],
    ["보풀이 금방 생겨요", ["보풀:있다"]], ["보풀 안 생겨요", ["보풀:없다"]], ["구김이 잘 가요", ["구김:있다"]], ["구김이 거의 안 가요", ["구김:없다"]], ["배낭에 구겨 넣었는데도 구김이 없어요", ["구김:없다"]],
    ["빨았더니 줄었어요", ["세탁:줄다"]], ["두 번 빨아도 줄지 않아요", ["세탁:그대로"]], ["세탁기 돌렸는데 그대로예요", ["세탁:그대로"]], ["줄어든 건 없었어요", ["세탁:그대로"]],
    ["무겁지 않아요", ["무게:가볍다"]], ["까끌거리지 않아요", ["촉감:부드럽다"]], ["안 춥고 좋아요", ["보온:따뜻하다"]], ["추운 날 입었는데 따뜻해요", ["보온:따뜻하다"]], ["냄새가 심해요", ["냄새:있다"]], ["냄새 안 나요", ["냄새:없다"]],
    ["잘 늘어나요", ["신축성:있다"]], ["신축성이 없어요", ["신축성:없다"]], ["하나도 안 늘어나요", ["신축성:없다"]], ["허리가 안 조여요", ["허리:편하다"]], ["어깨가 끼어요", ["어깨:낀다"]], ["새 옷 냄새 같은 건 전혀 없었어요", ["냄새:없다"]], ["늘어나는 옷은 아니에요", ["신축성:없다"]], ["햇빛을 받아도 비치는 일은 없었어요", ["비침:없다"]], ["구김이 거의 남지 않아요", ["구김:없다"]], ["비쳐서 안에 하나 입어요", ["비침:있다"]], ["기장이 길어요", ["길이:길다"]],
    ["비칠 정도는 아니에요", ["비침:없다"]], ["비치는 편은 아니에요", ["비침:없다"]], ["비침이 적어요", ["비침:없다"]], ["구김이 덜 가요", ["구김:없다"]], ["보풀이 적어요", ["보풀:없다"]], ["비치는지 걱정했는데 안 비쳐요", ["비침:없다"]],
    ["신축성이 약해요", ["신축성:없다"]], ["신축성이 좋지는 않아요", ["신축성:없다"]], ["냄새가 약하게 나요", ["냄새:있다"]], ["몸무게가 줄었어요", []],
    // 뒤집은 뜻이 분명하지 않거나, 일어나지 않은 일이거나, 옷 이야기가 아니면 세지 않는다.
    ["기장이 길지 않아요", []], ["비칠까 걱정했어요", []], ["무거울 줄 알았어요", []], ["키가 큰 편이에요", []], ["작년에도 샀어요", []], ["목이 늘어났어요", []], ["색이 예뻐요", []], ["", []],
  ])("%s", (line, opinions) => expect(opinionsIn(line)).toEqual(opinions));
});

describe("후기로 찾아 달라는 말", () => {
  test.each([
    ["후기 좋은 바지", { by: "stars" }, "바지"], ["별점 높은 순으로 코트 보여줘", { by: "stars" }, "코트 보여줘"], ["평점이 제일 높은 셔츠", { by: "stars" }, "셔츠"], ["후기 많은 코트", { by: "count" }, "코트"], ["리뷰 많은 순으로 니트", { by: "count" }, "니트"],
    ["안 비친다는 후기 많은 셔츠", { by: "opinion", opinion: "비침:없다" }, "셔츠"], ["비친다는 후기 많은 셔츠", { by: "opinion", opinion: "비침:있다" }, "셔츠"], ["셔츠 중에 구김 안 간다는 리뷰 많은 거", { by: "opinion", opinion: "구김:없다" }, "셔츠 중에 거"],
    ["코트 따뜻하다는 후기 많은 걸로", { by: "opinion", opinion: "보온:따뜻하다" }, "코트 걸로"], ["후기에 허리 편하다는 말 많은 바지", { by: "opinion", opinion: "허리:편하다" }, "바지"], ["빨아도 줄지 않는다는 후기 있는 니트", { by: "opinion", opinion: "세탁:그대로" }, "니트"],
  ])("%s", (text, wish, left) => expect(readReviewWish(text)).toEqual({ wish, left }));

  test("후기를 말하지 않았거나 뜻이 분명하지 않으면 읽지 않는다", () => {
    const others = ["안 비치는 셔츠", "따뜻한 코트", "후기 어때요?", "후기에 길다는 말 있어요?", "후기 좋은 편이에요?", "이거 후기 많은가요?", "작다는 후기 없는 바지", "보풀 생긴다는 말이 후기에 없는 니트", "비싸다는 후기 많은 코트", "후기 좋은 거 말고", "후기 쓰면 적립금 줘요?", "계단 후기", "",
      "안 두껍다는 후기 많은 패딩", "별로 안 작다는 후기 많은 바지", "작다는 후기 많은 거 말고 바지", "작다는 후기 많은 건 빼고 바지", "작다는 후기 많은 옷은 싫어요", "작다는 후기 있는데 다른 바지 추천해줘", "길다는 후기가 걱정인데 다른 바지", "보풀 생긴다는 후기 많아서 다른 니트 보여줘",
      "비친다는 후기 싫어요 셔츠 찾아줘", "비친다는 후기가 안 달린 셔츠", "안 비친다는 후기 많은 편이에요?", "이 바지 후기 많은데 어울리는 셔츠 찾아줘", "이거 후기 좋은데 비슷한 거 있어요?", "후기 많은 순 말고 싼 순으로 바지"];
    expect(others.filter((text) => readReviewWish(text))).toEqual([]);
    // 채점에 쓰는 옷 찾기 말은 하나도 후기로 읽지 않으므로 결과가 전과 같다.
    expect(searchQuestions.map(({ text }) => text).filter((text) => readReviewWish(text))).toEqual([]);
  });
});

test("긴 말도 바로 읽는다", () => {
  const startedAt = performance.now();
  for (const word of ["허리", "어깨", "사이즈", "안 ", "허리가 "]) { opinionsIn(word.repeat(500)); readReviewWish(`${word.repeat(400)}다는 후기 많은 바지`); }
  expect(performance.now() - startedAt).toBeLessThan(500);
});

describe("대화", () => {
  let clerk: Awaited<ReturnType<typeof startClerk>>;
  beforeAll(async () => { clerk = await startClerk(); }, 30_000);
  afterAll(() => clerk.stop());
  beforeEach(async () => { clerk.state.script = []; clerk.state.heard = []; await clerk.memory.query("delete from review_digests"); });

  const review = (id: string, stars: number, ...texts: string[]) => putDigest(clerk.memory as unknown as Db, id, digest(texts.map((text) => ({ size: "M", heightCm: 170, stars, fit: "right" as const, text }))));
  const pants = samples.filter(({ kind, target, soldOut }) => kind === "pants" && target !== "키즈" && !soldOut).map(({ id }) => id);
  const [a, b, c] = pants as [string, string, string];
  const guest = { who: "guest" };

  test("쇼핑몰의 후기가 있으면 옷에 적힌 후기 대신 그것을 보여 준다", async () => {
    await review("slacks", 5, "색이 예뻐요", "저한테는 길어요");
    const events = await clerk.talk("후기에 길다는 말 있어요?", { page: { path: "/products/slacks", productId: "slacks" } });
    expect(events).toContainEqual({ type: "say", text: "후기는 이렇게 적혀 있어요.", basis: { label: "후기", value: "M, 170cm: 저한테는 길어요" } });
  });

  test("비친다는 말을 물으면 안 비친다는 후기보다 먼저 보여 준다", async () => {
    await review("slacks", 5, "전혀 안 비쳐요", "비치지 않아요", "밝은 데서는 비쳐요");
    const events = await clerk.talk("비친다는 후기 있어요?", { page: { path: "/products/slacks", productId: "slacks" } });
    expect(events).toContainEqual(expect.objectContaining({ basis: { label: "후기", value: "M, 170cm: 밝은 데서는 비쳐요 / M, 170cm: 전혀 안 비쳐요" } }));
  });

  test("통틀어 물으면 센 수와 최근 후기 30개까지만 AI에게 준다", async () => {
    await review("slacks", 4, ...Array.from({ length: 70 }, (_, at) => `${at}번째 후기`));
    clerk.state.script = [calling(["read_product", { field: "reviews", about: "후기" }]), saying("대체로 만족하신대요.")];
    await clerk.talk("후기 어때요?", { page: { path: "/products/slacks", productId: "slacks" } });
    const heard = JSON.stringify(clerk.state.heard.at(-1));
    expect(heard).toContain("후기 70개, 별점 평균 4.0점, 사이즈가 맞았다 70명");
    expect(heard).toContain("29번째 후기");
    expect(heard).not.toContain("30번째 후기");
  });

  test("후기 좋은 바지는 AI 없이 별점 순서로 보여 준다. 후기가 다섯 개보다 적은 옷은 빼고, 다른 종류는 섞지 않는다", async () => {
    await review(a, 4, "1", "2", "3", "4", "5");
    await review(b, 5, "1", "2", "3", "4", "5");
    await review(c, 5, "하나뿐");
    await review(samples.find(({ kind }) => kind === "outer")!.id, 5, "1", "2", "3", "4", "5");
    const events = await clerk.talk("후기 좋은 바지 보여줘", guest);
    expect(shownIn(events)).toEqual([b, a]);
    expect(saidIn(events)[0]).toContain("별점이 높은 것부터 보여 드릴게요. 맨 앞의 옷은 후기 5개에 평균 5.0점이에요.");
    expect(clerk.state.heard).toEqual([]);
  });

  test("후기 많은 바지는 후기 수 순서로 보여 준다", async () => {
    await review(a, 5, "1");
    await review(b, 3, "1", "2", "3");
    expect(shownIn(await clerk.talk("후기 많은 바지", guest))).toEqual([b, a]);
  });

  test("안 비친다는 후기가 많은 순서로 보여 준다. 비친다는 말이 더 많은 옷은 뺀다", async () => {
    await review(a, 5, "안 비쳐요", "비치지 않아요");
    await review(b, 5, "안 비쳐요", "비침 없어요", "하나도 안 비쳐요", "살짝 비쳐요", "전혀 안 비쳐요");
    await review(c, 5, "비쳐요", "속이 비쳐요", "많이 비쳐요", "안 비쳐요", "안 비쳐요");
    const events = await clerk.talk("안 비친다는 후기 많은 바지", guest);
    expect(shownIn(events)).toEqual([b, a]);
    expect(saidIn(events)[0]).toContain("안 비친다는 후기가 많은 것부터 보여 드릴게요. 맨 앞의 옷은 후기 5개 가운데 4개가 그렇게 말해요.");
  });

  test("AI가 찾을 때도 손님의 말에서 후기 순서를 읽고, 값 조건을 지킨다", async () => {
    const cheap = samples.filter(({ id, price }) => pants.includes(id) && price <= 50000).map(({ id }) => id);
    for (const [at, id] of pants.entries()) await review(id, 5, ...Array.from({ length: at + 1 }, () => "좋아요"));
    clerk.state.script = [calling(["find_clothes", { kinds: ["pants"], maxPrice: 50000, rest: "후기 많은" }])];
    const events = await clerk.talk("5만원 이하로 후기 많은 바지 있으면 추천 부탁드려요", guest);
    expect(shownIn(events)).toEqual(cheap.toReversed().slice(0, 6));
  });

  test("말한 색의 옷이 없으면 후기가 아니라 색을 뺐다고 말하고, 후기 순서는 지킨다", async () => {
    await review(a, 4, "1", "2", "3", "4", "5");
    await review(b, 5, "1", "2", "3", "4", "5");
    const events = await clerk.talk("후기 좋은 보라색 바지", guest);
    expect(shownIn(events)).toEqual([b, a]);
    expect(saidIn(events)[0]).toMatch(/^보라색 조건에 맞는 옷이 없어서 그 조건은 뺐어요\. .*별점이 높은 것부터/);
  });

  test("싼 것부터 볼 때는 후기를 뺐다고 말한다", async () => {
    await review(a, 5, "1", "2", "3", "4", "5");
    clerk.state.script = [calling(["find_clothes", { kinds: ["pants"], cheapestFirst: true, rest: "" }])];
    const events = await clerk.talk("후기 좋은 바지 싼 순으로 부탁드려요", guest);
    expect(saidIn(events)[0]).toContain("후기는 빼고 싼 것부터 보여 드릴게요.");
  });

  test("그런 후기가 없거나 후기를 받지 못했으면 후기를 빼고 찾았다고 말한다", async () => {
    const none = await clerk.talk("후기 좋은 바지", guest);
    expect(saidIn(none)[0]).toContain("지금은 후기를 불러오지 못해서 후기는 빼고 찾았어요.");
    expect(shownIn(none).length).toBeGreaterThan(0);
    await review(a, 5, "비쳐요");
    expect(saidIn(await clerk.talk("안 비친다는 후기 많은 바지", guest))[0]).toContain("그런 후기가 달린 옷은 없어서 후기는 빼고 찾았어요.");
    await clerk.memory.query("alter table review_digests rename to review_digests_off");
    try {
      expect(shownIn(await clerk.talk("후기 좋은 바지", guest)).length).toBeGreaterThan(0);
    } finally {
      await clerk.memory.query("alter table review_digests_off rename to review_digests");
    }
  });
});
