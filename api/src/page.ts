import { z } from "zod";

/** 목록의 모양. docs/api.md 1번 */
export type Page<T> = { items: T[]; nextCursor: string | null; total: number };

export const limitSchema = z.string().regex(/^([1-9]|[1-4]\d|50)$/, "1부터 50까지의 정수로 적어 주세요.").default("12").transform(Number);

/** 손님이 보낸 짧은 글. PostgreSQL은 \u0000이 든 글을 받지 않으므로 제어 문자를 막는다. */
export const textSchema = (missing?: string) => z.string(missing).max(100, "100자까지 적을 수 있어요.").regex(/^\P{Cc}*$/u, "쓸 수 없는 글자가 있어요.");

export const writeCursor = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");

/** 번호 순서로 나누는 목록의 cursor. 마지막에 받은 번호가 된다. */
export const idCursorSchema = z.string().transform((text, context) => {
  const cursor = readCursor(z.uuid(), text);
  if (cursor) return cursor;
  context.addIssue({ code: "custom", message: "받은 nextCursor를 그대로 보내 주세요." });
  return z.NEVER;
});

/** 하나 더 읽은 줄로 다음 쪽이 있는지 보고 목록을 만든다. */
export function pageOf<T extends { id: string }>(rows: T[], limit: number, total: number): Page<T> {
  const items = rows.slice(0, limit);
  return { items, nextCursor: rows.length > limit ? writeCursor(items[limit - 1].id) : null, total };
}

/** writeCursor가 만든 글자를 되돌린다. 모양이 다르면 undefined */
export function readCursor<T extends z.ZodType>(schema: T, text: string): z.output<T> | undefined {
  try {
    return schema.safeParse(JSON.parse(Buffer.from(text, "base64url").toString())).data;
  } catch {
    return undefined;
  }
}
