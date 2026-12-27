import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join as path } from "node:path";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";
import { join, startApp, type TestApp } from "../testing.js";

const folder = mkdtempSync(path(tmpdir(), "models-"));
const file = path(folder, "models.json");
const write = (list: unknown) => writeFileSync(file, JSON.stringify(list));

let app: TestApp;
let productId: string;
beforeAll(async () => {
  process.env.MODELS_FILE = file;
  app = await startApp();
  const [jeans] = await app.shop("3D가게", [{ kind: "pants" }]);
  productId = jeans.id;
});
afterAll(async () => {
  await app?.close();
  rmSync(folder, { recursive: true });
});

const body = { heightCm: 175, shoulderCm: 45, chestGirthCm: 96, waistGirthCm: 80, hipGirthCm: 95, inseamCm: 79 };
const slim = { id: "m-slim", sex: "male", forHeightCm: [170, 180], body };
const big = { id: "m-big", sex: "male", forHeightCm: [170, 180], body: { ...body, chestGirthCm: 112, waistGirthCm: 100, hipGirthCm: 108 } };
const fileOf = (presetId: string, more = {}) => ({ productId, size: "M", colorName: "블루", presetId, bodyUrl: null, garmentUrl: `/photos/3d/${presetId}.glb`, ...more });
beforeEach(() => write({ presets: [slim, big], models: [fileOf("m-slim"), fileOf("m-big")] }));

/** 가슴, 허리, 엉덩이를 직접 잰 손님 */
async function shopper(info: { sex?: string; heightCm?: number } = {}, measured = body) {
  const { cookie } = await join(app);
  const saved = await app.ask("PUT", "/me/body", { cookie, body: { info: { sex: "male", heightCm: 176, weightKg: 70, age: 27, ...info }, body: measured, measuredParts: ["chestGirthCm", "waistGirthCm", "hipGirthCm"], preference: "snug" } });
  expect(saved.status).toBe(200);
  return cookie;
}
const model = (cookie: string, { id = productId, size = "M", colorName = "블루" } = {}) => app.ask("GET", `/products/${id}/model?${new URLSearchParams({ size, colorName })}`, { cookie });
const bodyModel = (cookie: string) => app.ask("GET", "/me/body/model", { cookie });
const missing = { status: 404, body: { code: "MODEL_NOT_FOUND" } };
const bodyPresets = [
  { ...slim, bodyUrl: "/photos/3d/slim-body.glb" },
  { ...big, bodyUrl: "/photos/3d/big-body.glb" },
];

test("비슷한 체형에 입힌 파일의 주소와 그 체형의 치수를 준다", async () => {
  const { status, body: answer } = await model(await shopper());
  expect({ status, answer }).toEqual({ status: 200, answer: { status: "ready", reason: null, presetId: "m-slim", presetBody: body, files: { bodyUrl: null, garmentUrl: "/photos/3d/m-slim.glb", pressureUrl: null } } });
});

test("치수가 더 가까운 체형을 고르고, 그 체형의 파일이 없으면 다른 체형의 것을 주지 않는다", async () => {
  const cookie = await shopper({}, big.body);
  expect((await model(cookie)).body.presetId).toBe("m-big");
  write({ presets: [slim, big], models: [fileOf("m-slim")] });
  expect(await model(cookie)).toMatchObject(missing);
});

test("성별이 다르거나 키가 범위 밖이면 없다고 답하고, 범위의 끝은 포함한다", async () => {
  expect(await model(await shopper({ sex: "female" }))).toMatchObject(missing);
  expect(await model(await shopper({ heightCm: 169.9 }))).toMatchObject(missing);
  expect(await model(await shopper({ heightCm: 180 }))).toMatchObject({ status: 200 });
});

test("몸과 옷이 따로면 몸 파일의 주소도 준다", async () => {
  write({ presets: [slim], models: [fileOf("m-slim", { bodyUrl: "/photos/3d/body.glb" })] });
  expect((await model(await shopper())).body.files.bodyUrl).toBe("/photos/3d/body.glb");
});

