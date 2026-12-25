import type { INestApplication } from "@nestjs/common";
import { NestFactory } from "@nestjs/core";
import { afterAll, beforeAll, expect, test } from "vitest";
import { AppModule } from "../app.module.js";
import { Db } from "../db.js";
import { hashPassword } from "./password.js";

let app: INestApplication;
let db: Db;
let url: string;
beforeAll(async () => {
  app = await NestFactory.create(AppModule, { logger: false });
  await app.listen(0, "127.0.0.1");
  url = await app.getUrl();
  db = app.get(Db);
});
afterAll(() => app?.close());

async function ask(method: string, path: string, { body, cookie = "" }: { body?: unknown; cookie?: string } = {}) {
  const response = await fetch(url + path, { method, headers: { "Content-Type": "application/json", cookie }, body: JSON.stringify(body) });
  const text = await response.text();
  const setCookie = response.headers.get("set-cookie") ?? "";
  return { status: response.status, body: text ? JSON.parse(text) : null, setCookie, cookie: setCookie.split(";")[0] };
}
let count = 0;
const person = () => ({ email: `person${++count}@example.com`, password: "correct horse", name: "민준", taste: "neat" });

test("가입하면 바로 로그인되고 GET /me로 내 정보를 받는다", async () => {
  const joined = await ask("POST", "/auth/signup", { body: person() });
  expect(joined.status).toBe(201);
  expect(joined.body).toEqual({ id: expect.any(String), name: "민준", role: "member", shop: null, taste: "neat", personalized: true, bodyProfile: null });
  expect(joined.setCookie).toMatch(/HttpOnly/);
  expect(joined.setCookie).toMatch(/SameSite=Lax/);
  expect(await ask("GET", "/me", { cookie: `other=1; ${joined.cookie}` })).toMatchObject({ status: 200, body: joined.body });
});

test("비밀번호와 쿠키 값은 DB에 그대로 남지 않는다", async () => {
  const given = person();
  const { body, cookie } = await ask("POST", "/auth/signup", { body: given });
  const saved = await db.user.findUniqueOrThrow({ where: { id: body.id }, include: { sessions: true } });
  expect(JSON.stringify(saved)).not.toContain(given.password);
  expect(JSON.stringify(saved)).not.toContain(cookie.split("=")[1]);
});

test("같은 이메일로는 대소문자를 바꾸거나 동시에 보내도 한 번만 가입된다", async () => {
  const given = person();
  const tries = await Promise.all([given, { ...given, email: ` ${given.email.toUpperCase()} ` }].map((body) => ask("POST", "/auth/signup", { body })));
  expect(tries.map((each) => each.status).sort()).toEqual([201, 409]);
  expect(tries.find((each) => each.status === 409)!.body).toEqual({ code: "EMAIL_TAKEN", message: "이미 가입한 이메일이에요." });
});

test("틀린 비밀번호와 없는 이메일은 같은 답을 받는다", async () => {
  const given = person();
  await ask("POST", "/auth/signup", { body: given });
  const wrong = await ask("POST", "/auth/login", { body: { ...given, password: "wrong password" } });
  const nobody = await ask("POST", "/auth/login", { body: { ...given, email: "nobody@example.com" } });
  expect(wrong).toEqual({ status: 401, body: { code: "WRONG_LOGIN", message: "이메일이나 비밀번호가 맞지 않아요." }, setCookie: "", cookie: "" });
  expect(nobody).toEqual(wrong);
});

test("비밀번호가 없는 회원으로는 로그인할 수 없다", async () => {
  await db.user.create({ data: { name: "연습", email: "nopassword@example.com" } });
  for (const password of ["", "null"]) expect(await ask("POST", "/auth/login", { body: { email: "nopassword@example.com", password } })).toMatchObject({ status: 401 });
});

