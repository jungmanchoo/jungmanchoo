import { readFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { Logger } from "@nestjs/common";
import { afterAll, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { join, startApp, type TestApp } from "../testing.js";

const info = { sex: "male", heightCm: 175, weightKg: 68, age: 30 };
const photo = { front: "front-photo", side: "side-photo" };
const tapeWaist = 77.2;
const inputBody = { heightCm: info.heightCm, shoulderCm: 0.1, chestGirthCm: 0.1, waistGirthCm: tapeWaist, hipGirthCm: 0.1, inseamCm: 0.1 };
const values = { shoulderCm: 41.7, chestGirthCm: 102.4, waistGirthCm: 88.6, hipGirthCm: 99.3 };
type MeasureExample = {
  body: { heightCm: number; shoulderCm: number; chestGirthCm: number; waistGirthCm: number; hipGirthCm: number; inseamCm: number; armLengthCm: number; thighGirthCm: number };
  photoParts: string[];
  errorCm: Record<string, number | null>;
  outline: { levels: number[]; frontWidthCm: number[]; sideDepthCm: number[] };
  limbWidths: Record<string, number | null>;
};
const example = JSON.parse(readFileSync(new URL("../../../body-3d/tests/measure-result.json", import.meta.url), "utf8")) as MeasureExample;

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
const exampleReply = (photoParts: string[] = example.photoParts): Reply => ({ status: 200, body: { ...example, photoParts } });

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

test("새 칸이 없는 옛 답을 받으면 photoOnly는 모두 null이다", async () => {
  const { cookie } = await join(app);
  await saveBody(cookie);
  const sent = await postPhotos(cookie);
  expect(sent.status).toBe(200);
  expect(sent.body.photoOnly).toEqual({ armLengthCm: null, thighGirthCm: null, outline: null, limbWidths: null });
});

test("예시 파일을 그대로 받으면 다리 길이와 photoOnly를 저장하고, 내 정보에도 같게 나온다", async () => {
  const { cookie } = await join(app);
  await saveBody(cookie);
  reply = () => exampleReply();
  const sent = await postPhotos(cookie);
  expect(sent.status).toBe(200);
  expect(sent.body.body.inseamCm).toBe(example.body.inseamCm);
  expect(sent.body.photoParts).toEqual(["shoulderCm", "chestGirthCm", "hipGirthCm", "inseamCm"]);
  expect(sent.body.photoOnly).toEqual({ armLengthCm: example.body.armLengthCm, thighGirthCm: example.body.thighGirthCm, outline: example.outline, limbWidths: example.limbWidths });
  expect(await me(cookie)).toEqual(sent.body);
});

test("다리를 줄자로 잰 손님이 사진을 보내면 줄자 값과 measuredParts를 유지한다", async () => {
  const { cookie } = await join(app);
  const tapeInseam = 80.5;
  await app.ask("PUT", "/me/body", { cookie, body: { info, body: { ...inputBody, inseamCm: tapeInseam }, measuredParts: ["waistGirthCm", "inseamCm"], preference: "snug" } });
  reply = () => exampleReply();
  const sent = await postPhotos(cookie);
  expect(sent.status).toBe(200);
  expect(sent.body.body.inseamCm).toBe(tapeInseam);
  expect(sent.body.measuredParts).toEqual(["waistGirthCm", "inseamCm"]);
  expect(sent.body.photoParts).not.toContain("inseamCm");
});

test("팔과 허벅지 숫자가 있지만 photoParts에 없으면 photoOnly에 저장하지 않는다", async () => {
  const { cookie } = await join(app);
  await saveBody(cookie);
  reply = () => exampleReply(["shoulderCm"]);
  const sent = await postPhotos(cookie);
  expect(sent.status).toBe(200);
  expect(sent.body.photoOnly).toEqual({ armLengthCm: null, thighGirthCm: null, outline: example.outline, limbWidths: example.limbWidths });
});

test("다시 잰 답에 팔과 윤곽이 없으면 옛 값을 남기지 않고 null로 바꾼다", async () => {
  const { cookie } = await join(app);
  await saveBody(cookie);
  reply = () => exampleReply();
  expect((await postPhotos(cookie)).status).toBe(200);
  reply = () => ({
    status: 200,
    body: {
      body: { ...example.body, armLengthCm: null, thighGirthCm: null },
      photoParts: ["shoulderCm"],
      errorCm: { shoulderCm: 1.1, chestGirthCm: 2.2, waistGirthCm: 2.6, hipGirthCm: 1.6 },
      outline: null,
    },
  });
  const second = await postPhotos(cookie);
  expect(second.status).toBe(200);
  expect(second.body.photoOnly).toEqual({ armLengthCm: null, thighGirthCm: null, outline: null, limbWidths: null });
});

test("키를 바꾸면 photoOnly를 비우고, 핏 취향만 바꾸면 남긴다", async () => {
  const { cookie } = await join(app);
  const put = (change: object) => app.ask("PUT", "/me/body", { cookie, body: { info, body: inputBody, measuredParts: ["waistGirthCm"], preference: "snug", ...change } });
  await saveBody(cookie);
  reply = () => exampleReply();
  await postPhotos(cookie);
  const kept = await put({ preference: "relaxed" });
  expect(kept.body.photoOnly).toEqual({ armLengthCm: example.body.armLengthCm, thighGirthCm: example.body.thighGirthCm, outline: example.outline, limbWidths: example.limbWidths });
  const cleared = await put({ info: { ...info, heightCm: 176 } });
  expect(cleared.body.photoOnly).toEqual({ armLengthCm: null, thighGirthCm: null, outline: null, limbWidths: null });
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

test("photoParts에 있는 부위의 값이 없거나 null이면 503이다", async () => {
  const { cookie } = await join(app);
  await saveBody(cookie);
  const profileBefore = await me(cookie);
  const cases: Reply[] = [
    { status: 200, body: { body: { ...values, inseamCm: null }, photoParts: ["inseamCm"] } },
    { status: 200, body: { body: { ...values, inseamCm: null, armLengthCm: null }, photoParts: ["armLengthCm"] } },
    { status: 200, body: { body: { ...values, inseamCm: null }, photoParts: ["armLengthCm"] } },
    { status: 200, body: { body: { ...values, inseamCm: null, thighGirthCm: null }, photoParts: ["thighGirthCm"] } },
  ];
  for (const each of cases) {
    reply = () => each;
    expect(await postPhotos(cookie)).toMatchObject({ status: 503, body: { code: "BODY_SERVER_UNAVAILABLE" } });
  }
  expect(await me(cookie)).toEqual(profileBefore);
});

test("재지 못한 팔다리 너비는 null로 저장하고, 칸이 빠지거나 0이면 503이다", async () => {
  const { cookie } = await join(app);
  await saveBody(cookie);
  const limbWidths = { ...example.limbWidths, upperArmCm: null };
  reply = () => ({ status: 200, body: { ...example, limbWidths } });
  expect((await postPhotos(cookie)).body.photoOnly.limbWidths).toEqual(limbWidths);
  const saved = await me(cookie);
  for (const calfCm of [undefined, 0]) {
    reply = () => ({ status: 200, body: { ...example, limbWidths: { ...limbWidths, calfCm } } });
    expect(await postPhotos(cookie)).toMatchObject({ status: 503, body: { code: "BODY_SERVER_UNAVAILABLE" } });
  }
  expect(await me(cookie)).toEqual(saved);
});

test("윤곽의 배열이 20개가 아니면 503이다", async () => {
  const { cookie } = await join(app);
  await saveBody(cookie);
  const profileBefore = await me(cookie);
  for (const key of ["levels", "frontWidthCm", "sideDepthCm"] as const) {
    reply = () => ({ status: 200, body: { ...example, outline: { ...example.outline, [key]: example.outline[key].slice(0, 19) } } });
    expect(await postPhotos(cookie)).toMatchObject({ status: 503, body: { code: "BODY_SERVER_UNAVAILABLE" } });
  }
  expect(await me(cookie)).toEqual(profileBefore);
});

test("503일 때는 까닭만 warn으로 남기고 치수와 사진은 남기지 않는다", async () => {
  const { cookie } = await join(app);
  await saveBody(cookie);
  const warnings = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => {});
  try {
    const cases: [Reply, string][] = [
      [{ status: 500, body: { code: "INTERNAL_SERVER_ERROR", message: "서버에 문제가 생겼어요." } }, "bad_status"],
      [{ status: 200, text: "not json" }, "bad_shape"],
      [{ status: 200, body: { ...example, outline: { ...example.outline, levels: example.outline.levels.slice(0, 19) } } }, "bad_shape"],
      [{ destroy: true }, "unreachable"],
    ];
    for (const [answer, reason] of cases) {
      warnings.mockClear();
      reply = () => answer;
      expect(await postPhotos(cookie)).toMatchObject({ status: 503 });
      expect(warnings.mock.calls).toEqual([[reason]]);
    }
  } finally {
    warnings.mockRestore();
  }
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

const queue = (cookie: string, body: object = photo) => app.ask("POST", "/me/body/photos/queue", { cookie, body });
const look = async (cookie: string) => (await app.ask("GET", "/me/body/photos/queue", { cookie })).body;
type Guest = { id: string; cookie: string };
/** 체형을 저장한 손님 여러 명 */
const guests = async (count: number) => {
  const made: Guest[] = [];
  for (let i = 0; i < count; i++) {
    made.push(await join(app));
    await saveBody(made[i]!.cookie);
  }
  return made;
};
/** 체형 서버가 next를 부를 때마다 한 명씩만 답하게 한다. */
const holdReplies = () => {
  const held: ((answer: Reply) => void)[] = [];
  reply = () => new Promise<Reply>((resolve) => held.push(resolve));
  return async (answer: Reply = measureReply(["shoulderCm"])) => {
    await vi.waitFor(() => expect(held.length).toBeGreaterThan(0));
    held.shift()!(answer);
  };
};

test("줄에 넣으면 바로 202로 답하고, 한 명씩 재며 앞에 있는 사람 수를 알려 준다", async () => {
  const [a, b, c] = (await guests(3)).map(({ cookie }) => cookie) as [string, string, string];
  const next = holdReplies();
  expect(await queue(a)).toMatchObject({ status: 202, body: { status: "measuring", ahead: 0 } });
  expect(await queue(b)).toMatchObject({ status: 202, body: { status: "waiting", ahead: 1 } });
  expect(await queue(c)).toMatchObject({ status: 202, body: { status: "waiting", ahead: 2 } });
  await vi.waitFor(() => expect(received).toHaveLength(1));
  expect((await look(c)).secondsLeft).toBeGreaterThanOrEqual(1);

  await next();
  await vi.waitFor(async () => expect(await look(a)).toEqual({ status: "done" }));
  expect((await me(a)).body.shoulderCm).toBe(values.shoulderCm);
  expect(await look(b)).toMatchObject({ status: "measuring", ahead: 0 });
  expect(await look(c)).toMatchObject({ status: "waiting", ahead: 1 });
  await vi.waitFor(() => expect(received).toHaveLength(2));

  // 잘못 찍은 사람의 오류는 그 사람만 보고, 다음 사람은 그대로 잰다.
  const wrongPose = { code: "WRONG_POSE", message: "앞모습이나 옆모습이 아니에요.", details: { view: "front" } };
  await next({ status: 422, body: wrongPose });
  await vi.waitFor(async () => expect(await look(b)).toEqual({ status: "failed", error: wrongPose }));
  await next();
  await vi.waitFor(async () => expect(await look(c)).toEqual({ status: "done" }));
});

test("기다리는 중에 또 보내면 409이고, 끝난 뒤에는 다시 받는다", async () => {
  const { cookie } = (await guests(1))[0]!;
  const next = holdReplies();
  await queue(cookie);
  expect(await queue(cookie)).toMatchObject({ status: 409, body: { code: "PHOTO_IN_QUEUE" } });
  await next();
  await vi.waitFor(async () => expect(await look(cookie)).toEqual({ status: "done" }));
  expect(await queue(cookie)).toMatchObject({ status: 202, body: { status: "measuring" } });
  await next();
  await vi.waitFor(async () => expect(await look(cookie)).toEqual({ status: "done" }));
});

test("2분 동안 상태를 묻지 않으면 줄에서 빠지고, 계속 물은 사람은 잰다", async () => {
  const [a, left, stays] = (await guests(3)).map(({ cookie }) => cookie) as [string, string, string];
  const next = holdReplies();
  for (const cookie of [a, left, stays]) await queue(cookie);
  const start = Date.now();
  const clock = vi.spyOn(Date, "now");
  try {
    clock.mockReturnValue(start + 90_000);
    expect(await look(stays)).toMatchObject({ status: "waiting", ahead: 2 });
    clock.mockReturnValue(start + 150_000);
    expect(await look(stays)).toMatchObject({ status: "waiting", ahead: 1, secondsLeft: 1 });
    expect(await look(left)).toEqual({ status: "none" });
  } finally {
    clock.mockRestore();
  }
  await next();
  await next();
  await vi.waitFor(async () => expect(await look(stays)).toEqual({ status: "done" }));
  expect(received).toHaveLength(2);
});

test("줄이 20명이면 다음 사람은 429이고, 줄이 비면 다시 받는다", async () => {
  const everyone = (await guests(21)).map(({ cookie }) => cookie);
  const last = everyone.pop()!;
  const next = holdReplies();
  for (const cookie of everyone) expect((await queue(cookie)).status).toBe(202);
  expect(await look(everyone[19]!)).toMatchObject({ status: "waiting", ahead: 19 });
  expect(await queue(last)).toMatchObject({ status: 429, body: { code: "TOO_MANY_REQUESTS" } });
  expect(await look(last)).toEqual({ status: "none" });
  for (const _ of everyone) await next();
  await vi.waitFor(async () => expect(await look(everyone[19]!)).toEqual({ status: "done" }));
  reply = () => measureReply(["shoulderCm"]);
  expect((await queue(last)).status).toBe(202);
  await vi.waitFor(async () => expect(await look(last)).toEqual({ status: "done" }));
});

test("줄에 둔 사진이 너무 크면 자리가 남아도 429다", async () => {
  const everyone = (await guests(9)).map(({ cookie }) => cookie);
  const big = { front: "a".repeat(5_000_000), side: "b" };
  const next = holdReplies();
  const answers = [];
  for (const cookie of everyone) answers.push((await queue(cookie, big)).status);
  expect(answers).toEqual([202, 202, 202, 202, 202, 202, 202, 429, 429]);
  for (let i = 0; i < 7; i++) await next();
  await vi.waitFor(async () => expect(await look(everyone[6]!)).toEqual({ status: "done" }));
});

test("줄을 보거나 서려면 로그인하고 체형을 저장해야 한다", async () => {
  expect(await queue("")).toMatchObject({ status: 401 });
  expect(await app.ask("GET", "/me/body/photos/queue")).toMatchObject({ status: 401 });
  const { cookie } = await join(app);
  expect(await look(cookie)).toEqual({ status: "none" });
  expect(await queue(cookie)).toMatchObject({ status: 409, body: { code: "BODY_REQUIRED" } });
  expect(received).toEqual([]);
});

// 다 잴 때까지 답하지 않는 주소는 CloudFront가 90초에 끊으므로 세 번째까지만 받는다.
test("답을 기다리는 요청은 한 번에 하나씩 재고, 네 번째는 바로 429이며, 끝나면 다시 받는다", async () => {
  const everyone = (await guests(4)).map(({ cookie }) => cookie);
  const next = holdReplies();
  const pending = everyone.map((cookie) => postPhotos(cookie));
  const refused = await Promise.race(pending);
  expect(refused).toMatchObject({
    status: 429,
    body: { code: "TOO_MANY_REQUESTS", message: "지금 사진을 재는 분이 많아요. 잠시 뒤에 다시 해 주세요." },
  });
  await vi.waitFor(() => expect(received).toHaveLength(1));
  for (let i = 0; i < 3; i++) await next();
  const answers = await Promise.all(pending);
  expect(answers.map((answer) => answer.status).sort()).toEqual([200, 200, 200, 429]);
  reply = () => measureReply(["shoulderCm"]);
  expect(await postPhotos(everyone[0]!)).toMatchObject({ status: 200 });
});

test("재는 중에 끊고 또 보내면 어느 주소든 409라서, 다른 두 명의 자리가 남는다", async () => {
  const [a, b, c] = (await guests(3)) as [Guest, Guest, Guest];
  const next = holdReplies();
  const reload = new AbortController();
  const first = app.ask("POST", "/me/body/photos", { cookie: a.cookie, body: photo, signal: reload.signal }).catch(() => "끊음");
  await vi.waitFor(() => expect(received).toHaveLength(1));
  reload.abort();
  expect(await first).toBe("끊음");
  // 막지 않으면 답이 오지 않으므로 기다리지 않고 견준다.
  const again = await Promise.race([postPhotos(a.cookie), new Promise((resolve) => setTimeout(() => resolve("줄에 섬"), 1000))]);
  expect(again).toMatchObject({ status: 409, body: { code: "PHOTO_IN_QUEUE" } });
  expect(await queue(a.cookie)).toMatchObject({ status: 409, body: { code: "PHOTO_IN_QUEUE" } });

  const others = [postPhotos(b.cookie), postPhotos(c.cookie)];
  for (let i = 0; i < 3; i++) await next();
  expect((await Promise.all(others)).map(({ status }) => status)).toEqual([200, 200]);
  reply = () => measureReply(["shoulderCm"]);
  expect((await postPhotos(a.cookie)).status).toBe(200);
});

test("답을 기다리다 끊으면 바로 줄에서 빠지고, 재는 중에 끊으면 끝까지 재고 저장한다", async () => {
  const [a, left, stays, late] = (await guests(4)) as [Guest, Guest, Guest, Guest];
  const lines = vi.spyOn(Logger.prototype, "log").mockImplementation(() => {});
  try {
    const next = holdReplies();
    const post = ({ cookie }: Guest, signal: AbortSignal) => app.ask("POST", "/me/body/photos", { cookie, body: photo, signal }).catch(() => "끊음");
    const reloadA = new AbortController();
    const reloadLeft = new AbortController();
    const first = post(a, reloadA.signal);
    await vi.waitFor(() => expect(received).toHaveLength(1));
    const second = post(left, reloadLeft.signal);
    // 답하지 않는 요청이라 줄에 섰는지 물을 수 없어 잠깐 기다린다.
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect((await queue(stays.cookie)).body).toMatchObject({ ahead: 2 });
    expect((await postPhotos(late.cookie)).status).toBe(429);

    reloadA.abort();
    reloadLeft.abort();
    expect(await Promise.all([first, second])).toEqual(["끊음", "끊음"]);
    await vi.waitFor(async () => expect(await look(stays.cookie)).toMatchObject({ status: "waiting", ahead: 1 }));
    expect(lines.mock.calls.map(([text]) => String(text)).filter((text) => text.includes('"LEFT"'))).toEqual([expect.stringContaining(left.id)]);

    const waiting = postPhotos(late.cookie);
    for (let i = 0; i < 3; i++) await next();
    expect((await waiting).status).toBe(200);
    expect(received).toHaveLength(3);
    expect((await me(a.cookie)).photoParts).toEqual(["shoulderCm"]);
    expect((await me(left.cookie)).photoParts).toEqual([]);
  } finally {
    lines.mockRestore();
  }
});

test("사진 한 번마다 누가, 결과, 기다린 시간을 한 줄로 남기고, 사진과 치수는 남기지 않는다", async () => {
  const [a, wrong, left, held, refused] = (await guests(5)) as [Guest, Guest, Guest, Guest, Guest];
  const lines = vi.spyOn(Logger.prototype, "log").mockImplementation(() => {});
  const clock = vi.spyOn(Date, "now");
  try {
    const next = holdReplies();
    const start = Date.now();
    clock.mockReturnValue(start);
    for (const { cookie } of [a, wrong, left]) await queue(cookie);
    expect((await postPhotos(refused.cookie)).status).toBe(429);
    clock.mockReturnValue(start + 90_000);
    await look(wrong.cookie);
    clock.mockReturnValue(start + 150_000);
    await look(wrong.cookie);
    const waiting = postPhotos(held.cookie);
    // 줄에 선 뒤에 앞사람을 끝내야 앞에 두 명이 있다. 답하지 않는 요청이라 물을 수 없어 잠깐 기다린다.
    await new Promise((resolve) => setTimeout(resolve, 300));
    await next();
    await next({ status: 422, body: { code: "WRONG_POSE", message: "비밀 문구", details: { view: "front" } } });
    await next();
    expect((await waiting).status).toBe(200);
    await vi.waitFor(() => expect(lines).toHaveBeenCalledTimes(5));
    const texts = lines.mock.calls.map(([text]) => String(text));
    expect(texts.every((text) => text.startsWith("photo {"))).toBe(true);
    const records = texts.map((text) => JSON.parse(text.slice("photo ".length)) as Record<string, unknown>);
    expect(records).toEqual([
      { userId: refused.id, result: "TOO_MANY_REQUESTS", ahead: 3, waitMs: 0, measureMs: null },
      { userId: left.id, result: "LEFT", ahead: 2, waitMs: 150_000, measureMs: null },
      { userId: a.id, result: "DONE", ahead: 0, waitMs: 0, measureMs: 150_000 },
      { userId: wrong.id, result: "WRONG_POSE", ahead: 1, waitMs: 150_000, measureMs: 0 },
      { userId: held.id, result: "DONE", ahead: 2, waitMs: 0, measureMs: 0 },
    ]);
  } finally {
    clock.mockRestore();
    lines.mockRestore();
  }
});
