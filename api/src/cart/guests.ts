import { Injectable, Logger } from "@nestjs/common";
import type { CookieOptions, Request, Response } from "express";
import { cookieOptions, hashToken, newToken, readCookie } from "../auth/cookie.js";
import { Sessions } from "../auth/sessions.js";
import { type Connection, Db } from "../db.js";
import { Env } from "../env.js";
import { changeAlone, MAX_QUANTITY, type Owner } from "./cart.js";

const COOKIE = "guest";
const LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;

/** 로그인하지 않은 손님. 옷을 담을 때 쿠키를 주고, 30일 동안 다시 담지 않으면 장바구니와 함께 잊는다. */
@Injectable()
export class Guests {
  private readonly cookie: CookieOptions;
  private readonly logger = new Logger(Guests.name);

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

  /** 옷을 담는다. 처음 온 손님이면 새로 만들고, 왔던 손님이면 기억하는 기간을 늘린다. 담지 못하면 손님도 쿠키도 만들지 않는다. */
  async welcome<T>(request: Request, response: Response, add: (tx: Connection, owner: Owner) => Promise<T>): Promise<T> {
    const owner = await this.ownerOf(request);
    if (owner?.userId) return changeAlone(this.db, owner, (tx) => add(tx, owner));
    const now = Date.now();
    const expiresAt = new Date(now + LIFETIME_MS);
    const known = owner && readCookie(request, COOKIE);
    const token = known || newToken();
    const tokenHash = hashToken(token);
    const added = await this.db.$transaction(async (tx) => {
      // 여기서 손님 줄을 잡으므로, 다 담을 때까지 겹친 로그인(merge)이 손님을 지우지 못한다.
      const guest = await tx.guest.upsert({ where: { tokenHash }, update: { expiresAt }, create: { tokenHash, expiresAt } });
      return add(tx, { guestId: guest.id });
    });
    response.cookie(COOKIE, token, { ...this.cookie, maxAge: LIFETIME_MS });
    if (!known) {
      // 옷은 이미 담겼으므로, 지우지 못해도 적어만 두고 담은 결과를 답한다. 다음 새 손님이 담을 때 다시 지운다.
      await this.db.guest.deleteMany({ where: { expiresAt: { lte: new Date(now) } } }).catch((error: unknown) => this.logger.error("기간이 지난 손님을 지우지 못했습니다.", error instanceof Error ? error.stack : error));
    }
    return added;
  }

  /** 가입하거나 로그인한 뒤에 부른다. 담아 둔 옷을 회원의 장바구니로 옮기고 손님을 잊는다. */
  async merge(userId: string, request: Request, response: Response) {
    const guestId = await this.idOf(request);
    if (guestId) {
      await changeAlone(this.db, { userId }, async (tx) => {
        // 두 기기나 두 번 누른 로그인이 같은 옷을 두 번 옮기지 않게 잡아 둔다.
        await tx.$queryRaw`SELECT id FROM guests WHERE id = ${guestId}::uuid FOR UPDATE`;
        for (const { id, variantId, hemCutCm, quantity, checked } of await tx.cartItem.findMany({ where: { guestId }, orderBy: { id: "asc" } })) {
          const same = await tx.cartItem.findFirst({ where: { userId, variantId, hemCutCm } });
          if (same) await tx.cartItem.update({ where: { id: same.id }, data: { quantity: Math.min(same.quantity + quantity, MAX_QUANTITY), checked: same.checked || checked } });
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
