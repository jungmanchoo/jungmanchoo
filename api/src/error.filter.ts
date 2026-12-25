import { type ArgumentsHost, Catch, type ExceptionFilter, HttpException, HttpStatus, Logger } from "@nestjs/common";
import type { Response } from "express";

export type ErrorBody = { code: string; message: string; details?: unknown };

const codeOf = (status: number) => HttpStatus[status] ?? "ERROR";

function describe(error: unknown): { status: number; body: ErrorBody } {
  if (error instanceof HttpException) {
    const status = error.getStatus();
    const given = error.getResponse();
    if (typeof given === "object" && "code" in given && "message" in given) return { status, body: given as ErrorBody };
    if (status < 500) {
      // ValidationPipe는 틀린 칸마다 한 줄씩 배열로 준다.
      const lines = typeof given === "object" && "message" in given && Array.isArray(given.message) ? given.message : undefined;
      return { status, body: lines ? { code: codeOf(status), message: "입력한 값을 확인해 주세요.", details: lines } : { code: codeOf(status), message: error.message } };
    }
    return { status, body: { code: codeOf(status), message: "잠시 뒤에 다시 해 주세요." } };
  }
  // 본문이 너무 클 때처럼 Express가 던지는 오류는 HttpException이 아니라 statusCode를 가진다.
  if (error instanceof Error && "statusCode" in error && typeof error.statusCode === "number" && error.statusCode >= 400 && error.statusCode < 500) {
    return { status: error.statusCode, body: { code: codeOf(error.statusCode), message: error.statusCode === 413 ? "보낸 내용이 너무 커요." : error.message } };
  }
  return { status: 500, body: { code: codeOf(500), message: "잠시 뒤에 다시 해 주세요." } };
}

/** 모든 오류를 팀이 정한 모양 { code, message, details }로 바꾼다. */
@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(ErrorFilter.name);

  catch(error: unknown, host: ArgumentsHost) {
    const { status, body } = describe(error);
    if (status >= 500) this.logger.error(error instanceof Error ? error.stack : error);
    host.switchToHttp().getResponse<Response>().status(status).json(body);
  }
}
