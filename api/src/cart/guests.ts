import { Injectable } from "@nestjs/common";
import type { CookieOptions, Request, Response } from "express";
import { cookieOptions, hashToken, newToken, readCookie } from "../auth/cookie.js";
import { Sessions } from "../auth/sessions.js";
import { Db } from "../db.js";
import { Env } from "../env.js";
import { changeAlone, MAX_QUANTITY, type Owner } from "./cart.js";

const COOKIE = "guest";
const LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;

/** 로그인하지 않은 손님. 옷을 담을 때 쿠키를 주고, 30일 동안 다시 담지 않으면 장바구니와 함께 잊는다. */
@Injectable()
export class Guests {
  private readonly cookie: CookieOptions;

  constructor(
    private readonly db: Db,
    private readonly sessions: Sessions,
    env: Env,
  ) {
    this.cookie = cookieOptions(env);
  }

  /** 이 요청이 쓰는 장바구니의 주인. 로그인하지 않았고 담은 적도 없으면 null */
  async ownerOf(request: Request): Promise<Owner | null> {
    const userId = await this.sessions.userIdOf(request);
    if (userId) return { userId };
    const guestId = await this.idOf(request);
    return guestId ? { guestId } : null;
  }

  /** 담기 전에 부른다. 처음 온 손님이면 새로 만들고, 왔던 손님이면 기억하는 기간을 늘린다. */
  async welcome(request: Request, response: Response): Promise<Owner> {
    const owner = await this.ownerOf(request);
    if (owner?.userId) return owner;
    const now = Date.now();
    const expiresAt = new Date(now + LIFETIME_MS);
    let token = owner && readCookie(request, COOKIE);
    if (!token) {
      await this.db.guest.deleteMany({ where: { expiresAt: { lte: new Date(now) } } });
      token = newToken();
    }
    const tokenHash = hashToken(token);
    const guest = await this.db.guest.upsert({ where: { tokenHash }, update: { expiresAt }, create: { tokenHash, expiresAt } });
    response.cookie(COOKIE, token, { ...this.cookie, maxAge: LIFETIME_MS });
    return { guestId: guest.id };
  }

  /** 가입하거나 로그인한 뒤에 부른다. 담아 둔 옷을 회원의 장바구니로 옮기고 손님을 잊는다. */
  async merge(userId: string, request: Request, response: Response) {
    const guestId = await this.idOf(request);
    if (guestId) {
      await changeAlone(this.db, { userId }, async (tx) => {
        // 두 기기나 두 번 누른 로그인이 같은 옷을 두 번 옮기지 않게 잡아 둔다.
        await tx.$queryRaw`SELECT id FROM guests WHERE id = ${guestId}::uuid FOR UPDATE`;
        for (const { id, variantId, hemCutCm, quantity } of await tx.cartItem.findMany({ where: { guestId }, orderBy: { id: "asc" } })) {
          const same = await tx.cartItem.findFirst({ where: { userId, variantId, hemCutCm } });
          if (same) await tx.cartItem.update({ where: { id: same.id }, data: { quantity: Math.min(same.quantity + quantity, MAX_QUANTITY) } });
          else await tx.cartItem.update({ where: { id }, data: { userId, guestId: null } });
        }
        await tx.guest.deleteMany({ where: { id: guestId } });
      });
    }
    if (readCookie(request, COOKIE)) response.clearCookie(COOKIE, this.cookie);
  }

  private async idOf(request: Request) {
    const token = readCookie(request, COOKIE);
    if (!token) return null;
    const guest = await this.db.guest.findUnique({ where: { tokenHash: hashToken(token), expiresAt: { gt: new Date() } } });
    return guest?.id ?? null;
  }
}
