import { afterAll, beforeAll, beforeEach, describe, expect, test } from "vitest";
import { calling, garment, saidIn, samples, shownIn, startClerk } from "./app.spec-util.js";
import type { Garment } from "./garment.js";
import { recallIn } from "./recall.js";

const wear = (id: string, kind: Garment["kind"], type: string, price: number): Garment => ({ ...samples[0]!, id, name: id, kind, type, price });
const coats = [wear("coat-1", "outer", "코트", 300_000), wear("coat-2", "outer", "코트", 200_000), wear("coat-3", "outer", "코트", 400_000)];
const shirts = [wear("shirt-1", "top", "셔츠", 50_000), wear("shirt-2", "top", "셔츠", 30_000)];
const pants = [wear("pants-1", "pants", "청바지", 70_000), wear("pants-2", "pants", "청바지", 60_000)];
const lists = [coats, shirts, pants];
const recall = (text: string) => { const found = recallIn(text, lists); return found && (found.item?.id ?? found.list.map(({ id }) => id).join(" ")); };

describe("가리키는 목록과 옷 읽기", () => {
  test.each([
    ["처음에 보여 준 코트 중에 제일 싼 게 얼마예요?", "coat-2"],
    ["아까 코트 중에 젤 비싼 거 얼마였더라", "coat-3"],
    ["첫 번째로 보여 준 셔츠는 얼마였어요?", "shirt-1"],
    ["아까 셔츠 두번째 꺼 브랜드 뭐였음?", "shirt-2"],
    ["처음 목록에서 마지막에 있던 거 가격 다시 알려 줘", "coat-3"],
    ["맨 처음 본 것 중에 세 번째 거 다시 보여 줘", "coat-3"],
    ["두 번째로 보여 준 거 한 번 더 볼 수 있나요", "shirt-1 shirt-2"],
    ["맨 처음 거로 돌아가 줘", "coat-1 coat-2 coat-3"],
    ["아까 청바지 다시 보여 줘", "pants-1 pants-2"],
    ["두 번째에 본 셔츠들 다시 보여 줘", "shirt-1 shirt-2"],
    ["중간에 본 셔츠 중에 2번 상품 한 번 더 보여 주세요", "shirt-2"],
    ["아까 코트 3번 메이커가 뭐였지", "coat-3"],
    ["아까 코트 1번 더 보여 줘", "coat-1 coat-2 coat-3"],
  ])("%s", (text, ids) => expect(recall(text)).toBe(ids));

  // 새로 찾거나, 다른 것을 묻거나, 어느 옷인지 하나로 정해지지 않는 말은 AI가 답한다.
  test.each([
    "처음에 말한 색으로 코트도 볼래요", "아까 코트 말고 다른 거 보여 줘", "처음 거랑 비슷한 걸로 다시 보여 줘", "아까 코트 두 번째 거 소재가 뭐예요?", "아까 셔츠 두 번째 거 사이즈 봐 줘",
    "처음 출근할 때 입을 셔츠 보여 줘", "아까 코트 10만원 이하로 다시 보여 줘", "아까 코트 검은색으로 다시 보여 줘", "처음 보여 준 셔츠 브랜드가 뭐예요?", "아까 원피스 중에 제일 싼 거 얼마예요?",
    "두 번째로 싼 코트 다시 보여 줘", "아까 코트 여섯 번째 거 얼마예요?", "아까 그거 얼마였죠", "셔츠 보여 줘", "제일 싼 코트 얼마예요?", "처음 코트 다시 보여 주고 거기 어울리는 바지도 찾아 줘",
  ])("AI에게 맡김: %s", (text) => expect(recall(text)).toBeNull());
});

describe("답", () => {
  let clerk: Awaited<ReturnType<typeof startClerk>>;
  beforeAll(async () => { clerk = await startClerk(); }, 60_000);
  afterAll(() => clerk.stop());
  beforeEach(() => { clerk.state.script = []; clerk.state.heard = []; });

  test("AI를 부르지 않고 그 옷과 물은 것을 말한다", async () => {
    const conversationId = crypto.randomUUID();
    clerk.state.script = [calling(["find_clothes", { types: ["니트"], rest: "포근한" }])];
    const knits = shownIn(await clerk.talk("포근한 니트 좀", { conversationId }));
    clerk.state.script = [calling(["find_clothes", { kinds: ["pants"], rest: "단정한" }])];
    await clerk.talk("이번에는 단정한 바지 좀", { conversationId });
    const asked = clerk.state.heard.length;

    const events = await clerk.talk("아까 니트 첫 번째 거 가격이랑 브랜드 뭐였죠?", { conversationId });
    const first = garment(knits[0]!);
    expect(shownIn(events)).toEqual([first.id]);
    expect(saidIn(events)).toEqual([`앞에서 보여 드린 옷 가운데 첫 번째 옷은 ${first.name} 제품이에요. 가격은 ${first.price.toLocaleString("en-US")}원이에요. 브랜드는 '${first.brand}'${saidIn(events)[0]!.includes("'라고") ? "라고" : "이라고"} 적혀 있어요.`]);
    expect(shownIn(await clerk.talk("맨 처음 거로 돌아가 줘", { conversationId }))).toEqual(knits);
    expect(clerk.state.heard).toHaveLength(asked);
  });

  test("보여 준 옷이 없으면 AI가 답한다", async () => {
    clerk.state.script = [calling(["find_clothes", { types: ["니트"] }])];
    await clerk.talk("아까 니트 첫 번째 거 얼마였죠?");
    expect(clerk.state.heard).toHaveLength(1);
  });
});
