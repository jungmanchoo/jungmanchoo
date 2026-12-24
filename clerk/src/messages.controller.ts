import { Body, Controller, HttpCode, HttpException, Inject, Logger, Post, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { Clerk } from "./agent.js";
import { type ClerkEvent, parseRequest } from "./contract.js";
import { Limits } from "./limits.js";
import { Conversations, ownerOf, Replaced } from "./conversations.js";
import type { Env } from "./env.js";
import { PhotoError } from "./photo.js";
import { findShopper } from "./shopper.js";

/** 화면은 20초 동안 아무것도 안 오면 사과한다. 그 절반마다 아직 하고 있다고 알린다. */
const WORKING_EVERY_MS = 10_000;
const MAX_ANSWER_MS = 60_000;
export const SHOPPER_SOURCE = Symbol("SHOPPER_SOURCE");

@Controller("clerk/messages")
export class MessagesController {
  private readonly logger = new Logger(MessagesController.name);
  private readonly conversations = new Conversations();
  private readonly limits = new Limits();
  constructor(@Inject(Clerk) private readonly clerk: Clerk, @Inject(SHOPPER_SOURCE) private readonly source: Env["shopper"]) {}

  @Post()
  @HttpCode(200)
  async answer(@Body() body: unknown, @Req() request: Request, @Res() response: Response) {
    // 다른 사이트의 폼은 JSON을 보낼 수 없다. 손님의 쿠키로 몰래 말을 거는 일을 막는다.
    if (!request.is("application/json")) throw new HttpException({ code: "UNSUPPORTED_MEDIA_TYPE", message: "JSON으로 보내야 해요." }, 415);
    const asked = parseRequest(body);
    const leave = this.limits.enter(request.ip ?? "");
    if (!leave) throw new HttpException({ code: "TOO_MANY_REQUESTS", message: "말씀이 너무 많아서 다 못 들었어요. 잠시 뒤에 다시 말해 주세요." }, 429);
    const arrival = this.conversations.arrive();
    const stream = openStream(response);
    const { cookie } = request.headers;
    const limit = AbortSignal.any([stream.closed, AbortSignal.timeout(MAX_ANSWER_MS)]);
    try {
      const shopper = await findShopper(this.source, cookie, limit);
      const { conversation, signal, end } = this.conversations.begin(ownerOf(shopper, cookie), asked.conversationId, arrival);
      try {
        const running = AbortSignal.any([limit, signal]);
        running.throwIfAborted();
        end(await untilAborted(this.clerk.answer(asked, shopper, conversation, running, (event) => { running.throwIfAborted(); stream.send(event); }), running));
      } finally {
        end(null);
      }
      stream.end({ type: "done" });
    } catch (error) {
      if (stream.closed.aborted) return;
      stream.end(this.describe(error));
    } finally {
      leave();
    }
  }

  private describe(error: unknown): ClerkEvent {
    if (error instanceof Replaced) return { type: "error", code: "REPLACED", message: "새로 하신 말씀에 먼저 답할게요." };
    if (error instanceof PhotoError) return { type: "error", code: "PHOTO_REFUSED", message: error.message };
    if (error instanceof Error && error.name === "TimeoutError") return { type: "error", code: "TOO_SLOW", message: "답이 너무 오래 걸려서 멈췄어요. 다시 한번 말해 주세요." };
    this.logger.error(error instanceof Error ? error.stack : error);
    return { type: "error", code: "CLERK_FAILED", message: "지금은 답하기 어려워요. 잠시 뒤에 다시 말해 주세요." };
  }
}

/** 신호를 모르는 일(DB 질의 등)이 끝나지 않아도 답은 제때 끝낸다. */
function untilAborted<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    work.then(resolve, (error: unknown) => reject(signal.aborted ? signal.reason : error));
  });
}

/** 이벤트를 SSE로 보내고, 한동안 조용하면 working을 대신 보낸다. */
function openStream(response: Response) {
  const closed = new AbortController();
  let working = "조금만 기다려 주세요";
  let timer: NodeJS.Timeout;
  const write = (event: ClerkEvent) => {
    clearTimeout(timer);
    if (response.writableEnded || closed.signal.aborted) return;
    response.write(`data: ${JSON.stringify(event)}\n\n`);
    timer = setTimeout(() => write({ type: "working", text: working }), WORKING_EVERY_MS);
  };
  response.on("close", () => { clearTimeout(timer); closed.abort(); });
  // 본문을 읽는 사이에 이미 끊겼으면 close가 다시 오지 않는다.
  if (response.destroyed) closed.abort();
  response.status(200).set({ "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no" }).flushHeaders();
  timer = setTimeout(() => write({ type: "working", text: working }), WORKING_EVERY_MS);
  return {
    closed: closed.signal,
    send: (event: ClerkEvent) => { if (event.type === "working") working = event.text; write(event); },
    end: (event: ClerkEvent) => { write(event); clearTimeout(timer); response.end(); },
  };
}