test("목록에 없는 사이즈와 색은 MODEL_NOT_FOUND, 없는 상품은 PRODUCT_NOT_FOUND다", async () => {
  const cookie = await shopper();
  expect(await model(cookie, { size: "L" })).toMatchObject(missing);
  expect(await model(cookie, { colorName: "블랙" })).toMatchObject(missing);
  expect(await model(cookie, { id: "00000000-0000-7000-8000-00000000ffff" })).toMatchObject({ status: 404, body: { code: "PRODUCT_NOT_FOUND" } });
});

test("로그인하지 않으면 401, 체형이 없으면 409, 사이즈를 빼면 400이다", async () => {
  expect(await model("")).toMatchObject({ status: 401 });
  const { cookie } = await join(app);
  expect(await model(cookie)).toMatchObject({ status: 409, body: { code: "BODY_REQUIRED" } });
  expect(await app.ask("GET", `/products/${productId}/model`, { cookie })).toMatchObject({ status: 400 });
});

test("목록을 잘못 적으면 500이고, 상품 상세는 그대로 나온다", async () => {
  const cookie = await shopper();
  for (const list of [
    { presets: [slim], models: [fileOf("m-slim", { garmentUrl: undefined })] },
    { presets: [slim], models: [fileOf("m-slmi")] },
    { presets: [{ ...slim, forHeightCm: [180, 170] }], models: [fileOf("m-slim")] },
  ]) {
    write(list);
    expect(await model(cookie)).toMatchObject({ status: 500 });
  }
  expect(await app.ask("GET", `/products/${productId}`)).toMatchObject({ status: 200 });
});

test("비슷한 체형의 몸 파일 주소와 그 체형의 치수를 준다", async () => {
  write({ presets: bodyPresets, models: [fileOf("m-slim"), fileOf("m-big")] });
  const { status, body: answer } = await bodyModel(await shopper());
  expect({ status, answer }).toEqual({ status: 200, answer: { presetId: "m-slim", presetBody: body, bodyUrl: "/photos/3d/slim-body.glb" } });
  expect((await bodyModel(await shopper({}, big.body))).body).toEqual({ presetId: "m-big", presetBody: big.body, bodyUrl: "/photos/3d/big-body.glb" });
});

test("상품 3D와 체형 리포트의 3D는 같은 체형을 고른다", async () => {
  write({ presets: bodyPresets, models: [fileOf("m-slim"), fileOf("m-big")] });
  const cookie = await shopper({}, big.body);
  const [productAnswer, bodyAnswer] = await Promise.all([model(cookie), bodyModel(cookie)]);
  expect(bodyAnswer.body.presetId).toBe(productAnswer.body.presetId);
  expect(bodyAnswer.body.presetId).toBe("m-big");
});

test("체형을 다시 저장하면 새 치수에 맞는 체형의 몸을 준다", async () => {
  write({ presets: bodyPresets, models: [fileOf("m-slim"), fileOf("m-big")] });
  const cookie = await shopper();
  expect((await bodyModel(cookie)).body.presetId).toBe("m-slim");
  const saved = await app.ask("PUT", "/me/body", { cookie, body: { info: { sex: "male", heightCm: 176, weightKg: 70, age: 27 }, body: big.body, measuredParts: ["chestGirthCm", "waistGirthCm", "hipGirthCm"], preference: "snug" } });
  expect(saved.status).toBe(200);
  expect((await bodyModel(cookie)).body.presetId).toBe("m-big");
});

test("몸 파일 주소가 없는 체형은 404 MODEL_NOT_FOUND다", async () => {
  const cookie = await shopper();
  expect(await bodyModel(cookie)).toMatchObject({ status: 404, body: { code: "MODEL_NOT_FOUND", message: "아직 3D로 만들지 않은 체형이에요." } });
});

test("로그인하지 않으면 체형 몸은 401이다", async () => {
  expect(await bodyModel("")).toMatchObject({ status: 401 });
});

test("체형이 없으면 체형 몸은 409 BODY_REQUIRED다", async () => {
  const { cookie } = await join(app);
  expect(await bodyModel(cookie)).toMatchObject({ status: 409, body: { code: "BODY_REQUIRED", message: "체형을 먼저 넣어 주세요." } });
});
