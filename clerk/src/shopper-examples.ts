/* 쇼핑몰 서버의 GET /me가 생기기 전까지 쓰는 예시 답 (12/24 소망이 정리). 서버가 생기면 이 파일과 EXAMPLE_SHOPPER 설정을 지운다. */

const member = {
  id: "7b1f6c0e-3c52-4f7e-9a55-0d6b2f1c8e41",
  name: "민준",
  taste: "neat",
  personalized: true,
  bodyProfile: {
    info: { sex: "male", heightCm: 176, weightKg: 70, age: 27 },
    body: { heightCm: 176, shoulderCm: 40, chestGirthCm: 93, waistGirthCm: 80, hipGirthCm: 95, inseamCm: 79 },
    measuredParts: ["waistGirthCm"],
    preference: "snug",
    updatedAt: "2026-12-24T11:20:00Z",
  },
};

export const exampleShoppers = {
  /** 로그인하고 치수도 넣은 손님 */
  body: { status: 200, body: member },
  /** 로그인했지만 치수를 안 넣은 손님 */
  noBody: { status: 200, body: { ...member, bodyProfile: null } },
  /** 로그인 안 한 손님 */
  guest: { status: 401, body: { code: "UNAUTHENTICATED", message: "로그인이 필요해요." } },
} satisfies Record<string, { status: number; body: unknown }>;
export type ExampleShopper = keyof typeof exampleShoppers;
