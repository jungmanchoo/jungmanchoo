import { Body, Controller, Get, HttpCode, Patch, Post, Put, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { LoginGuard, UserId } from "../auth/login.guard.js";
import { changeAlone } from "../cart/cart.js";
import { Db } from "../db.js";
import { Env } from "../env.js";
import { type BodyProfile, type BodyProfileInput, bodySchema, saveBody, toBodyProfile } from "./body.js";
import { type PhotoInput, photoSchema, savePhotos } from "./body-photos.js";
import { type Me, nameSchema, tasteSchema, toMe, withBody } from "./me.js";

const changeSchema = z.object({ name: nameSchema, taste: tasteSchema, personalized: z.boolean("personalized는 true나 false예요.") }).partial();

@Controller("me")
@UseGuards(LoginGuard)
export class MeController {
  constructor(
    private readonly db: Db,
    private readonly env: Env,
  ) {}

  @Get()
  async read(@UserId() id: string): Promise<Me> {
    return toMe(await this.db.user.findUniqueOrThrow({ where: { id }, include: withBody }));
  }

  @Patch()
  async change(@UserId() id: string, @Body({ schema: changeSchema }) data: z.infer<typeof changeSchema>): Promise<Me> {
    return toMe(await this.db.user.update({ where: { id }, data, include: withBody }));
  }

  @Put("body")
  saveBody(@UserId() id: string, @Body({ schema: bodySchema }) input: BodyProfileInput): Promise<BodyProfile> {
    return changeAlone(this.db, { userId: id }, async (tx) => {
      await saveBody(tx, id, input);
      const { bodyProfile, measurements } = await tx.user.findUniqueOrThrow({ where: { id }, include: withBody });
      return toBodyProfile(bodyProfile!, measurements);
    });
  }

  @Post("body/photos")
  @HttpCode(200)
  saveBodyPhotos(@UserId() id: string, @Body({ schema: photoSchema }) input: PhotoInput): Promise<BodyProfile> {
    return savePhotos(this.db, this.env, id, input);
  }
}
