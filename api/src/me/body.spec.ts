import { afterAll, beforeAll, expect, test } from "vitest";
import { join, startApp, type TestApp } from "../testing.js";

let app: TestApp;
beforeAll(async () => {
  app = await startApp();
});
afterAll(() => app?.close());

const info = { sex: "male", heightCm: 176, weightKg: 70, age: 27 };
const guessed = { heightCm: 176, shoulderCm: 40, chestGirthCm: 93, waistGirthCm: 80, hipGirthCm: 95, inseamCm: 79 };
const input = { info, body: guessed, measuredParts: [] as string[], preference: "snug" };
const save = (cookie: string, body: object) => app.ask("PUT", "/me/body", { cookie, body });
const me = async (cookie: string) => (await app.ask("GET", "/me", { cookie })).body.bodyProfile;

test("체형을 저장하면 짐작한 값이 채워지고, 내 정보와 로그인 답에도 나온다", async () => {
  const email = `${crypto.randomUUID()}@example.com`;
  const { cookie } = await app.ask("POST", "/auth/signup", { body: { email, password: "correct horse", name: "민준" } });
  expect(await me(cookie)).toBeNull();
  // 직접 재지 않은 부위의 숫자는 무엇을 보내도 쓰지 않는다.
  const saved = await save(cookie, { ...input, body: { ...guessed, heightCm: 1, chestGirthCm: 500 } });
  expect(saved).toMatchObject({ status: 200, body: { ...input, photoParts: [], updatedAt: expect.any(String) } });
  expect(await me(cookie)).toEqual(saved.body);
  expect((await app.ask("POST", "/auth/login", { body: { email, password: "correct horse" } })).body.bodyProfile).toEqual(saved.body);
  expect((await app.ask("PATCH", "/me", { cookie, body: { name: "하린" } })).body.bodyProfile).toEqual(saved.body);
});

test("직접 잰 값, 사진으로 잰 값, 짐작한 값 순서로 주고, 사진으로 잰 값은 바꾸지 않는다", async () => {
  const { id: userId, cookie } = await join(app);
  await save(cookie, { ...input, body: { ...guessed, waistGirthCm: 80.5 }, measuredParts: ["waistGirthCm", "waistGirthCm"] });
  // 체형 분석 서버가 잰 값을 넣은 것과 같다.
  await app.db.bodyMeasurement.createMany({ data: [{ userId, part: "waist_girth", source: "photo", cm: 82 }, { userId, part: "hip_girth", source: "photo", cm: 95.3 }] });
  const both = await me(cookie);
  expect(both).toMatchObject({ body: { ...guessed, waistGirthCm: 80.5, hipGirthCm: 95.3 }, measuredParts: ["waistGirthCm"], photoParts: ["hipGirthCm"] });

  // 받은 값을 그대로 보내면 아무것도 바뀌지 않는다.
  const lines = () => app.db.bodyMeasurement.findMany({ where: { userId }, orderBy: [{ part: "asc" }, { source: "asc" }] });
  const before = await lines();
  expect((await save(cookie, both)).body).toEqual({ ...both, updatedAt: expect.any(String) });
  expect(await lines()).toEqual(before);

  // 직접 잰 부위에서 빼면 사진으로 잰 값이 나온다.
  expect((await save(cookie, { ...both, measuredParts: [] })).body).toMatchObject({ body: { waistGirthCm: 82, hipGirthCm: 95.3 }, measuredParts: [], photoParts: ["waistGirthCm", "hipGirthCm"] });
});

test("다시 보내면 새 줄을 만들지 않고 고친다. 동시에 보내도 오류가 없다", async () => {
  const { id: userId, cookie } = await join(app);
  const sent = await Promise.all([1, 2, 3, 4].map((index) => save(cookie, { ...input, body: { ...guessed, inseamCm: 70 + index }, measuredParts: ["inseamCm"] })));
  expect(sent.map(({ status }) => status)).toEqual([200, 200, 200, 200]);
  const taller = await save(cookie, { ...input, info: { ...info, heightCm: 186 }, preference: "relaxed" });
  expect(taller.body).toMatchObject({ info: { heightCm: 186 }, body: { heightCm: 186, inseamCm: 84 }, preference: "relaxed" });
  expect(await app.db.bodyProfile.count({ where: { userId } })).toBe(1);
  expect(await app.db.bodyMeasurement.count({ where: { userId } })).toBe(0);
});

