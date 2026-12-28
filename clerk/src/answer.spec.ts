import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { calling, garment, saidIn, saying, shownIn, startClerk, typesOf } from "./app.spec-util.js";
import type { ClerkEvent } from "./contract.js";

/* AI가 부른 도구의 답을 모아 손님에게 말하는 차례 */

let clerk: Awaited<ReturnType<typeof startClerk>>;
beforeAll(async () => { clerk = await startClerk(); }, 30_000);
afterAll(() => clerk.stop());
beforeEach(() => { clerk.state.script = []; clerk.state.heard = []; });

const slacks = { path: "/products/slacks", productId: "slacks" };

test("옷을 못 찾았고 조건이 하나뿐이면 AI가 조건을 바꿔 다시 찾고, 그렇다고 말한다", async () => {
  clerk.state.script = [calling(["find_clothes", { maxPrice: 10 }]), calling(["find_clothes", { kinds: ["pants"] }])];
  const events = await clerk.talk("10원짜리 있을까");
  expect(clerk.state.heard).toHaveLength(2);
  expect(saidIn(events)).toEqual(["말씀하신 조건에 맞는 옷이 없어서 조건을 바꿔 찾았어요. 바지 조건으로 6벌 골라 왔어요. 모두 치수에 맞는 옷이에요."]);
  clerk.state.script = [calling(["find_clothes", { maxPrice: 10 }]), saying("그 값에는 옷이 없어요. 값을 조금 올려 볼까요?")];
  expect(await clerk.talk("10원짜리 있을까")).toEqual([
    { type: "working", text: "옷을 찾아보고 있어요" }, { type: "say", text: "그 값에는 옷이 없어요. 값을 조금 올려 볼까요?" }, { type: "notFound", conditions: ["10원 이하"] }, { type: "done" },
  ]);
});

test("옷을 못 찾았고 조건이 둘 이상이면 AI에게 다시 묻지 않고 단추를 줄 조건을 보낸다", async () => {
  clerk.state.script = [calling(["find_clothes", { kinds: ["pants"], maxPrice: 10 }])];
  expect(await clerk.talk("10원짜리 바지")).toEqual([
    { type: "working", text: "옷을 찾아보고 있어요" }, { type: "say", text: "10원 이하, 바지 조건에 맞는 옷을 못 찾았어요. 조건을 하나만 바꿔 주시겠어요?" }, { type: "notFound", conditions: ["10원 이하", "바지"] }, { type: "done" },
  ]);
  expect(clerk.state.heard).toHaveLength(1);
});

test("못 찾았을 때 보내는 조건은 손님이 말한 것이고, 옷을 찾았으면 보내지 않는다", async () => {
  const notFoundIn = (events: ClerkEvent[]) => events.filter(({ type }) => type === "notFound");
  // AI가 다른 조건으로 다시 찾아도 없으면, AI가 바꾼 조건이 아니라 처음 조건을 보낸다.
  clerk.state.script = [calling(["find_clothes", { maxPrice: 10 }]), calling(["find_clothes", { kinds: ["skirt"], maxPrice: 20 }]), saying("그 값에는 옷이 없어요.")];
  expect(notFoundIn(await clerk.talk("10원짜리 있을까"))).toEqual([{ type: "notFound", conditions: ["10원 이하"] }]);
  // 다시 찾아서 나왔거나, 함께 찾은 것 가운데 하나라도 나왔으면 보내지 않는다.
  clerk.state.script = [calling(["find_clothes", { maxPrice: 10 }]), calling(["find_clothes", { kinds: ["pants"] }])];
  expect(notFoundIn(await clerk.talk("10원짜리 있을까"))).toEqual([]);
  clerk.state.script = [calling(["find_clothes", { kinds: ["top"] }], ["find_clothes", { kinds: ["pants"], maxPrice: 10 }])];
  expect(notFoundIn(await clerk.talk("윗옷이랑 10원짜리 바지"))).toEqual([]);
  // 보던 옷에 어울리는 옷은 조건만 떼어 다시 찾을 수 없다.
  clerk.state.script = [calling(["find_clothes", { goesWith: "slacks", maxPrice: 10 }]), saying("그 값에는 어울리는 옷이 없어요.")];
  expect(notFoundIn(await clerk.talk("이거에 어울리는 10원짜리 옷", { page: slacks }))).toEqual([]);
  // 그 뒤에 AI가 조건을 바꿔 다시 찾아도 없으면, 그 조건도 손님이 말한 것이 아니다.
  clerk.state.script = [calling(["find_clothes", { goesWith: "slacks", maxPrice: 10 }]), calling(["find_clothes", { kinds: ["skirt"], maxPrice: 20 }]), saying("그 값에는 어울리는 옷이 없어요.")];
  expect(notFoundIn(await clerk.talk("이거에 어울리는 10원짜리 옷", { page: slacks }))).toEqual([]);
});

