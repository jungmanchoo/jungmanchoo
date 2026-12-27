import { z } from "zod";
import type { Prisma } from "../generated/prisma/client.js";
import { type ShopStatus, Taste, type UserRole } from "../generated/prisma/enums.js";
import { type BodyProfile, toBodyProfile } from "./body.js";

export const nameSchema = z.string("이름을 적어 주세요.").trim().min(1, "이름을 적어 주세요.").max(20, "이름은 20자까지예요.")
  // 제어 문자는 DB가 저장하지 못하고, 보이지 않는 글자만 있는 이름은 빈칸처럼 보인다.
  .regex(/^[^\p{Cc}\p{Cf}]*$/u, "이름에 쓸 수 없는 글자가 있어요.");
export const tasteSchema = z.enum(Taste, "취향은 neat, easy, bold 중 하나예요.").nullable();

/** GET /me. docs/api.md 2번 */
export type Me = {
  id: string;
  name: string;
  role: UserRole;
  shop: { id: string; name: string; status: ShopStatus } | null;
  taste: Taste | null;
  personalized: boolean;
  bodyProfile: BodyProfile | null;
};

/** toMe에 넘길 회원을 읽을 때 함께 읽을 것 */
export const withBody = { bodyProfile: true, measurements: true, shop: true } as const;

// 받은 칸을 그대로 펼치지 않는다. 비밀번호 값이 화면으로 나가지 않게 줄 칸만 적는다.
export const toMe = ({ id, name, role, shop, taste, personalized, bodyProfile, measurements }: Prisma.UserGetPayload<{ include: typeof withBody }>): Me => ({
  id,
  name,
  role,
  shop: shop && { id: shop.id, name: shop.name, status: shop.status },
  taste,
  personalized,
  bodyProfile: bodyProfile && toBodyProfile(bodyProfile, measurements),
});
