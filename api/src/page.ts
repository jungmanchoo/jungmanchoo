import { z } from "zod";

/** 목록의 모양. docs/api.md 1번 */
export type Page<T> = { items: T[]; nextCursor: string | null; total: number };

export const limitSchema = z.string().regex(/^([1-9]|[1-4]\d|50)$/, "1부터 50까지의 정수로 적어 주세요.").default("12").transform(Number);

/** 손님이 보낸 짧은 글. PostgreSQL은 \u0000이 든 글을 받지 않으므로 제어 문자를 막는다. */
export const textSchema = (missing?: string) => z.string(missing).max(100, "100자까지 적을 수 있어요.").regex(/^\P{Cc}*$/u, "쓸 수 없는 글자가 있어요.");

export const writeCursor = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");

/** writeCursor가 만든 글자를 되돌린다. 모양이 다르면 undefined */
export function readCursor<T extends z.ZodType>(schema: T, text: string): z.output<T> | undefined {
  try {
    return schema.safeParse(JSON.parse(Buffer.from(text, "base64url").toString())).data;
  } catch {
    return undefined;
  }
}