test("한 번에 여러 가지를 부탁하면 모두 답하고, 단추는 하나로 모아 맨 끝에 준다", async () => {
  const conversationId = crypto.randomUUID();
  clerk.state.script = [calling(["find_clothes", { kinds: ["pants"] }])];
  const first = shownIn(await clerk.talk("바지 보여 줘", { conversationId }));

  // 새로 찾은 옷 때문에 "첫 번째 거"가 가리키는 옷을 놓치지 않는다. 사이즈의 단추는 마지막 말에 붙는다.
  clerk.state.script = [calling(["measure_size", { productId: first[0] }], ["find_clothes", { kinds: ["top"] }])];
  const both = await clerk.talk("첫 번째 거 저한테 맞아요? 상의도 보여 줘", { conversationId });
  expect(typesOf(both).filter((type) => type !== "working")).toEqual(["say", "products", "say", "offer", "done"]);
  expect(saidIn(both)).toEqual(["상의 조건으로 6벌 골라 왔어요. 짐작한 치수로 보면 모두 맞는 옷이에요.", expect.stringContaining(`${garment(first[0]!).name} 치수로 재 봤어요.`)]);

  // 옷마다 바로 앞의 말이 짝이고, "그중에"는 둘 다 가리킨다.
  clerk.state.script = [calling(["find_clothes", { types: ["니트"] }], ["find_clothes", { kinds: ["skirt"] }]), calling(["find_clothes", { among: "previous", cheapestFirst: true }])];
  const two = await clerk.talk("니트랑 치마 하나씩 추천해 줘", { conversationId });
  expect(typesOf(two).filter((type) => type !== "working")).toEqual(["say", "products", "say", "products", "offer", "done"]);
  const cheapest = await clerk.talk("그중에 제일 싼 거", { conversationId });
  expect(saidIn(cheapest)).toEqual([expect.stringMatching(/^보여 드린 옷 가운데 .* 싼 것부터 보여 드릴게요\.$/)]);
  expect(shownIn(cheapest).every((id) => shownIn(two).includes(id))).toBe(true);

  // 못 찾은 것과 길게 적힌 것도 말없이 넘기지 않는다.
  clerk.state.script = [calling(["read_product", { field: "washing", about: "세탁" }], ["read_product", { field: "reviews", about: "후기" }], ["find_clothes", { kinds: ["pants"], maxPrice: 10 }], ["read_product", { field: "washing", about: "세탁" }])];
  const mixed = await clerk.talk("세탁법이랑 후기 알려 주고 10원짜리 바지도 찾아 줘", { page: slacks });
  expect(saidIn(mixed)).toEqual(["후기는 이렇게 적혀 있어요.", "10원 이하, 바지 조건에 맞는 옷을 못 찾았어요. 조건을 하나만 바꿔 주시겠어요?", "세탁 방법은 상품 정보에 적혀 있지 않아요. 판매자에게 물어볼까요?"]);
  expect(mixed.filter(({ type }) => type === "offer")).toEqual([{ type: "offer", offers: [expect.objectContaining({ kind: "askSeller", topic: "wash" })] }]);

  // 사이즈를 재면 사이즈표까지 읽어 주지 않는다.
  clerk.state.script = [calling(["read_product", { field: "sizeChart", about: "사이즈" }], ["measure_size", {}])];
  expect(saidIn(await clerk.talk("이거 맞아요?", { page: slacks }))).toEqual([expect.stringContaining("M이 맞아요")]);
});