test("DB에 짐작한 값이 있어도 새로 계산한 값을 준다", async () => {
  const { id: userId, cookie } = await join(app);
  await save(cookie, input);
  await app.db.bodyMeasurement.create({ data: { userId, part: "shoulder", source: "estimated", cm: 99 } });
  expect((await me(cookie)).body.shoulderCm).toBe(40);
});

test("로그인하지 않았거나 값이 틀리면 저장하지 않는다", async () => {
  expect(await save("", input)).toMatchObject({ status: 401, body: { code: "UNAUTHENTICATED" } });
  const { cookie } = await join(app);
  const { inseamCm: _, ...missing } = guessed;
  for (const change of [
    { info: { ...info, heightCm: 129 } }, { info: { ...info, weightKg: 181 } }, { info: { ...info, age: 27.5 } }, { info: { ...info, sex: "other" } }, { info: undefined },
    { body: missing }, { body: { ...guessed, inseamCm: null } }, { body: { ...guessed, waistGirthCm: 14.9 }, measuredParts: ["waistGirthCm"] }, { body: { ...guessed, waistGirthCm: 250.1 }, measuredParts: ["waistGirthCm"] },
    { measuredParts: ["heightCm"] }, { measuredParts: ["armLengthCm"] }, { measuredParts: ["thighGirthCm"] }, { measuredParts: undefined }, { preference: "tight" },
  ]) expect(await save(cookie, { ...input, ...change }), JSON.stringify(change)).toMatchObject({ status: 400, body: { code: "BAD_REQUEST" } });
  expect(await me(cookie)).toBeNull();
});

test("저장된 photoOnly의 info가 지금과 다르거나 모양이 틀리면 모두 null로 준다", async () => {
  const { id: userId, cookie } = await join(app);
  await save(cookie, input);
  const outline = { levels: Array.from({ length: 20 }, (_, index) => 0.2 + index * 0.05), frontWidthCm: Array(20).fill(30), sideDepthCm: Array(20).fill(20) };
  await app.db.bodyProfile.update({ where: { userId }, data: { photoOnly: { info: { ...info, heightCm: 180 }, armLengthCm: 57.1, thighGirthCm: 58.2, outline } } });
  expect((await me(cookie)).photoOnly).toEqual({ armLengthCm: null, thighGirthCm: null, outline: null, limbWidths: null });
  await app.db.bodyProfile.update({ where: { userId }, data: { photoOnly: { info, armLengthCm: 57.1, thighGirthCm: 58.2, outline } } });
  expect((await me(cookie)).photoOnly).toEqual({ armLengthCm: 57.1, thighGirthCm: 58.2, outline, limbWidths: null });
  const limbWidths = { upperArmCm: null, forearmCm: 8.9, wristCm: 5.1, thighCm: 16.2, calfCm: 10.8 };
  await app.db.bodyProfile.update({ where: { userId }, data: { photoOnly: { info, armLengthCm: 57.1, thighGirthCm: 58.2, outline, limbWidths } } });
  expect((await me(cookie)).photoOnly.limbWidths).toEqual(limbWidths);
  await app.db.bodyProfile.update({ where: { userId }, data: { photoOnly: { info, armLengthCm: "wrong" } } });
  expect((await me(cookie)).photoOnly).toEqual({ armLengthCm: null, thighGirthCm: null, outline: null, limbWidths: null });
});

test("가장 크거나 작은 손님도 저장된다", async () => {
  const { cookie } = await join(app);
  for (const sex of ["female", "male"]) for (const heightCm of [130, 210]) for (const weightKg of [30, 180]) for (const age of [14, 100]) {
    expect((await save(cookie, { ...input, info: { sex, heightCm, weightKg, age } })).status).toBe(200);
  }
});
