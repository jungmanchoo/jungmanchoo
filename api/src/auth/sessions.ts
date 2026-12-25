import { createHash, randomBytes } from "node:crypto";
import { Injectable } from "@nestjs/common";
import type { CookieOptions, Request, Response } from "express";
import { Db } from "../db.js";
import { Env } from "../env.js";

const COOKIE = "session";
const LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

function tokenOf(request: Request) {
  const pair = request.headers.cookie?.split(";").find((text) => text.trim().startsWith(`${COOKIE}=`));
  return pair?.trim().slice(COOKIE.length + 1);
}

/** 로그인한 상태. 쿠키에는 뜻 없는 긴 글자만 두고, 누구인지는 DB에서 찾는다. */
@Injectable()
export class Sessions {
  private readonly cookie: CookieOptions;

  constructor(
    private readonly db: Db,
    env: Env,
  ) {
    // Secure를 붙이면 https에서만 쿠키가 저장된다. 내 컴퓨터의 화면은 http라서 뺀다.
    this.cookie = { httpOnly: true, sameSite: "lax", secure: env.webOrigin.startsWith("https:"), path: "/" };
  }

  async start(userId: string, response: Response) {
    const token = randomBytes(32).toString("base64url");
    const now = Date.now();
    await this.db.session.deleteMany({ where: { userId, expiresAt: { lte: new Date(now) } } });
    await this.db.session.create({ data: { tokenHash: hash(token), userId, expiresAt: new Date(now + LIFETIME_MS) } });
    response.cookie(COOKIE, token, { ...this.cookie, maxAge: LIFETIME_MS });
  }

  async end(request: Request, response: Response) {
    const token = tokenOf(request);
    if (token) await this.db.session.deleteMany({ where: { tokenHash: hash(token) } });
    response.clearCookie(COOKIE, this.cookie);
  }

  /** 로그인한 회원의 번호. 로그인하지 않았거나 기간이 지났으면 null */
  async userIdOf(request: Request) {
    const token = tokenOf(request);
    if (!token) return null;
    const session = await this.db.session.findUnique({ where: { tokenHash: hash(token), expiresAt: { gt: new Date() } } });
    return session?.userId ?? null;
  }
}
