// 로그인이나 체형이 없어서 못 한 답을, 로그인하거나 체형을 넣은 뒤에 다시 묻는지 본다.
import assert from "node:assert/strict";
import test from "node:test";
import { askAgain, useClerk } from "../src/features/clerk/clerk-store.ts";

const hello = { id: 1, from: "guest", text: "안녕" };
const hi = { id: 2, from: "clerk", text: "어서 오세요" };
const question = { id: 3, from: "guest", text: "저한테 맞아요?", path: "/products/slacks" };
const answer = (...offers) => ({ id: 4, from: "clerk", text: "손님 치수가 필요해요.", offers });
const open = (path) => ({ kind: "open", label: "", path });
const after = (...lines) => {
  useClerk.setState({ lines, request: "", requestPath: "" });
  askAgain();
  const { lines: left, request, requestPath } = useClerk.getState();
  return { lines: left, request, requestPath };
};

test("로그인이나 체형이 없어서 못 한 답은 걷어 내고 같은 말을 다시 묻는다", () => {
  for (const path of ["/login", "/join"]) assert.deepEqual(after(hello, hi, question, answer(open(path))), { lines: [hello, hi], request: "저한테 맞아요?", requestPath: "/products/slacks" });
});

test("다른 답은 그대로 둔다", () => {
  const remember = { kind: "remember", label: "기억해 줘", memory: {} };
  for (const lines of [[], [question, hi], [question, answer(open("/cart"))], [answer(open("/login"))], [question, answer(open("/login"), open("/join"), remember)], [question, answer(open("/login")), hello]])
    assert.deepEqual(after(...lines), { lines, request: "", requestPath: "" });
});

test("사진과 함께 물은 말은 사진 없이 다시 묻지 않는다", () => {
  const lines = [{ ...question, photo: "data:image/jpeg;base64,/9j/" }, answer(open("/login"))];
  assert.deepEqual(after(...lines), { lines, request: "", requestPath: "" });
});
