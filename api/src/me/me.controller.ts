import { Body, Controller, Get, Patch, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { LoginGuard, UserId } from "../auth/login.guard.js";
import { Db } from "../db.js";
import { type Me, nameSchema, tasteSchema, toMe } from "./me.js";

const changeSchema = z.object({ name: nameSchema, taste: tasteSchema, personalized: z.boolean("personalized는 true나 false예요.") }).partial();

@Controller("me")
@UseGuards(LoginGuard)
export class MeController {
  constructor(private readonly db: Db) {}

  @Get()
  async read(@UserId() id: string): Promise<Me> {
    return toMe(await this.db.user.findUniqueOrThrow({ where: { id } }));
  }

  @Patch()
  async change(@UserId() id: string, @Body({ schema: changeSchema }) data: z.infer<typeof changeSchema>): Promise<Me> {
    return toMe(await this.db.user.update({ where: { id }, data }));
  }
}
