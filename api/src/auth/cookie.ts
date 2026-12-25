import { createHash, randomBytes } from "node:crypto";
import type { CookieOptions, Request } from "express";
import type { Env } from "../env.js";

/** 쿠키에 넣는, 짐작할 수 없는 글자 */
export const newToken = () => randomBytes(32).toString("base64url");

/** DB에는 쿠키 값 대신 이것을 저장한다. DB가 새어 나가도 남의 쿠키를 만들 수 없다. */
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export function readCookie(request: Request, name: string) {
  const pair = request.headers.cookie?.split(";").find((text) => text.trim().startsWith(`${name}=`));
  return pair?.trim().slice(name.length + 1);
}

// Secure를 붙이면 https에서만 쿠키가 저장된다. 내 컴퓨터의 화면은 http라서 뺀다.
export const cookieOptions = (env: Env): CookieOptions => ({ httpOnly: true, sameSite: "lax", secure: env.webOrigin.startsWith("https:"), path: "/" });
