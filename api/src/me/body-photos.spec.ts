import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { join, startApp, type TestApp } from "../testing.js";

const info = { sex: "male", heightCm: 175, weightKg: 68, age: 30 };
const photo = { front: "front-photo", side: "side-photo" };
const tapeWaist = 77.2;
const inputBody = { heightCm: info.heightCm, shoulderCm: 0.1, chestGirthCm: 0.1, waistGirthCm: tapeWaist, hipGirthCm: 0.1, inseamCm: 0.1 };
const values = { shoulderCm: 41.7, chestGirthCm: 102.4, waistGirthCm: 88.6, hipGirthCm: 99.3 };

type MeasureRequest = { info: typeof info; front: string; side: string };
type Reply = { status?: number; body?: unknown; text?: string; destroy?: boolean; hold?: Promise<void> };

const measureReply = (photoParts: string[], body = values): Reply => ({
  status: 200,
  body: {
    body: {
      heightCm: info.heightCm,
      shoulderCm: body.shoulderCm,
      chestGirthCm: body.chestGirthCm,
      waistGirthCm: body.waistGirthCm,
      hipGirthCm: body.hipGirthCm,
      inseamCm: null,
    },
    photoParts,
    errorCm: { shoulderCm: photoParts.includes("shoulderCm") ? 1.1 : null, chestGirthCm: 2.2, waistGirthCm: 2.6, hipGirthCm: 1.6 },
  },
});

let reply: (request: MeasureRequest) => Reply | Promise<Reply>;
const received: MeasureRequest[] = [];
let server: Server;
let app: TestApp;
const originalBodyServerUrl = process.env.BODY_SERVER_URL;

