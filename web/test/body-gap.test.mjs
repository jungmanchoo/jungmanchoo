// 3D 아바타의 체형을 고르고 "비슷한 체형"이라고 적는 기준을 본다. 치수는 지어낸 것이다.
import assert from "node:assert/strict";
import test from "node:test";
import { farFrom, girthsOf, isNear } from "../src/features/fit/body-gap.ts";

const guest = { info: { heightCm: 165 }, body: { waistGirthCm: 80, hipGirthCm: 98, chestGirthCm: 92 } };
const thin = { heightCm: 165, girths: { waist: 64, hip: 86, chest: 80 } };
const alike = { heightCm: 168, girths: { waist: 78, hip: 97, chest: 90 } };

test("키가 같아도 둘레가 많이 다르면, 키가 조금 다르고 둘레가 비슷한 몸이 더 가깝다", () => {
  assert.ok(farFrom(alike, guest) < farFrom(thin, guest));
});

test("키와 둘레가 모두 5cm 안일 때만 비슷한 체형이다", () => {
  assert.equal(isNear(alike, guest), true);
  assert.equal(isNear(thin, guest), false);
  assert.equal(isNear({ ...alike, heightCm: 171 }, guest), false);
  assert.equal(isNear({ ...alike, girths: { ...alike.girths, waist: 74 } }, guest), false);
});

test("둘레를 모르는 체형은 비슷하다고 하지 않고, 둘레를 아는 비슷한 몸보다 뒤에 둔다", () => {
  const unknown = { heightCm: 165, girths: {} };
  assert.equal(isNear(unknown, guest), false);
  assert.equal(isNear({ heightCm: 165, girths: { waist: 79 } }, guest), false);
  assert.ok(farFrom(alike, guest) < farFrom(unknown, guest));
});

test("둘레가 더 가까워도 키가 15cm 다른 몸은 고르지 않는다", () => {
  const same = { heightCm: 165, girths: { waist: 70, hip: 88, chest: 82 } };
  const tall = { heightCm: 180, girths: { waist: 81, hip: 99, chest: 93 } };
  assert.ok(farFrom(same, guest) < farFrom(tall, guest));
});

test("체형의 둘레는 그 체형이 입은 옷에 적힌 값의 가운데 값이다", () => {
  const items = {
    "f/a_S": { fit: { waist: { body: 70 }, hip: { body: 90 } } }, "f/a_M": { fit: { waist: { body: 72 } } }, "f/b_M": { fit: { waist: { body: 78 } } },
    "f/top_M": { fit: { chest: { body: 85 } } }, "f/skirt_M": {}, "f/odd_M": { fit: { hip: { body: "90" } } },
    "fa/a_M": { fit: { waist: { body: 99 } } },
  };
  assert.deepEqual(girthsOf(items, "f"), { waist: 72, hip: 90, chest: 85 });
  assert.deepEqual(girthsOf(items, "m"), {});
});