test("로그아웃하면 그 기기만 나가고 다른 기기는 그대로다", async () => {
  const given = person();
  const phone = await ask("POST", "/auth/signup", { body: given });
  const laptop = await ask("POST", "/auth/login", { body: given });
  expect(laptop.status).toBe(200);
  expect(await ask("POST", "/auth/logout", { cookie: phone.cookie })).toMatchObject({ status: 204, setCookie: expect.stringContaining("session=;") });
  // 쿠키를 복사해 두었어도 다시 쓸 수 없다.
  expect((await ask("GET", "/me", { cookie: phone.cookie })).status).toBe(401);
  expect((await ask("GET", "/me", { cookie: laptop.cookie })).status).toBe(200);
  expect((await ask("POST", "/auth/logout")).status).toBe(204);
});

test("쿠키가 없거나, 지어냈거나, 기간이 지났으면 401을 답한다", async () => {
  const { body, cookie } = await ask("POST", "/auth/signup", { body: person() });
  await db.session.updateMany({ where: { userId: body.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
  for (const each of ["", "session=", "session=made-up", cookie]) {
    expect(await ask("GET", "/me", { cookie: each })).toMatchObject({ status: 401, body: { code: "UNAUTHENTICATED", message: "로그인해 주세요." } });
  }
});

test("PATCH /me는 보낸 칸만 바꾸고, 정한 칸이 아니면 무시한다", async () => {
  const { body, cookie } = await ask("POST", "/auth/signup", { body: person() });
  const changed = await ask("PATCH", "/me", { cookie, body: { name: " 하린 ", taste: null, id: "x", passwordHash: "x" } });
  expect(changed).toMatchObject({ status: 200, body: { ...body, name: "하린", taste: null } });
  expect((await ask("PATCH", "/me", { cookie, body: { personalized: false } })).body).toEqual({ ...changed.body, personalized: false });
});

test("틀린 칸은 details로 알려 준다", async () => {
  expect(await ask("POST", "/auth/signup", { body: { email: "이메일", password: "short", name: " ", taste: "cute" } })).toMatchObject({
    status: 400,
    body: {
      code: "BAD_REQUEST",
      details: ["email: 이메일 모양이 아니에요.", "password: 비밀번호는 8자부터예요.", "name: 이름을 적어 주세요.", "taste: 취향은 neat, easy, bold 중 하나예요."],
    },
  });
  for (const body of [undefined, [], { email: 1, password: {} }]) expect((await ask("POST", "/auth/login", { body })).status).toBe(400);
});

test("HTML 폼으로 보낸 로그인은 받지 않는다", async () => {
  const given = person();
  await ask("POST", "/auth/signup", { body: given });
  const { email, password } = given;
  for (const type of ["application/x-www-form-urlencoded", "text/plain", "multipart/form-data; boundary=x"]) {
    const response = await fetch(`${url}/auth/login`, { method: "POST", headers: { "Content-Type": type }, body: new URLSearchParams({ email, password }).toString() });
    expect(response.status).toBe(415);
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(await response.json()).toEqual({ code: "UNSUPPORTED_MEDIA_TYPE", message: "JSON으로 보내 주세요." });
  }
});

test("이름에 제어 문자나 보이지 않는 글자가 있으면 400을 답한다", async () => {
  for (const name of ["민\u0000준", "\u200b", "민\n준"]) {
    expect(await ask("POST", "/auth/signup", { body: { ...person(), name } })).toMatchObject({ status: 400, body: { details: ["name: 이름에 쓸 수 없는 글자가 있어요."] } });
  }
});

test("비밀번호 계산이 너무 많이 밀리면 429를 답하고, 끝나면 다시 받는다", async () => {
  const results = await Promise.allSettled(Array.from({ length: 21 }, () => hashPassword("correct horse")));
  expect(results.filter(({ status }) => status === "fulfilled")).toHaveLength(20);
  expect(results.at(-1)).toMatchObject({ status: "rejected", reason: { status: 429 } });
  await expect(hashPassword("correct horse")).resolves.toMatch(/^scrypt:/);
}, 20_000);