beforeAll(async () => {
  server = createServer((request, response) => {
    let raw = "";
    request.setEncoding("utf8");
    request.on("data", (chunk) => {
      raw += chunk;
    });
    request.on("end", async () => {
      const parsed = JSON.parse(raw) as MeasureRequest;
      received.push(parsed);
      const answer = await reply(parsed);
      if (answer.destroy) {
        response.destroy();
        return;
      }
      response.writeHead(answer.status ?? 200, { "Content-Type": "application/json" });
      response.end(answer.text ?? JSON.stringify(answer.body));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  process.env.BODY_SERVER_URL = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  app = await startApp();
});

afterAll(async () => {
  await app?.close();
  server?.closeAllConnections();
  await new Promise<void>((resolve) => server?.close(() => resolve()));
  if (originalBodyServerUrl === undefined) delete process.env.BODY_SERVER_URL;
  else process.env.BODY_SERVER_URL = originalBodyServerUrl;
});

beforeEach(() => {
  received.length = 0;
  reply = () => measureReply(["shoulderCm", "hipGirthCm"]);
});

const saveBody = (cookie: string) =>
  app.ask("PUT", "/me/body", { cookie, body: { info, body: inputBody, measuredParts: ["waistGirthCm"], preference: "snug" } });
const postPhotos = (cookie: string, body: object = photo) => app.ask("POST", "/me/body/photos", { cookie, body });
const me = async (cookie: string) => (await app.ask("GET", "/me", { cookie })).body.bodyProfile;
const linesOf = (userId: string) => app.db.bodyMeasurement.findMany({ where: { userId }, orderBy: [{ part: "asc" }, { source: "asc" }] });

test("사진으로 잰 부위만 photo로 저장하고, 직접 잰 값과 짐작한 값은 그대로 둔다", async () => {
  const { id: userId, cookie } = await join(app);
  const saved = await saveBody(cookie);
  const baseline = saved.body;
  const linesBefore = await linesOf(userId);
  await new Promise((resolve) => setTimeout(resolve, 10));
  const sent = await postPhotos(cookie);
  expect(sent.status).toBe(200);
  expect(received).toEqual([{ info, ...photo }]);
  expect(sent.body).toMatchObject({
    info,
    body: { ...baseline.body, shoulderCm: values.shoulderCm, hipGirthCm: values.hipGirthCm },
    measuredParts: ["waistGirthCm"],
    photoParts: ["shoulderCm", "hipGirthCm"],
  });
  expect(sent.body.updatedAt).not.toBe(baseline.updatedAt);
  expect(await me(cookie)).toEqual(sent.body);
  const linesAfter = await linesOf(userId);
  expect(linesAfter.length).toBe(linesBefore.length + 2);
  for (const old of linesBefore) expect(linesAfter.find((line) => line.part === old.part && line.source === old.source)).toEqual(old);
  const photoLines = linesAfter.filter((line) => line.source === "photo");
  expect(photoLines).toHaveLength(2);
  expect(photoLines).toEqual(expect.arrayContaining([
    expect.objectContaining({ part: "hip_girth", cm: values.hipGirthCm }),
    expect.objectContaining({ part: "shoulder", cm: values.shoulderCm }),
  ]));
});

test("다시 보내면 줄을 늘리지 않고 photoParts에 있는 값만 고친다", async () => {
  const { id: userId, cookie } = await join(app);
  await saveBody(cookie);
  reply = () => measureReply(["chestGirthCm", "shoulderCm"], { ...values, chestGirthCm: 101.1 });
  expect((await postPhotos(cookie)).status).toBe(200);
  const count = (await linesOf(userId)).length;
  reply = () => measureReply(["chestGirthCm"], { ...values, chestGirthCm: 104.8 });
  const second = await postPhotos(cookie);
  expect(second.status).toBe(200);
  expect(second.body.body).toMatchObject({ shoulderCm: values.shoulderCm, chestGirthCm: 104.8 });
  expect(second.body.photoParts).toEqual(["shoulderCm", "chestGirthCm"]);
  const lines = await linesOf(userId);
  expect(lines.length).toBe(count);
  const photoLines = lines.filter((line) => line.source === "photo");
  expect(photoLines).toHaveLength(2);
  expect(photoLines).toEqual(expect.arrayContaining([
    expect.objectContaining({ part: "chest_girth", cm: 104.8 }),
    expect.objectContaining({ part: "shoulder", cm: values.shoulderCm }),
  ]));
});

test("키, 몸무게, 나이, 성별이 바뀌면 사진으로 잰 값을 지우고, 핏 취향이나 직접 잰 값만 바뀌면 남긴다", async () => {
  const put = (cookie: string, change: object) => app.ask("PUT", "/me/body", { cookie, body: { info, body: inputBody, measuredParts: ["waistGirthCm"], preference: "snug", ...change } });
  for (const change of [{ heightCm: 176 }, { weightKg: 73 }, { age: 31 }, { sex: "female" }]) {
    const { id: userId, cookie } = await join(app);
    await saveBody(cookie);
    await postPhotos(cookie);
    const kept = await put(cookie, { preference: "relaxed", measuredParts: [] });
    expect(kept.body).toMatchObject({ photoParts: ["shoulderCm", "hipGirthCm"], body: { shoulderCm: values.shoulderCm } });

    const cleared = await put(cookie, { info: { ...info, ...change } });
    expect(cleared.body, JSON.stringify(change)).toMatchObject({ photoParts: [], measuredParts: ["waistGirthCm"], body: { waistGirthCm: tapeWaist } });
    expect(cleared.body.body.shoulderCm).not.toBe(values.shoulderCm);
    expect((await linesOf(userId)).map(({ source }) => source)).toEqual(["tape"]);
  }
});

test("photoParts가 비면 422이고 아무것도 저장하지 않는다", async () => {
  const { id: userId, cookie } = await join(app);
  await saveBody(cookie);
  const linesBefore = await linesOf(userId);
  const profileBefore = await me(cookie);
  reply = () => measureReply([]);
  expect(await postPhotos(cookie)).toMatchObject({
    status: 422,
    body: { code: "PHOTO_NOT_RELIABLE", message: "사진으로 치수를 재기 어려워요. 자세를 확인하고 다시 찍어 주세요.", details: { view: null } },
  });
  expect(await linesOf(userId)).toEqual(linesBefore);
  expect(await me(cookie)).toEqual(profileBefore);
});

test("체형 서버의 400과 422는 그대로 답한다", async () => {
  const { cookie } = await join(app);
  await saveBody(cookie);
  const cases = [
    { status: 400, body: { code: "BAD_REQUEST", message: "키는 140~200cm 사이로 입력해 주세요.", details: ["info.heightCm"] } },
    { status: 422, body: { code: "WRONG_POSE", message: "앞모습이나 옆모습이 아니에요.", details: { view: "front" } } },
  ];
  for (const each of cases) {
    reply = () => ({ status: each.status, body: each.body });
    const answer = await postPhotos(cookie);
    expect(answer.status).toBe(each.status);
    expect(answer.body).toEqual(each.body);
  }
});

test("재는 동안 키를 고치면 409이고 저장하지 않는다", async () => {
  const { id: userId, cookie } = await join(app);
  await saveBody(cookie);
  reply = async () => {
    await app.ask("PUT", "/me/body", { cookie, body: { info: { ...info, heightCm: 180 }, body: inputBody, measuredParts: [], preference: "snug" } });
    return measureReply(["shoulderCm"]);
  };
  expect(await postPhotos(cookie)).toMatchObject({ status: 409, body: { code: "BODY_PROFILE_CHANGED" } });
  expect((await linesOf(userId)).filter((line) => line.source === "photo")).toEqual([]);
});

test("저장된 체형이 없으면 409이고 체형 서버를 부르지 않는다", async () => {
  const { cookie } = await join(app);
  expect(await postPhotos(cookie)).toMatchObject({
    status: 409,
    body: { code: "BODY_REQUIRED", message: "키와 몸무게를 먼저 저장해 주세요." },
  });
  expect(received).toEqual([]);
});

test("사진이 비었거나 빠지면 400이고 체형 서버를 부르지 않는다", async () => {
  const { cookie } = await join(app);
  await saveBody(cookie);
  for (const body of [{ front: "", side: "side" }, { front: "front", side: "" }, { front: "front" }, { side: "side" }]) {
    expect(await postPhotos(cookie, body)).toMatchObject({ status: 400, body: { code: "BAD_REQUEST" } });
  }
  expect(received).toEqual([]);
});

test("체형 서버가 500을 주거나, 답의 모양이 틀리거나, 연결이 끊기면 503이고 내 정보는 그대로다", async () => {
  const { cookie } = await join(app);
  await saveBody(cookie);
  const profileBefore = await me(cookie);
  const failures: (() => Reply)[] = [
    () => ({ status: 500, body: { code: "INTERNAL_SERVER_ERROR", message: "서버에 문제가 생겼어요." } }),
    () => ({ status: 200, text: "not json" }),
    () => ({ status: 200, body: { body: { ...values, inseamCm: 80 }, photoParts: ["shoulderCm"] } }),
    () => ({ status: 200, body: { body: { ...values, inseamCm: null }, photoParts: ["inseamCm"] } }),
    () => measureReply(["shoulderCm"], { ...values, shoulderCm: 300 }),
    () => ({ destroy: true }),
  ];
  for (const failure of failures) {
    reply = failure;
    expect(await postPhotos(cookie)).toMatchObject({
      status: 503,
      body: { code: "BODY_SERVER_UNAVAILABLE", message: "지금은 사진을 잴 수 없어요." },
    });
    expect((await app.ask("GET", "/me", { cookie })).status).toBe(200);
  }
  expect(await me(cookie)).toEqual(profileBefore);
});

test("로그인하지 않으면 401", async () => {
  expect(await postPhotos("")).toMatchObject({ status: 401, body: { code: "UNAUTHENTICATED" } });
  expect(received).toEqual([]);
});

test("사진 주소만 5MB까지 받고, 다른 주소는 100kb로 막는다", async () => {
  const { cookie } = await join(app);
  await saveBody(cookie);
  const big = await postPhotos(cookie, { front: "a".repeat(4 * 1024 * 1024), side: "b" });
  expect(big.status).toBe(200);
  const tooBig = await postPhotos(cookie, { front: "a".repeat(5 * 1024 * 1024 + 1000), side: "b" });
  expect(tooBig).toMatchObject({ status: 413, body: { code: "PAYLOAD_TOO_LARGE", message: "보낸 내용이 너무 커요." } });
  const putTooBig = await app.ask("PUT", "/me/body", {
    cookie,
    body: { info, body: inputBody, measuredParts: ["waistGirthCm"], preference: "snug", note: "x".repeat(200_000) },
  });
  expect(putTooBig).toMatchObject({ status: 413, body: { code: "PAYLOAD_TOO_LARGE", message: "보낸 내용이 너무 커요." } });
});

test("동시에 기다리는 요청이 5개를 넘으면 429이고, 끝나면 다시 받는다", async () => {
  const { cookie } = await join(app);
  await saveBody(cookie);
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  let arrived = 0;
  let allArrived!: () => void;
  const fiveArrived = new Promise<void>((resolve) => {
    allArrived = resolve;
  });
  reply = async () => {
    arrived++;
    if (arrived === 5) allArrived();
    await gate;
    return measureReply(["shoulderCm"]);
  };
  const pending = Array.from({ length: 5 }, () => postPhotos(cookie));
  await fiveArrived;
  expect(await postPhotos(cookie)).toMatchObject({
    status: 429,
    body: { code: "TOO_MANY_REQUESTS", message: "지금 사진을 재는 분이 많아요. 잠시 뒤에 다시 해 주세요." },
  });
  release();
  const answers = await Promise.all(pending);
  expect(answers.map((answer) => answer.status)).toEqual([200, 200, 200, 200, 200]);
  expect(await postPhotos(cookie)).toMatchObject({ status: 200 });
});
