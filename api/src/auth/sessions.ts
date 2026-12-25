import { Injectable } from "@nestjs/common";
import type { CookieOptions, Request, Response } from "express";
import { Db } from "../db.js";
import { Env } from "../env.js";
import { cookieOptions, hashToken, newToken, readCookie } from "./cookie.js";

const COOKIE = "session";
const LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;

/** 로그인한 상태. 쿠키에는 뜻 없는 긴 글자만 두고, 누구인지는 DB에서 찾는다. */
@Injectable()
export class Sessions {
  private readonly cookie: CookieOptions;

  constructor(
    private readonly db: Db,
    env: Env,
  ) {
    this.cookie = cookieOptions(env);
  }

  async start(userId: string, response: Response) {
    const token = newToken();
    const now = Date.now();
    await this.db.session.deleteMany({ where: { userId, expiresAt: { lte: new Date(now) } } });
    await this.db.session.create({ data: { tokenHash: hashToken(token), userId, expiresAt: new Date(now + LIFETIME_MS) } });
    response.cookie(COOKIE, token, { ...this.cookie, maxAge: LIFETIME_MS });
  }

  async end(request: Request, response: Response) {
    const token = readCookie(request, COOKIE);
    if (token) await this.db.session.deleteMany({ where: { tokenHash: hashToken(token) } });
    response.clearCookie(COOKIE, this.cookie);
  }

  /** 로그인한 회원의 번호. 로그인하지 않았거나 기간이 지났으면 null */
  async userIdOf(request: Request) {
    const token = readCookie(request, COOKIE);
    if (!token) return null;
    const session = await this.db.session.findUnique({ where: { tokenHash: hashToken(token), expiresAt: { gt: new Date() } } });
    return session?.userId ?? null;
  }
}
