import { Body, Controller, Delete, Get, HttpCode, HttpException, Param, Post, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { LoginGuard, UserId } from "../auth/login.guard.js";
import { changeAlone } from "../cart/cart.js";
import { Db } from "../db.js";
import type { Prisma } from "../generated/prisma/client.js";
import { ColorFamily, GarmentKind } from "../generated/prisma/enums.js";
import { type Page, textSchema } from "../page.js";

/** 한 손님이 저장할 수 있는 취향의 수 */
export const MAX_MEMORIES = 50;

/** 껄룩이가 만든 조건. types는 껄룩이만 읽는 낱말이라 뜻은 보지 않고 개수와 길이만 본다. */
const conditionsSchema = z.object({
  kinds: z.array(z.enum(GarmentKind)).max(20).optional(),
  types: z.array(textSchema().trim().min(1).max(20)).max(20).optional(),
  colors: z.array(z.enum(ColorFamily)).max(20).optional(),
  maxPrice: z.int().positive().optional(),
});
const memorySchema = z.object({
  text: textSchema("기억할 말을 적어 주세요.").trim().min(1, "기억할 말을 적어 주세요."),
  likes: z.boolean(),
  conditions: conditionsSchema,
});
type Memory = z.output<typeof memorySchema> & { id: string; createdAt: string };

// 조건은 저장할 때 memorySchema로 확인했다.
const toMemory = ({ id, text, likes, conditions, createdAt }: Prisma.MemoryGetPayload<object>): Memory => ({ id, text, likes, conditions: conditions as Memory["conditions"], createdAt: createdAt.toISOString() });

/** 껄룩이가 기억하는 취향. 손님이 "기억해 줘"를 눌렀을 때만 저장한다. docs/api.md 2번 */
@Controller("me/memories")
@UseGuards(LoginGuard)
export class MemoriesController {
  constructor(private readonly db: Db) {}

  /** 나중에 저장한 것부터 한 번에 다 준다. */
  @Get()
  async list(@UserId() userId: string): Promise<Page<Memory>> {
    const rows = await this.db.memory.findMany({ where: { userId }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
    return { items: rows.map(toMemory), nextCursor: null, total: rows.length };
  }

  /** 같은 말을 다시 저장하면 지금 저장한 것으로 고친다. 껄룩이는 나중에 한 말을 따르므로, 마음을 바꿨다가 되돌린 손님의 마지막 말이 앞에 와야 한다. */
  @Post()
  add(@UserId() userId: string, @Body({ schema: memorySchema }) { text, likes, conditions }: z.output<typeof memorySchema>): Promise<Memory> {
    return changeAlone(this.db, { userId }, async (tx) => {
      const others = await tx.memory.count({ where: { userId, text: { not: text } } });
      if (others >= MAX_MEMORIES) throw new HttpException({ code: "TOO_MANY_MEMORIES", message: `취향은 ${MAX_MEMORIES}개까지 기억해요. 마이페이지에서 지우고 다시 눌러 주세요.` }, 409);
      const said = { likes, conditions, createdAt: new Date() };
      return toMemory(await tx.memory.upsert({ where: { userId_text: { userId, text } }, update: said, create: { userId, text, ...said } }));
    });
  }

  @Delete(":id")
  @HttpCode(204)
  async remove(@UserId() userId: string, @Param("id") id: string) {
    if (z.uuid().safeParse(id).success) await this.db.memory.deleteMany({ where: { id, userId } });
  }
}
