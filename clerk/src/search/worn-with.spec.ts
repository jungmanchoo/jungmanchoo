import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { calling, garment, saidIn, shownIn, startClerk } from "../app.spec-util.js";
import type { Kind } from "../garment.js";
import { isWornWith, kindsForPlace } from "./worn-with.js";

let clerk: Awaited<ReturnType<typeof startClerk>>;
beforeAll(async () => { clerk = await startClerk(); }, 60_000);
afterAll(() => clerk.stop());
beforeEach(() => { clerk.state.script = []; clerk.state.heard = []; });
const page = { path: "/products/slacks", productId: "slacks" };

test.each<[string, Kind]>([
  ["이 슬랙스에 맞춰 입을 윗옷 좀", "pants"], ["안에 받쳐 입을 거 추천해 주세요", "outer"], ["이거에 신경 쓴 느낌 나는 자켓", "pants"], ["밑에는 뭐 입어요?", "top"],
  ["이 치마에 걸칠 거", "skirt"], ["어울리는 셔츠 보여 줘", "pants"],
])("보고 있는 옷과 함께 입을 옷을 찾는 말이다: %s", (text, base) => expect(isWornWith(text, base)).toBe(true));

test.each<[string, Kind]>([
  ["셔츠 보여 줘", "pants"], ["결혼식에 어울리는 셔츠", "pants"], ["저한테 어울리는 셔츠 추천해 주세요", "pants"], ["이 날씨에 입을 코트", "pants"], ["5만원 아래로 셔츠 보여 줘", "pants"],
  ["이거랑 비슷한 느낌의 셔츠", "pants"], ["이거 말고 코트 보여 줘", "pants"], ["셔츠 안에 입을 반팔티", "pants"], ["여기에 있는 셔츠 보여 줘", "pants"], ["안에 기모 있는 코트", "pants"], ["출근할 때 걸칠 자켓", "pants"],
])("보고 있는 옷과 상관없이 찾는 말이다: %s", (text, base) => expect(isWornWith(text, base)).toBe(false));

test("손님이 말한 자리에 입을 종류만 남긴다", () => {
  const forTop: Kind[] = ["pants", "skirt", "outer"];
  expect(kindsForPlace("밑에 뭐 입지", forTop)).toEqual(["pants", "skirt"]);
  expect(kindsForPlace("위에 뭐 입지", forTop)).toEqual(["outer"]);
  expect(kindsForPlace("안에 뭐 입지", ["top", "pants", "skirt", "dress"])).toEqual(["top"]);
  expect(kindsForPlace("뭐랑 입지", forTop)).toEqual(forTop);
  expect(kindsForPlace("5만원 아래로 어울리는 거", forTop)).toEqual(forTop);
});

test("AI가 보고 있는 옷의 번호를 빠뜨려도 그 옷에 어울리게 찾는다", async () => {
  clerk.state.script = [calling(["find_clothes", { kinds: ["top"], rest: "단정한" }])];
  const events = await clerk.talk("이 바지에 받쳐 입을 단정한 상의 골라 줘", { page });
  expect(saidIn(events)[0]).toContain(`${garment("slacks").name}에 어울리는 옷으로`);
});

test("보고 있는 옷과 상관없는 검색은 AI가 번호를 비우면 그대로 둔다", async () => {
  clerk.state.script = [calling(["find_clothes", { kinds: ["top"], rest: "면접" }])];
  const events = await clerk.talk("면접에 입을 상의 골라 줘", { page });
  expect(saidIn(events).join()).not.toContain("에 어울리는");
});

test("AI가 종류를 비우면 손님이 말한 자리의 옷만 보여 준다", async () => {
  clerk.state.script = [calling(["find_clothes", { goesWith: "slacks" }])];
  const events = await clerk.talk("이 바지 위에 걸칠 거 골라 줘", { page });
  expect(shownIn(events).length).toBeGreaterThan(0);
  expect(new Set(shownIn(events).map((id) => garment(id).kind))).toEqual(new Set(["outer"]));
});
